import { createSign, createVerify, generateKeyPairSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { AccountService } from '../../application/services/AccountService';
import { BankApprovalService } from '../../application/services/BankApprovalService';
import { BankImportService } from '../../application/services/BankImportService';
import type { BankTransactionRecord, PendingApproval } from '../../application/ports/out';
import { bankIdOf, bankRefOf, connectionOf, connectionsOf, type Account } from '../../domain/account';
import type { BankApproval, BankSyncState } from '../../domain/bankSync';
import type { Expense } from '../../domain/expense';
import { searchOptions } from '../../../shared/ui/kit/search';
import { InMemoryRecordStore } from '../../../shared/adapters/memory/InMemoryRecordStore';
import { StaticCategoryRepository } from '../memory/StaticCategoryRepository';
import { BundledBankDirectory } from './BundledBankDirectory';
import { EnableBankingConnector, toBankTransactions, type EnableBankingRequest, type EnableBankingTransaction } from './EnableBankingConnector';
import { EnableBankingSimulator } from './simulator';

const row = (over: Partial<EnableBankingTransaction> = {}): EnableBankingTransaction => ({
  entry_reference: 'r1',
  transaction_amount: { currency: 'EUR', amount: '1.23' },
  credit_debit_indicator: 'DBIT',
  status: 'BOOK',
  booking_date: '2026-12-03',
  creditor: { name: 'Mercadona' },
  debtor: { name: 'Me' },
  remittance_information: ['Card', ' payment'],
  ...over,
});

const setup = () => {
  let time = new Date('2026-12-29T10:00:00Z');
  const now = () => time;
  const simulator = new EnableBankingSimulator('/approve', now);
  const calls: EnableBankingRequest[] = [];
  const connector = new EnableBankingConnector(
    { ready: async () => true, send: async (req) => (calls.push(req), simulator.handle(req)) },
    now,
  );
  const accounts = new InMemoryRecordStore<Account>();
  const expenses = new InMemoryRecordStore<Expense>();
  const raw = new InMemoryRecordStore<BankTransactionRecord>();
  const sync = new InMemoryRecordStore<BankSyncState>();
  const approvals = new InMemoryRecordStore<BankApproval>();
  let n = 0;
  const ids = { next: () => `id${++n}` };
  let kept: PendingApproval | undefined;
  const pending = { save: (p: PendingApproval) => void (kept = p), take: () => { const p = kept; kept = undefined; return p; } };
  const accountSvc = new AccountService({ accounts, expenses, sync, raw, ids });
  const approvalSvc = new BankApprovalService({ gateway: connector, directory: new BundledBankDirectory(), accounts, approvals, raw, pending, ids, now });
  const banks = new BankImportService([connector], { accounts, expenses, sync, raw, approvals, categories: new StaticCategoryRepository(), ids, now });
  const page = { redirectUrl: 'https://app.example/MaxiSpot/', language: 'en' };
  /** The user's trip to the bank and back. */
  const visitBank = async (accountId: string, approve = true, again = false) => {
    const next = await approvalSvc.connect(accountId, page, again);
    if (next.kind !== 'redirect') throw new Error('expected to be sent to the bank');
    const back = new URL(simulator.decide(new URL(next.url).searchParams.get('id')!, approve)!);
    const q = back.searchParams;
    return { state: q.get('state')!, code: q.get('code') ?? undefined, error: q.get('error_description') ?? undefined };
  };
  const add = (name: string, bankId = 'ES/CaixaBank') => accountSvc.add({ name, bankId, connection: 'enablebanking' });
  return { simulator, calls, connector, accounts, expenses, raw, approvals, accountSvc, approvalSvc, banks, visitBank, add, page, pass: (days: number) => (time = new Date(time.getTime() + days * 86_400_000)) };
};

describe('Enable Banking transactions', () => {
  it('maps direction, counterparty and text', () => {
    expect(toBankTransactions([row(), row({ entry_reference: 'r2', credit_debit_indicator: 'CRDT', debtor: { name: 'Employer' } })])).toMatchObject([
      { externalId: 'r1', date: '2026-12-03', amountCents: -123, merchant: 'Mercadona', description: 'Card payment', currency: 'EUR' },
      { externalId: 'r2', amountCents: 123, merchant: 'Employer' },
    ]);
    // Whatever sign a bank puts on the amount, the direction decides.
    expect(toBankTransactions([row({ transaction_amount: { currency: 'EUR', amount: '-19.99' } })])[0].amountCents).toBe(-1999);
  });

  it('leaves out what is pending, unusable or not in euros', () => {
    const usd = { currency: 'USD', amount: '5.00' };
    expect(toBankTransactions([row({ status: 'PDNG' }), row({ booking_date: null }), row({ transaction_amount: usd }), row({ credit_debit_indicator: undefined })])).toEqual([]);
  });

  it('tells equal purchases without a reference apart, the same way each time', () => {
    const rows = [row({ entry_reference: null }), row({ entry_reference: null }), row({ entry_reference: null, booking_date: '2026-12-04' })];
    const ids = toBankTransactions(rows).map((t) => t.externalId);
    expect(new Set(ids).size).toBe(3);
    expect(toBankTransactions([...rows].reverse()).map((t) => t.externalId).sort()).toEqual([...ids].sort());
  });
});

describe('Connecting and pulling through Enable Banking', () => {
  it('approves, links the chosen account and pulls every page once', async () => {
    const s = setup();
    const account = await s.add('Caixa');
    expect(await s.banks.statuses()).toMatchObject([{ accountId: account.id, method: 'approval', approval: 'none' }]);
    const back = await s.visitBank(account.id);
    expect(JSON.parse(s.calls[0].body!)).toMatchObject({
      aspsp: { name: 'CaixaBank', country: 'ES' }, psu_type: 'personal', redirect_url: s.page.redirectUrl,
      access: { valid_until: '2027-06-27T09:00:00.000Z', transactions: true },
    });
    const { choices } = await s.approvalSvc.finish(back);
    expect(choices).toMatchObject([{ id: 'sim-giro', iban: 'ES9121000418450200051332' }, { id: 'sim-savings' }, { id: 'sim-dollars', problem: 'currency' }]);
    await s.approvalSvc.choose(account.id, 'sim-giro');
    expect(await s.banks.statuses()).toMatchObject([{ approval: 'valid', approvedUntil: '2027-06-27T09:00:00.000Z' }]);

    const first = await s.banks.pullApproved(account.id);
    expect(first.imported).toBeGreaterThan(100);
    expect(s.calls.some((c) => c.path.includes('continuation_key'))).toBe(true);
    expect(s.calls.at(-1)!.path).toContain('strategy=longest');
    expect((await s.expenses.list()).every((e) => e.source === 'bank:enablebanking' && e.accountId === account.id)).toBe(true);
    expect((await s.banks.pullApproved(account.id)).imported).toBe(0);
    expect(s.calls.at(-1)!.path).toContain('strategy=default');
    expect((await s.banks.pullApproved(account.id, undefined, 365)).imported).toBe(0);
  });

  it('uses one approval for all accounts of a bank, each linked once', async () => {
    const s = setup();
    const a = await s.add('Caixa');
    await s.approvalSvc.finish(await s.visitBank(a.id));
    await s.approvalSvc.choose(a.id, 'sim-giro');
    const b = await s.add('Caixa savings');
    const next = await s.approvalSvc.connect(b.id, s.page);
    expect(next).toMatchObject({ kind: 'choose', choices: [{ id: 'sim-giro', problem: 'taken' }, { id: 'sim-savings', name: 'Cuenta de ahorro' }, {}] });
    await expect(s.approvalSvc.choose(b.id, 'sim-giro')).rejects.toThrow('already linked to "Caixa"');
    const other = await s.add('Revolut', 'ES/Revolut');
    expect((await s.approvalSvc.connect(other.id, s.page)).kind).toBe('redirect');
  });

  it('asks to reconnect once expired or withdrawn, and then goes on with the same account', async () => {
    const s = setup();
    const a = await s.add('Caixa');
    await s.approvalSvc.finish(await s.visitBank(a.id));
    await s.approvalSvc.choose(a.id, 'sim-giro');
    await s.banks.pullApproved(a.id);

    s.simulator.revokeAll();
    await expect(s.banks.pullApproved(a.id)).rejects.toThrow('approval for CaixaBank has expired');
    expect(await s.approvals.list()).toEqual([]);
    expect(await s.banks.statuses()).toMatchObject([{ approval: 'expired' }]);

    expect(await s.approvalSvc.finish(await s.visitBank(a.id))).toEqual({ accountId: a.id });
    expect((await s.banks.pullApproved(a.id)).imported).toBe(0);
    s.pass(181);
    expect(await s.banks.statuses()).toMatchObject([{ approval: 'expired' }]);
    await expect(s.banks.pullApproved(a.id)).rejects.toThrow('expired');
  });

  it('refuses a cancelled, foreign or repeated return from the bank', async () => {
    const s = setup();
    const a = await s.add('Caixa');
    await expect(s.approvalSvc.finish(await s.visitBank(a.id, false))).rejects.toThrow('Cancelled by user');
    await expect(s.approvalSvc.finish({ ...(await s.visitBank(a.id)), state: 'other' })).rejects.toThrow('not started here');
    const back = await s.visitBank(a.id);
    await s.approvalSvc.finish(back);
    await expect(s.approvalSvc.finish(back)).rejects.toThrow('already used');
  });

  it('keeps the link when only the name changes, and drops it with the connection', async () => {
    const s = setup();
    const a = await s.add('Caixa');
    await s.approvalSvc.finish(await s.visitBank(a.id));
    await s.approvalSvc.choose(a.id, 'sim-giro');
    const same = { name: 'Main', bankId: 'ES/CaixaBank', connection: 'enablebanking' } as const;
    expect(await s.accountSvc.update(a.id, same)).toMatchObject({ name: 'Main', bankAccount: 'sim-giro' });
    expect(await s.accountSvc.update(a.id, { name: 'Main', bankId: 'ES/CaixaBank' })).toEqual({ id: a.id, name: 'Main', bankId: 'ES/CaixaBank' });
  });

  it('explains API errors', async () => {
    const failing = (status: number, error: string) =>
      new EnableBankingConnector({ ready: async () => true, send: async () => ({ status, body: JSON.stringify({ message: 'm', error }) }) });
    await expect(failing(403, 'NO_ACCOUNTS_ADDED').finish('c')).rejects.toThrow('no linked accounts');
    await expect(failing(429, 'ASPSP_RATE_LIMIT_EXCEEDED').finish('c')).rejects.toThrow('limiting');
    await expect(failing(422, 'WRONG_ASPSP_PROVIDED').finish('c')).rejects.toThrow('(422): WRONG_ASPSP_PROVIDED: m');
  });
});

describe('Banks', () => {
  it('lists the banks Enable Banking supports, with both connections for comdirect', async () => {
    const banks = await new BundledBankDirectory().list();
    const ids = banks.map(bankIdOf);
    expect(ids).toEqual(expect.arrayContaining(['comdirect', 'ES/CaixaBank', 'ES/Revolut', 'DE/Revolut']));
    expect(new Set(ids).size).toBe(ids.length);
    for (const b of banks) expect(bankRefOf(bankIdOf(b))).toEqual({ name: b.name, country: b.country });
    expect(connectionsOf('comdirect')).toEqual(['comdirect', 'enablebanking']);
    expect(connectionsOf('ES/CaixaBank')).toEqual(['enablebanking']);
  });

  it('reads accounts saved before there was a choice as the comdirect API', () => {
    expect(connectionOf({ bankId: 'comdirect', type: 'giro' })).toBe('comdirect');
    expect(connectionOf({ bankId: 'comdirect' })).toBeUndefined();
  });

  it('is searched by words, whatever the accents, best match first', () => {
    const options = [
      { value: 'a', label: 'Caixa Rural La Vall', hint: 'Spain' },
      { value: 'b', label: 'CaixaBank', hint: 'Spain', keywords: 'La Caixa' },
      { value: 'c', label: 'Bankhaus Spängler', hint: 'Austria' },
    ];
    const find = (q: string) => searchOptions(options, q).map((o) => o.value);
    expect(find('la caixa')).toEqual(['b', 'a']);
    expect(find('caixabank spain')).toEqual(['b']);
    expect(find('spangler')).toEqual(['c']);
    expect(find('nothing')).toEqual([]);
  });
});

describe('The relay script', () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  const relay = (props: Record<string, string>) => {
    const sent: { url: string; options: { headers: Record<string, string>; payload?: string } }[] = [];
    const script: Record<string, any> = {
      PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => props[k] ?? null }) },
      Utilities: {
        base64EncodeWebSafe: (v: string | Buffer) => Buffer.from(v as string).toString('base64').replaceAll('+', '-').replaceAll('/', '_'),
        computeRsaSha256Signature: (value: string, key: string) => createSign('RSA-SHA256').update(value).sign(key),
      },
      UrlFetchApp: {
        fetch: (url: string, options: (typeof sent)[number]['options']) => (sent.push({ url, options }), { getResponseCode: () => 200, getContentText: () => '{}' }),
      },
    };
    runInNewContext(readFileSync('apps-script/Relay.gs', 'utf8'), script);
    return { script, sent };
  };
  const KEYS = { ENABLE_BANKING_APP_ID: 'app-1', ENABLE_BANKING_PRIVATE_KEY: privateKey };

  it.each([['as in the file', privateKey], ['with its line breaks lost', privateKey.replace(/\n/g, ' ')]])('signs requests with the key %s', (_, key) => {
    const { script, sent } = relay({ ...KEYS, ENABLE_BANKING_PRIVATE_KEY: key });
    expect(script.enableBankingReady()).toBe(true);
    expect(script.enableBanking({ method: 'POST', path: '/auth', body: '{"a":1}' })).toEqual({ status: 200, body: '{}' });
    expect(sent[0]).toMatchObject({ url: 'https://api.enablebanking.com/auth', options: { payload: '{"a":1}' } });
    const [header, claims, signature] = sent[0].options.headers.Authorization.replace('Bearer ', '').split('.');
    const read = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString());
    expect(read(header)).toEqual({ typ: 'JWT', alg: 'RS256', kid: 'app-1' });
    expect(read(claims)).toMatchObject({ iss: 'enablebanking.com', aud: 'api.enablebanking.com' });
    expect(read(claims).exp - read(claims).iat).toBe(300);
    expect(createVerify('RSA-SHA256').update(`${header}.${claims}`).verify(publicKey, Buffer.from(signature, 'base64url'))).toBe(true);
  });

  it('forwards every call the connector makes, and nothing else', async () => {
    const { script, sent } = relay(KEYS);
    const s = setup();
    const a = await s.add('Caixa');
    await s.approvalSvc.finish(await s.visitBank(a.id));
    await s.approvalSvc.choose(a.id, 'sim-giro');
    await s.banks.pullApproved(a.id);
    await s.approvalSvc.connect((await s.add('Second')).id, s.page);
    for (const call of s.calls) script.enableBanking(call);
    expect(sent).toHaveLength(s.calls.length);
    for (const [method, path] of [['POST', '/payments'], ['DELETE', '/sessions/x'], ['GET', '/accounts/../payments/x'], ['GET', 'https://evil.example/']])
      expect(() => script.enableBanking({ method, path }), path).toThrow('Not allowed');
  });

  it('says what is missing', () => {
    expect(relay({}).script.enableBankingReady()).toBe(false);
    expect(() => relay({}).script.enableBanking({ method: 'POST', path: '/auth' })).toThrow('not set');
    const old = { ...KEYS, ENABLE_BANKING_PRIVATE_KEY: '-----BEGIN RSA PRIVATE KEY-----' };
    expect(() => relay(old).script.enableBanking({ method: 'POST', path: '/auth' })).toThrow('must start with');
  });
});
