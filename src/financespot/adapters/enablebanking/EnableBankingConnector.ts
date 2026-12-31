// Enable Banking: one API for the accounts of many banks (read-only here).
// The user approves access at their bank; the approval ("session") then works for
// months without a login. Requests are signed with a private key, so they go through
// an EnableBankingTransport that has it: in the app, the Apps Script relay.
// https://enablebanking.com/docs/api/reference/
import type {
  ApprovedAccount,
  BankApprovalGateway,
  BankConnector,
  BankImportInput,
  BankTransaction,
} from '../../application/ports/out';
import { ExpenseError } from '../../domain/expenseError';

export interface EnableBankingRequest {
  method: 'GET' | 'POST';
  /** Path on api.enablebanking.com. */
  path: string;
  body?: string;
}
export interface EnableBankingResponse {
  status: number;
  body: string;
}
export interface EnableBankingTransport {
  /** Whether the application id and key are in place. */
  ready(): Promise<boolean>;
  send(req: EnableBankingRequest): Promise<EnableBankingResponse>;
}

interface AccountResource {
  uid?: string | null;
  identification_hash?: string;
  account_id?: { iban?: string | null } | null;
  name?: string | null;
  details?: string | null;
  product?: string | null;
  currency?: string;
}
interface Party { name?: string | null }
export interface EnableBankingTransaction {
  entry_reference?: string | null;
  transaction_amount?: { amount: string; currency: string };
  credit_debit_indicator?: string;
  status?: string;
  booking_date?: string | null;
  transaction_date?: string | null;
  value_date?: string | null;
  creditor?: Party | null;
  debtor?: Party | null;
  remittance_information?: string[] | null;
  bank_transaction_code?: { description?: string | null } | null;
  merchant_category_code?: string | null;
}

/** Stops a runaway loop if the API never reports the last page. */
const MAX_PAGES = 200;
/** Many banks only give this much history unless it was approved minutes ago. */
const SHORT_HISTORY_DAYS = 89;
const SESSION_GONE = new Set(['EXPIRED_SESSION', 'REVOKED_SESSION', 'CLOSED_SESSION', 'SESSION_DOES_NOT_EXIST', 'WRONG_SESSION_STATUS']);

export class EnableBankingConnector implements BankConnector, BankApprovalGateway {
  readonly id = 'enablebanking';
  readonly displayName = 'Enable Banking';
  readonly supports = ['approval'] as const;

  constructor(
    private readonly transport: EnableBankingTransport,
    private readonly now: () => Date = () => new Date(),
  ) {}

  ready(): Promise<boolean> {
    return this.transport.ready();
  }

  async start(r: Parameters<BankApprovalGateway['start']>[0]): Promise<string> {
    const { url } = await this.post<{ url?: string }>('/auth', {
      access: { valid_until: r.validUntil, transactions: true },
      aspsp: { name: r.bank.name, country: r.bank.country },
      state: r.state,
      redirect_url: r.redirectUrl,
      psu_type: 'personal',
      language: r.language,
    });
    if (!url || !/^https?:\/\//.test(url)) throw new ExpenseError('enableBankingFailed', { status: 200, reason: 'no approval page' });
    return url;
  }

  async finish(code: string) {
    const s = await this.post<{ session_id: string; accounts?: AccountResource[]; access?: { valid_until?: string } }>('/sessions', { code });
    return {
      sessionId: s.session_id,
      // Without a date, assume it is short: the user is then asked again rather than left with errors.
      validUntil: s.access?.valid_until ?? new Date(this.now().getTime() + 86_400_000).toISOString(),
      accounts: (s.accounts ?? []).flatMap((a) => toApprovedAccount(a)),
    };
  }

  async accounts(sessionId: string): Promise<ApprovedAccount[]> {
    const out: ApprovedAccount[] = [];
    for (const { uid } of await this.sessionAccounts(sessionId))
      out.push(...toApprovedAccount({ ...(await this.get<AccountResource>(`/accounts/${encodeURIComponent(uid)}/details`)), uid }));
    return out;
  }

  async fetchTransactions(input: BankImportInput): Promise<BankTransaction[]> {
    if (input.kind !== 'approval') throw new Error('Enable Banking only supports pulls with an approval.');
    // The uid belongs to one approval; the hash stays the same.
    const uid = (await this.sessionAccounts(input.sessionId)).find((a) => a.identification_hash === input.bankAccount)?.uid;
    if (!uid) throw new ExpenseError('approvalNeeded', { bank: '' });

    const days = (this.now().getTime() - Date.parse(input.earliest)) / 86_400_000;
    const query = new URLSearchParams({
      date_from: input.earliest,
      // "longest" gives what the bank has when it cannot go back as far as asked, instead of an error.
      strategy: days > SHORT_HISTORY_DAYS ? 'longest' : 'default',
    });
    const rows: EnableBankingTransaction[] = [];
    let complete = false;
    for (let page = 0; page < MAX_PAGES && !complete; page++) {
      const res = await this.get<{ transactions?: EnableBankingTransaction[]; continuation_key?: string | null }>(
        `/accounts/${encodeURIComponent(uid)}/transactions?${query}`,
      );
      rows.push(...(res.transactions ?? []));
      input.onProgress?.({ step: 'fetching', count: rows.length });
      // A page can be empty and still not be the last.
      if (res.continuation_key) query.set('continuation_key', res.continuation_key);
      else complete = true;
    }
    // Saving part of it would move the last booking on and leave a gap for good.
    if (!complete) throw new ExpenseError('enableBankingFailed', { status: 200, reason: `more than ${MAX_PAGES} pages` });
    return toBankTransactions(rows).filter((t) => t.date >= input.earliest);
  }

  private async sessionAccounts(sessionId: string): Promise<{ uid: string; identification_hash: string }[]> {
    const s = await this.get<{ status?: string; accounts_data?: { uid: string; identification_hash: string }[] }>(
      `/sessions/${encodeURIComponent(sessionId)}`,
    );
    if (s.status !== 'AUTHORIZED') throw new ExpenseError('approvalNeeded', { bank: '' });
    return (s.accounts_data ?? []).filter((a) => a.uid);
  }

  private get<T>(path: string): Promise<T> {
    return this.send<T>({ method: 'GET', path });
  }

  private post<T>(path: string, body: object): Promise<T> {
    return this.send<T>({ method: 'POST', path, body: JSON.stringify(body) });
  }

  private async send<T>(req: EnableBankingRequest): Promise<T> {
    const res = await this.transport.send(req);
    const json = parseJson(res.body);
    if (res.status >= 200 && res.status < 300 && json) return json as T;
    const { error, message, detail } = (json ?? {}) as { error?: string; message?: string; detail?: unknown };
    if (error && SESSION_GONE.has(error)) throw new ExpenseError('approvalNeeded', { bank: '' });
    if (error === 'NO_ACCOUNTS_ADDED') throw new ExpenseError('enableBankingNoAccounts');
    if (res.status === 429 || error === 'ASPSP_RATE_LIMIT_EXCEEDED') throw new ExpenseError('enableBankingRateLimit');
    const reason = [error, message, typeof detail === 'string' ? detail : ''].filter(Boolean).join(': ') || res.body;
    throw new ExpenseError('enableBankingFailed', { status: res.status, reason: reason.slice(0, 300) });
  }
}

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

/** Leaves out accounts that were not approved: they come without a uid. */
const toApprovedAccount = (a: AccountResource): ApprovedAccount[] => {
  if (!a.identification_hash || !a.uid) return [];
  const iban = a.account_id?.iban || undefined;
  return [
    {
      id: a.identification_hash,
      name: a.details || a.product || a.name || iban || a.identification_hash.slice(-6),
      iban,
      currency: a.currency,
    },
  ];
};

const oneLine = (parts: readonly string[] | null | undefined) => (parts ?? []).join(' ').replace(/\s+/g, ' ').trim();

/** Maps the booked rows; pending ones come again once they are booked. */
export const toBankTransactions = (rows: readonly EnableBankingTransaction[]): BankTransaction[] => {
  const seen = new Map<string, number>();
  return rows.flatMap((row) => {
    const date = row.booking_date || row.transaction_date || row.value_date;
    const { amount, currency } = row.transaction_amount ?? {};
    const size = Math.round(Math.abs(Number(amount)) * 100);
    const out = row.credit_debit_indicator === 'DBIT';
    if (row.status !== 'BOOK' || !date || !amount || !Number.isFinite(size) || (!out && row.credit_debit_indicator !== 'CRDT')) return [];
    if (currency !== 'EUR') {
      // The app adds up cents whatever their currency, so these would count as euros.
      console.warn(`[enablebanking] left out a ${currency} transaction of ${date}`);
      return [];
    }
    const merchant = (out ? row.creditor : row.debtor)?.name?.trim() || undefined;
    const remittance = oneLine(row.remittance_information);
    const type = row.bank_transaction_code?.description?.trim() ?? '';
    const amountCents = out ? -size : size;
    // Some banks give no reference. Two equal purchases on one day are then told apart by
    // counting them, which is stable because a pull always reads whole days.
    let externalId = row.entry_reference;
    if (!externalId) {
      const key = `h:${date}|${amountCents}|${merchant ?? ''}|${remittance}`;
      const nth = (seen.get(key) ?? 0) + 1;
      seen.set(key, nth);
      externalId = nth === 1 ? key : `${key}#${nth}`;
    }
    return [
      {
        externalId,
        date,
        description: remittance || type || merchant || 'Enable Banking',
        merchant,
        amountCents,
        currency,
        raw: {
          reference: row.entry_reference ?? '',
          bookingDate: row.booking_date ?? '',
          transactionDate: row.transaction_date ?? '',
          valueDate: row.value_date ?? '',
          amount,
          direction: row.credit_debit_indicator ?? '',
          currency,
          counterparty: merchant ?? '',
          remittanceInfo: remittance,
          transactionType: type,
          merchantCategory: row.merchant_category_code ?? '',
        },
      },
    ];
  });
};
