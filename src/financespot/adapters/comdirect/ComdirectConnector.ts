// comdirect REST API connector (Girokonto and Tagesgeld transactions, read-only).
// Browsers may not call api.comdirect.de directly (CORS), so every request goes
// through an HttpTransport; in the app that is the Apps Script relay.
//
// Login flow (comdirect's proprietary OAuth2 variant):
//   1. POST /oauth/token  grant_type=password          -> token for the SESSION scope
//   2. GET  /api/session/clients/user/v1/sessions       -> session identifier
//   3. POST .../sessions/{id}/validate                  -> TAN challenge (x-once-authentication-info)
//   4. PATCH .../sessions/{id} (+ TAN)                  -> session TAN active
//   5. POST /oauth/token  grant_type=cd_secondary      -> token for BANKING_RO
import { ACCOUNT_TYPE_NAME, type AccountType } from '../../domain/account';
import type { ErrorParams } from '../../../shared/domain/appError';
import { ExpenseError, type ErrorCode } from '../../domain/expenseError';
import type {
  ApiPullInput,
  BankConnector,
  BankCredentials,
  BankImportInput,
  BankTransaction,
  PullProgress,
  TanChallenge,
} from '../../application/ports/out';

export interface HttpRequest {
  method: 'GET' | 'POST' | 'PATCH';
  /** Path on api.comdirect.de, starting with /oauth/ or /api/. */
  path: string;
  headers: Record<string, string>;
  body?: string;
}

export interface HttpResponse {
  status: number;
  /** Only the headers the flow needs, lower-cased. */
  headers: Record<string, string>;
  body: string;
}

export type HttpTransport = (req: HttpRequest) => Promise<HttpResponse>;

/** Stops a runaway loop if the API never reports the end. Pages may hold only 20 rows, so this must cover years. */
const MAX_PAGES = 200;
/** Pause between pages to stay well under any rate limit. */
const PAGE_DELAY_MS = 1000;

interface AmountValue { value: string; unit: string }
interface AccountInfo { holderName?: string }
interface ComdirectTransaction {
  reference?: string;
  bookingStatus?: string;
  bookingDate?: string;
  amount?: AmountValue;
  remitter?: AccountInfo;
  deptor?: AccountInfo;
  creditor?: AccountInfo;
  remittanceInfo?: string;
  transactionType?: { key?: string; text?: string };
}
interface Page<T> { paging?: { index?: number; matches?: number }; values?: T[] }
interface AccountBalance {
  accountId: string;
  account?: { accountType?: { key?: string; text?: string }; accountDisplayId?: string };
}

export class ComdirectError extends ExpenseError {
  constructor(
    code: ErrorCode,
    params?: ErrorParams,
    readonly status?: number,
  ) {
    super(code, params);
  }
}

/** How comdirect marks each type: a key and, in case that differs, a word in the name. */
const API_TYPE: Record<AccountType, { key: string; text: RegExp }> = {
  giro: { key: 'CA', text: /giro/i },
  savings: { key: 'TG', text: /tagesgeld/i },
};

export class ComdirectConnector implements BankConnector {
  readonly id = 'comdirect';
  readonly displayName = 'comdirect';
  readonly supports = ['api'] as const;

  constructor(
    private readonly http: HttpTransport,
    private readonly sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  ) {}

  async fetchTransactions(input: BankImportInput): Promise<BankTransaction[]> {
    if (input.kind !== 'api') throw new Error('comdirect only supports API pulls.');
    const say = input.onProgress ?? (() => {});
    const api = new ComdirectSession(this.http);

    say({ step: 'login' });
    await api.login(input.credentials);
    say({ step: 'tan' });
    await api.activateSessionTan(input.tan);
    await api.upgradeToBanking(input.credentials);

    say({ step: 'account', type: input.accountType });
    const accountId = await api.accountId(input.accountType);
    return this.pageTransactions(api, accountId, input, say);
  }

  /** Pages from the newest booking backwards and stops at the first page that reaches before `earliest`. */
  private async pageTransactions(
    api: ComdirectSession,
    accountId: string,
    input: ApiPullInput,
    say: (p: PullProgress) => void,
  ): Promise<BankTransaction[]> {
    const out: BankTransaction[] = [];
    let first = 0;
    let newestFirst = true;
    // Without min-bookingDate comdirect only returns about the last 180 days. The parameter is
    // missing from the swagger file for accounts, but is reported to work in comdirect's community.
    const query = `transactionState=BOOKED&min-bookingDate=${input.earliest}`;
    for (let page = 0; page < MAX_PAGES; page++) {
      if (page > 0) await this.sleep(PAGE_DELAY_MS);
      const res = await api.get<Page<ComdirectTransaction>>(
        `/api/banking/v1/accounts/${encodeURIComponent(accountId)}/transactions?${query}&paging-first=${first}`,
      );
      const rows = res.values ?? [];
      const matches = res.paging?.matches;
      // Logged so the real page size and total are visible after the first pull.
      console.info(`[comdirect] page ${page}: ${rows.length} rows from index ${first}, ${matches ?? '?'} in total, last booking ${rows[rows.length - 1]?.bookingDate ?? '-'}`);
      if (!rows.length) break;
      // Stopping early is only safe if the API lists newest first; otherwise read every page.
      if (page === 0) newestFirst = (rows[0].bookingDate ?? '') >= (rows[rows.length - 1].bookingDate ?? '');

      let reachedEnd = false;
      for (const row of rows) {
        const tx = toBankTransaction(row);
        if (!tx) continue;
        if (tx.date < input.earliest) reachedEnd = true;
        else out.push(tx);
      }
      say({ step: 'fetching', count: out.length });
      first += rows.length;
      if ((reachedEnd && newestFirst) || (matches !== undefined && first >= matches)) break;
    }
    return out;
  }
}

/** One logged-in conversation with the API; tokens live only in this object. */
class ComdirectSession {
  private token = '';
  private sessionId = crypto.randomUUID();

  constructor(private readonly http: HttpTransport) {}

  async login(c: BankCredentials): Promise<void> {
    this.token = await this.oauth({
      client_id: c.clientId,
      client_secret: c.clientSecret,
      grant_type: 'password',
      username: c.username,
      password: c.password,
    });
  }

  async activateSessionTan(tan: (c: TanChallenge) => Promise<string | undefined>): Promise<void> {
    const sessions = await this.get<{ identifier: string }[]>('/api/session/clients/user/v1/sessions');
    const identifier = sessions[0]?.identifier;
    if (!identifier) throw new ComdirectError('comdirectNoSession');
    const body = JSON.stringify({ identifier, sessionTanActive: true, activated2FA: true });

    const validate = await this.send('POST', `/api/session/clients/user/v1/sessions/${identifier}/validate`, body);
    const info = parseJson<{ id?: string; typ?: string; challenge?: string }>(
      validate.headers['x-once-authentication-info'],
    );
    if (!info?.id) throw new ComdirectError('comdirectNoTan');

    const answer = await tan(toChallenge(info.typ, info.challenge));
    const headers: Record<string, string> = { 'x-once-authentication-info': JSON.stringify({ id: info.id }) };
    if (answer) headers['x-once-authentication'] = answer;
    await this.send('PATCH', `/api/session/clients/user/v1/sessions/${identifier}`, body, headers);
  }

  async upgradeToBanking(c: BankCredentials): Promise<void> {
    this.token = await this.oauth({
      client_id: c.clientId,
      client_secret: c.clientSecret,
      grant_type: 'cd_secondary',
      token: this.token,
    });
  }

  async accountId(type: AccountType): Promise<string> {
    const res = await this.get<Page<AccountBalance>>('/api/banking/clients/user/v2/accounts/balances');
    const accounts = res.values ?? [];
    const { key, text } = API_TYPE[type];
    const found =
      accounts.find((a) => a.account?.accountType?.key === key) ??
      accounts.find((a) => text.test(a.account?.accountType?.text ?? ''));
    if (!found) throw new ComdirectError('comdirectNoAccount', { type: ACCOUNT_TYPE_NAME[type] });
    return found.accountId;
  }

  async get<T>(path: string): Promise<T> {
    return parseJson<T>((await this.send('GET', path)).body) as T;
  }

  private async oauth(form: Record<string, string>): Promise<string> {
    const res = await this.http({
      method: 'POST',
      path: '/oauth/token',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(form).toString(),
    });
    const json = parseJson<{ access_token?: string; error?: string; error_description?: string }>(res.body);
    if (res.status !== 200 || !json?.access_token) {
      // comdirect's own reason (e.g. invalid_client vs. invalid_grant); it never echoes the credentials.
      const reason = [json?.error, json?.error_description].filter(Boolean).join(': ') || res.body.slice(0, 200);
      throw new ComdirectError(
        res.status === 400 || res.status === 401 ? 'comdirectLoginRejected' : 'comdirectLoginFailed',
        { status: res.status, reason },
        res.status,
      );
    }
    return json.access_token;
  }

  private async send(
    method: HttpRequest['method'],
    path: string,
    body?: string,
    extra: Record<string, string> = {},
  ): Promise<HttpResponse> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      Authorization: `Bearer ${this.token}`,
      'x-http-request-info': JSON.stringify({
        clientRequestId: { sessionId: this.sessionId, requestId: requestId() },
      }),
      ...extra,
    };
    if (body) headers['Content-Type'] = 'application/json';
    const res = await this.http({ method, path, headers, body });
    if (res.status < 200 || res.status >= 300)
      throw new ComdirectError(
        res.status === 429 ? 'comdirectRateLimit' : 'comdirectRequestFailed',
        { status: res.status, path: path.split('?')[0], reason: res.body.slice(0, 200) },
        res.status,
      );
    return res;
  }
}

/** comdirect wants a 9-digit request id that changes per call. */
let lastRequestId = 0;
const requestId = () => {
  lastRequestId = Math.max(lastRequestId + 1, Date.now() % 1_000_000_000);
  return String(lastRequestId % 1_000_000_000).padStart(9, '0');
};

const parseJson = <T>(text: string | undefined): T | undefined => {
  if (!text) return undefined;
  try {
    return JSON.parse(text) as T;
  } catch {
    return undefined;
  }
};

const toChallenge = (typ: string | undefined, challenge: string | undefined): TanChallenge => {
  if (typ === 'P_TAN' && challenge) return { kind: 'photo', image: `data:image/png;base64,${challenge}` };
  if (typ === 'M_TAN') return { kind: 'sms' };
  return { kind: 'push' };
};

/**
 * comdirect sends the Verwendungszweck as fixed-width lines prefixed "01", "02", …
 * This joins them back into one readable sentence.
 */
export const cleanRemittance = (raw: string | undefined): string => {
  if (!raw) return '';
  let text = raw;
  if (text.startsWith('01')) {
    const parts: string[] = [];
    let rest = text.slice(2);
    for (let n = 2; n <= 99; n++) {
      const tag = String(n).padStart(2, '0');
      const at = rest.indexOf(tag);
      if (at < 0) break;
      parts.push(rest.slice(0, at));
      rest = rest.slice(at + 2);
    }
    parts.push(rest);
    text = parts.join(' ');
  }
  return text.replace(/\s+/g, ' ').trim();
};

const toCents = (value: string) => Math.round(Number.parseFloat(value) * 100);

/** Maps one booked comdirect row; returns null for rows that cannot be stored safely. */
export const toBankTransaction = (row: ComdirectTransaction): BankTransaction | null => {
  if (row.bookingStatus !== 'BOOKED' || !row.bookingDate || !row.amount) return null;
  const amountCents = toCents(row.amount.value);
  if (!Number.isFinite(amountCents)) return null;
  const counterparty = (row.remitter ?? row.creditor ?? row.deptor)?.holderName?.trim();
  const remittance = cleanRemittance(row.remittanceInfo);
  const description = remittance || row.transactionType?.text || counterparty || 'comdirect';
  // reference is comdirect's unique id; the fallback keeps de-duplication stable if it is ever missing.
  const externalId =
    row.reference || `h:${row.bookingDate}|${row.amount.value}|${counterparty ?? ''}|${remittance}`;
  return {
    externalId,
    date: row.bookingDate,
    description,
    merchant: counterparty || undefined,
    amountCents,
    currency: row.amount.unit || 'EUR',
    raw: {
      reference: row.reference ?? '',
      bookingDate: row.bookingDate,
      amount: row.amount.value,
      currency: row.amount.unit,
      counterparty: counterparty ?? '',
      remittanceInfo: row.remittanceInfo ?? '',
      transactionType: row.transactionType?.text ?? row.transactionType?.key ?? '',
    },
  };
};
