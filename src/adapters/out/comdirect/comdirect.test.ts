import { describe, expect, it } from 'vitest';
import type { ApiPullInput, TanChallenge } from '../../../application/ports/out';
import { inheritCategory, pullWindowStart, reasonKey } from '../../../domain/bankSync';
import {
  cleanRemittance,
  ComdirectConnector,
  toBankTransaction,
  type HttpRequest,
  type HttpResponse,
} from './ComdirectConnector';

const ok = (body: unknown, headers: Record<string, string> = {}): HttpResponse => ({
  status: 200,
  headers,
  body: JSON.stringify(body),
});

const row = (ref: string, date: string, value = '-10.00') => ({
  reference: ref,
  bookingStatus: 'BOOKED',
  bookingDate: date,
  amount: { value, unit: 'EUR' },
  creditor: { holderName: 'REWE' },
  remittanceInfo: '01Einkauf',
});

/** A fake api.comdirect.de: login, session TAN, one Girokonto and paged transactions. */
const fakeApi = (pages: ReturnType<typeof row>[][], tanType = 'P_TAN_PUSH') => {
  const calls: HttpRequest[] = [];
  const total = pages.flat().length;
  const transport = async (req: HttpRequest): Promise<HttpResponse> => {
    calls.push(req);
    const path = req.path.split('?')[0];
    if (path === '/oauth/token') {
      const grant = new URLSearchParams(req.body).get('grant_type');
      return ok({ access_token: grant === 'password' ? 'tok1' : 'tok2' });
    }
    if (path.endsWith('/sessions')) return ok([{ identifier: 'S1' }]);
    if (path.endsWith('/validate'))
      return ok({}, { 'x-once-authentication-info': JSON.stringify({ id: 'C1', typ: tanType, challenge: 'iVBOR' }) });
    if (req.method === 'PATCH') return ok({ identifier: 'S1', sessionTanActive: true });
    if (path.endsWith('/accounts/balances'))
      return ok({
        values: [
          { accountId: 'TG', account: { accountType: { key: 'TG', text: 'Tagesgeld PLUS-Konto' } } },
          { accountId: 'GIRO', account: { accountType: { key: 'CA', text: 'Girokonto' } } },
        ],
      });
    if (path === '/api/banking/v1/accounts/GIRO/transactions') {
      const first = Number(new URL(`https://x${req.path}`).searchParams.get('paging-first'));
      let start = 0;
      const page = pages.find((p) => (start += p.length) > first) ?? [];
      return ok({ paging: { index: first, matches: total }, values: page });
    }
    if (path === '/api/banking/v1/accounts/TG/transactions')
      return ok({ paging: { index: 0, matches: 1 }, values: [row('tg1', '2026-12-01')] });
    return { status: 404, headers: {}, body: 'not found' };
  };
  return { calls, transport };
};

const input = (over: Partial<ApiPullInput> = {}): ApiPullInput => ({
  kind: 'api',
  accountType: 'giro',
  credentials: { username: 'u', password: 'p', clientId: 'c', clientSecret: 's' },
  tan: async () => undefined,
  earliest: '2026-01-01',
  ...over,
});
const noSleep = async () => {};

describe('ComdirectConnector', () => {
  it('logs in with session TAN, picks the Girokonto and stops paging at the cutoff', async () => {
    const api = fakeApi([
      [row('r1', '2026-12-20'), row('r2', '2026-06-01')],
      [row('r3', '2026-01-02'), row('r4', '2025-12-30')],
      [row('r5', '2025-06-01')],
    ]);
    const challenges: TanChallenge[] = [];
    const txs = await new ComdirectConnector(api.transport, noSleep).fetchTransactions(
      input({ tan: async (c) => (challenges.push(c), undefined) }),
    );
    expect(txs.map((t) => t.externalId)).toEqual(['r1', 'r2', 'r3']);
    expect(challenges).toEqual([{ kind: 'push' }]);
    const txCalls = api.calls.filter((c) => c.path.includes('/transactions'));
    expect(txCalls).toHaveLength(2); // never asked for the third page
    expect(txCalls.every((c) => c.headers.Authorization === 'Bearer tok2')).toBe(true);
    expect(txCalls.every((c) => c.path.includes('min-bookingDate=2026-01-01'))).toBe(true);
    const patch = api.calls.find((c) => c.method === 'PATCH')!;
    expect(patch.headers['x-once-authentication-info']).toBe('{"id":"C1"}');
    expect(patch.headers['x-once-authentication']).toBeUndefined();
  });

  it('sends the typed TAN for photoTAN', async () => {
    const api = fakeApi([[]], 'P_TAN');
    let shown: TanChallenge | undefined;
    await new ComdirectConnector(api.transport, noSleep).fetchTransactions(
      input({ tan: async (c) => ((shown = c), '123456') }),
    );
    expect(shown).toEqual({ kind: 'photo', image: 'data:image/png;base64,iVBOR' });
    expect(api.calls.find((c) => c.method === 'PATCH')!.headers['x-once-authentication']).toBe('123456');
  });

  it('stops after the last page reported by paging.matches', async () => {
    const api = fakeApi([[row('r1', '2026-12-20')], [row('r2', '2026-12-10')]]);
    const txs = await new ComdirectConnector(api.transport, noSleep).fetchTransactions(input());
    expect(txs).toHaveLength(2);
    expect(api.calls.filter((c) => c.path.includes('/transactions'))).toHaveLength(2);
  });

  it('reads the Tagesgeld account when asked, and says which type is missing', async () => {
    const api = fakeApi([[row('r1', '2026-12-20')]]);
    const steps: unknown[] = [];
    const txs = await new ComdirectConnector(api.transport, noSleep).fetchTransactions(
      input({ accountType: 'savings', onProgress: (p) => steps.push(p) }),
    );
    expect(txs.map((t) => t.externalId)).toEqual(['tg1']);
    expect(steps).toContainEqual({ step: 'account', type: 'savings' });

    const onlyGiro = async (req: HttpRequest) =>
      req.path.includes('/accounts/balances')
        ? ok({ values: [{ accountId: 'GIRO', account: { accountType: { key: 'CA', text: 'Girokonto' } } }] })
        : api.transport(req);
    await expect(
      new ComdirectConnector(onlyGiro, noSleep).fetchTransactions(input({ accountType: 'savings' })),
    ).rejects.toThrow('No Tagesgeld account');
  });

  it('explains a rejected login', async () => {
    const transport = async (): Promise<HttpResponse> => ({ status: 401, headers: {}, body: '{}' });
    await expect(new ComdirectConnector(transport, noSleep).fetchTransactions(input())).rejects.toThrow(
      'rejected the login',
    );
  });
});

describe('comdirect mapping', () => {
  it('joins the numbered remittance lines', () => {
    expect(cleanRemittance('01REWE SAGT DANKE   02Karte 1234   ')).toBe('REWE SAGT DANKE Karte 1234');
    expect(cleanRemittance('Miete Dezember')).toBe('Miete Dezember');
  });

  it('maps a booked row and skips pending ones', () => {
    expect(toBankTransaction(row('r1', '2026-12-01', '-12.34'))).toMatchObject({
      externalId: 'r1',
      date: '2026-12-01',
      description: 'Einkauf',
      merchant: 'REWE',
      amountCents: -1234,
      currency: 'EUR',
    });
    expect(toBankTransaction({ ...row('r', '2026-12-01'), bookingStatus: 'NOTBOOKED' })).toBeNull();
  });
});

describe('bank sync rules', () => {
  it('reaches back a year on the first pull, three days before the last booking afterwards', () => {
    const now = new Date('2026-12-29T10:00:00Z');
    expect(pullWindowStart(undefined, now)).toBe('2025-12-29');
    expect(pullWindowStart({ id: 'x', lastBookingDate: '2026-12-20' }, now)).toBe('2026-12-17');
  });

  it('matches reasons regardless of numbers and case', () => {
    expect(reasonKey({ description: 'Rechnung 123/2026' })).toBe(reasonKey({ description: 'RECHNUNG 9' }));
    const history = [
      { id: '1', date: '2026-01-01', description: 'x', merchant: 'Vattenfall', amount: { cents: -1, currency: 'EUR' }, categoryId: 'housing', source: 'manual' as const },
    ];
    expect(inheritCategory({ description: 'y', merchant: 'VATTENFALL' }, history)).toBe('housing');
    expect(inheritCategory({ description: 'y', merchant: 'Other' }, history)).toBe('uncategorized');
  });
});
