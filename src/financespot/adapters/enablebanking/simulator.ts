// A pretend Enable Banking, written from its documentation, for tests and for
// `npm run dev`. It has no real data and is never part of the published app.
import type { EnableBankingRequest, EnableBankingResponse } from './EnableBankingConnector';

interface Session { bank: { name: string; country: string }; validUntil: string; status: string; uids: string[] }

const HASHES = ['sim-giro', 'sim-savings', 'sim-dollars'];
const ACCOUNTS = [
  { iban: 'ES9121000418450200051332', details: 'Cuenta corriente', currency: 'EUR' },
  { iban: 'ES7921000813610123456789', details: 'Cuenta de ahorro', currency: 'EUR' },
  { iban: 'ES1720852066623456789011', details: 'Dollar account', currency: 'USD' },
];
const PURCHASES = [
  ['Mercadona', '42.17'], ['Repsol', '55.00'], ['Bar Manolo', '3.20'], ['Bar Manolo', '3.20'], ['Netflix', '12.99'], ['Endesa', '61.48'],
];
const PAGE = 10;
const DAY_MS = 86_400_000;

export class EnableBankingSimulator {
  private readonly codes = new Map<string, Session>();
  private readonly sessions = new Map<string, Session>();
  private readonly waiting = new Map<string, { redirectUrl: string; state: string; session: Session }>();
  private lastId = 0;

  constructor(
    /** Path of the page where the user approves; opened on the site the user comes from. */
    private readonly approvePage: string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  handle({ method, path, body }: EnableBankingRequest): EnableBankingResponse {
    const url = new URL(path, 'http://x');
    const parts = url.pathname.split('/').filter(Boolean);
    const json = body ? JSON.parse(body) : {};
    if (method === 'POST' && url.pathname === '/auth') {
      const { access, aspsp, state, redirect_url } = json;
      if (!access?.valid_until || !aspsp?.name || !state || !redirect_url) return fail(422, 'WRONG_REQUEST_PARAMETERS');
      const id = this.id('auth');
      this.waiting.set(id, {
        redirectUrl: redirect_url,
        state,
        session: { bank: aspsp, validUntil: access.valid_until, status: 'AUTHORIZED', uids: HASHES.map((h) => this.id(h)) },
      });
      return ok({ url: new URL(`${this.approvePage}?id=${id}`, redirect_url).href, authorization_id: id, psu_id_hash: 'x' });
    }
    if (method === 'POST' && url.pathname === '/sessions') {
      const session = this.codes.get(json.code);
      if (!session) return fail(422, 'WRONG_AUTHORIZATION_CODE');
      this.codes.delete(json.code);
      const id = this.id('session');
      this.sessions.set(id, session);
      return ok({
        session_id: id,
        accounts: session.uids.map((uid, i) => ({ uid, ...account(i) })),
        aspsp: session.bank,
        psu_type: 'personal',
        access: { valid_until: session.validUntil },
      });
    }
    if (method === 'GET' && parts[0] === 'sessions') {
      const s = this.sessions.get(parts[1]);
      if (!s) return fail(404, 'SESSION_DOES_NOT_EXIST');
      return ok({
        status: this.statusOf(s),
        accounts: s.uids,
        accounts_data: s.uids.map((uid, i) => ({ uid, identification_hash: HASHES[i] })),
        aspsp: s.bank,
        access: { valid_until: s.validUntil },
      });
    }
    if (method === 'GET' && parts[0] === 'accounts') {
      const s = [...this.sessions.values()].find((x) => x.uids.includes(parts[1]));
      if (!s) return fail(404, 'ACCOUNT_DOES_NOT_EXIST');
      if (this.statusOf(s) !== 'AUTHORIZED') return fail(401, 'EXPIRED_SESSION');
      const i = s.uids.indexOf(parts[1]);
      if (parts[2] === 'details') return ok(account(i));
      if (parts[2] === 'transactions') return this.transactions(i, url.searchParams);
    }
    return fail(404, 'WRONG_REQUEST_PARAMETERS');
  }

  /** What the bank's page does: where the browser goes next. */
  decide(id: string, approve: boolean): string | undefined {
    const w = this.waiting.get(id);
    if (!w) return undefined;
    this.waiting.delete(id);
    const back = new URL(w.redirectUrl);
    back.searchParams.set('state', w.state);
    if (approve) {
      const code = this.id('code');
      this.codes.set(code, w.session);
      back.searchParams.set('code', code);
    } else {
      back.searchParams.set('error', 'access_denied');
      back.searchParams.set('error_description', 'Cancelled by user');
    }
    return back.href;
  }

  /** As if the user had withdrawn every approval at the bank. */
  revokeAll(): void {
    for (const s of this.sessions.values()) s.status = 'REVOKED';
  }

  private statusOf(s: Session): string {
    return Date.parse(s.validUntil) <= this.now().getTime() ? 'EXPIRED' : s.status;
  }

  /** One purchase every third day (every sixth day two equal ones), newest first; today's is still pending. */
  private transactions(accountIndex: number, q: URLSearchParams): EnableBankingResponse {
    const from = q.get('date_from') ?? '';
    const today = Math.floor(this.now().getTime() / DAY_MS);
    const all = [];
    for (let day = today; new Date(day * DAY_MS).toISOString().slice(0, 10) >= from && today - day < 800; day--) {
      if (day !== today && day % 3) continue;
      const date = new Date(day * DAY_MS).toISOString().slice(0, 10);
      const [name, amount] = PURCHASES[(day / 3) % PURCHASES.length | 0];
      for (let n = 0; n < (day % 6 ? 1 : 2); n++)
        all.push({
          // Like some banks, no reference on the repeated ones.
          entry_reference: day % 6 ? `sim-${accountIndex}-${day}` : null,
          transaction_amount: { currency: 'EUR', amount },
          credit_debit_indicator: 'DBIT',
          status: day === today ? 'PDNG' : 'BOOK',
          booking_date: day === today ? null : date,
          transaction_date: date,
          creditor: { name },
          remittance_information: ['COMPRA TARJETA', name.toUpperCase()],
        });
    }
    const start = Number(q.get('continuation_key') ?? 0);
    return ok({
      transactions: all.slice(start, start + PAGE),
      continuation_key: start + PAGE < all.length ? String(start + PAGE) : null,
    });
  }

  private id(prefix: string): string {
    return `${prefix}-${++this.lastId}`;
  }
}

const account = (i: number) => {
  const { iban, details, currency } = ACCOUNTS[i];
  return { account_id: { iban }, name: 'Test Person', details, currency, identification_hash: HASHES[i], usage: 'PRIV', cash_account_type: 'CACC' };
};
const ok = (body: unknown): EnableBankingResponse => ({ status: 200, body: JSON.stringify(body) });
const fail = (status: number, error: string): EnableBankingResponse => ({
  status,
  body: JSON.stringify({ message: error.toLowerCase().replaceAll('_', ' '), code: status, error }),
});
