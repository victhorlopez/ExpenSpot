import type { CategoryRule } from '../../domain/categoryRules';
import { CategoryRuleService } from './CategoryRuleService';
import type { Category } from '../../domain/category';
import { describe, expect, it } from 'vitest';
import { InMemoryExpenseRepository } from '../../adapters/out/memory/InMemoryExpenseRepository';
import { InMemoryImageStore } from '../../adapters/out/memory/InMemoryImageStore';
import { StaticCategoryRepository } from '../../adapters/out/memory/StaticCategoryRepository';
import { money } from '../../domain/money';
import { InMemoryRecordStore } from '../../adapters/out/memory/InMemoryRecordStore';
import { period } from '../../domain/period';
import { DEFAULT_PRODUCT_CATEGORIES } from '../../domain/productCategory';
import type { ParsedReceipt, ReceiptCorrection, ReceiptLineRecord } from '../../domain/receipt';
import { ExpensesSource } from '../sources/ExpensesSource';
import { ShoppingSource } from '../sources/ShoppingSource';
import { AnalyticsService } from './AnalyticsService';
import type { BankConnector, BankImportInput, BankTransactionRecord } from '../ports/out';
import type { BankSyncState } from '../../domain/bankSync';
import { BankImportService } from './BankImportService';
import { ExpenseService } from './ExpenseService';
import { ReceiptService } from './ReceiptService';
import { InMemoryPendingScanStore } from '../../adapters/out/memory/InMemoryPendingScanStore';
import { MAX_PENDING_SCANS } from '../../domain/pendingScan';

const seqIds = () => {
  let n = 0;
  return { next: () => `id-${++n}` };
};

describe('ExpenseService', () => {
  it('adds custom categories to the profile and classifies with their keywords', async () => {
    const custom = new InMemoryRecordStore<Category>();
    const svc = new ExpenseService(new InMemoryExpenseRepository(), new StaticCategoryRepository(undefined, custom), seqIds());
    const pets = await svc.addCategory(' Pets ', 'Fressnapf, vet');
    expect(pets).toEqual({ id: 'custom-pets', name: 'Pets', keywords: ['fressnapf', 'vet'] });
    expect(await custom.list()).toHaveLength(1);
    expect((await svc.categories()).map((c) => c.id)).toContain('custom-pets');
    await expect(svc.addCategory('pets')).rejects.toThrow(/already exists/);
    const e = await svc.add({ date: '2026-12-01', description: 'FRESSNAPF Berlin', amountCents: -1999 });
    expect(e.categoryId).toBe('custom-pets');
  });

  it('adds, auto-classifies and reclassifies', async () => {
    const svc = new ExpenseService(new InMemoryExpenseRepository(), new StaticCategoryRepository(), seqIds());
    const e = await svc.add({ date: '2026-12-01', description: 'REWE Markt', amountCents: -2350 });
    expect(e.categoryId).toBe('groceries');
    const updated = await svc.classify(e.id, 'shopping');
    expect((await svc.list())[0].categoryId).toBe(updated.categoryId);
  });

  it('rejects invalid input', async () => {
    const svc = new ExpenseService(new InMemoryExpenseRepository(), new StaticCategoryRepository(), seqIds());
    await expect(svc.add({ date: 'nope', description: 'x', amountCents: 1 })).rejects.toThrow();
    await expect(svc.add({ date: '2026-01-01', description: ' ', amountCents: 1 })).rejects.toThrow();
  });
});

describe('ReceiptService', () => {
  const setup = (parsed: ParsedReceipt) => {
    const expenses = new InMemoryExpenseRepository();
    const lines = new InMemoryRecordStore<ReceiptLineRecord>();
    const corrections = new InMemoryRecordStore<ReceiptCorrection>();
    const pending = new InMemoryPendingScanStore();
    const clock = { now: new Date('2026-12-29T10:00:00Z') };
    const svc = new ReceiptService({
      parser: { parse: async () => parsed },
      pending,
      now: () => clock.now,
      images: new InMemoryImageStore(),
      expenses,
      lines,
      corrections,
      categories: new StaticCategoryRepository(),
      productCategories: new StaticCategoryRepository(DEFAULT_PRODUCT_CATEGORIES),
      ids: seqIds(),
    });
    return { svc, expenses, lines, corrections, pending, clock };
  };
  const ticket: ParsedReceipt = {
    merchant: 'Lidl',
    date: '2026-12-20',
    lines: [
      { description: 'Milch', amount: money(119), ocrText: 'Milch 1,19 A' },
      { description: 'Brot', amount: money(249), ocrText: 'Brot 2,49 A' },
      { description: 'XYZ 123', amount: money(99), ocrText: 'XYZ 123 0,99 A' },
    ],
    rawText: '',
  };

  it("uses the parser's category when it is a known one", async () => {
    const { svc } = setup({
      ...ticket,
      lines: [
        { ...ticket.lines[0], productCategoryId: 'drinks' },
        { ...ticket.lines[1], productCategoryId: 'made-up' },
      ],
    });
    const r = await svc.scan(new Blob(['x']));
    expect(r.lines.map((l) => l.productCategoryId)).toEqual(['drinks', 'bakery']);
  });

  it('pre-fills product categories on scan', async () => {
    const { svc } = setup(ticket);
    const r = await svc.scan(new Blob(['x']));
    expect(r.lines.map((l) => l.productCategoryId)).toEqual(['dairy', 'bakery', 'other']);
  });

  it('saves the ticket as one expense plus flat line records', async () => {
    const { svc, lines } = setup(ticket);
    const img = new Blob(['x']);
    const e = await svc.confirm(img, await svc.scan(img));
    expect(e.amount.cents).toBe(-467);
    expect(e.categoryId).toBe('groceries');
    const saved = await lines.list();
    expect(saved).toHaveLength(3);
    expect(saved.every((l) => l.expenseId === e.id && l.date === '2026-12-20' && l.merchant === 'Lidl')).toBe(true);
  });

  it('learns from corrections and applies them on the next scan', async () => {
    const { svc } = setup(ticket);
    const img = new Blob(['x']);
    const scanned = await svc.scan(img);
    const edited = { ...scanned, lines: scanned.lines.map((l, i) => (i === 2 ? { ...l, description: 'Zahnpasta', productCategoryId: 'household' } : l)) };
    const e = await svc.confirm(img, edited);
    const again = await svc.scan(img);
    expect(again.lines[2]).toMatchObject({ description: 'Zahnpasta', productCategoryId: 'household' });

    const milk = (await svc.lines(e.id))[0];
    await svc.recategorizeLine(milk.id, 'drinks');
    expect((await svc.scan(img)).lines[0].productCategoryId).toBe('drinks');
    await expect(svc.recategorizeLine(milk.id, 'nope')).rejects.toThrow();
  });
});

describe('ReceiptService pending scans', () => {
  const setup = () => {
    const pending = new InMemoryPendingScanStore();
    const clock = { now: new Date('2026-12-29T10:00:00Z') };
    const svc = new ReceiptService({
      parser: { parse: async () => ({ lines: [], rawText: '' }) },
      pending,
      now: () => clock.now,
      images: new InMemoryImageStore(),
      expenses: new InMemoryExpenseRepository(),
      lines: new InMemoryRecordStore<ReceiptLineRecord>(),
      corrections: new InMemoryRecordStore<ReceiptCorrection>(),
      categories: new StaticCategoryRepository(),
      productCategories: new StaticCategoryRepository(DEFAULT_PRODUCT_CATEGORIES),
      ids: seqIds(),
    });
    return { svc, clock };
  };

  it('keeps photos newest first and returns their image', async () => {
    const { svc, clock } = setup();
    const a = await svc.queueScan(new Blob(['a']), 'offline');
    clock.now = new Date('2026-12-29T11:00:00Z');
    const b = await svc.queueScan(new Blob(['bb']));
    expect((await svc.pendingScans()).map((s) => s.id)).toEqual([b.id, a.id]);
    expect(a).toMatchObject({ sizeBytes: 1, reason: 'offline' });
    expect(await (await svc.pendingImage(b.id))!.text()).toBe('bb');
  });

  it('refuses a new photo when the queue is full', async () => {
    const { svc } = setup();
    for (let i = 0; i < MAX_PENDING_SCANS; i++) await svc.queueScan(new Blob(['x']));
    await expect(svc.queueScan(new Blob(['x']))).rejects.toThrow(/already waiting/);
    expect(await svc.pendingScans()).toHaveLength(MAX_PENDING_SCANS);
  });

  it('deletes photos one by one, all at once, and after the age limit', async () => {
    const { svc, clock } = setup();
    const old = await svc.queueScan(new Blob(['x']));
    clock.now = new Date('2027-01-20T10:00:00Z');
    const keep = await svc.queueScan(new Blob(['x']));
    const gone = await svc.queueScan(new Blob(['x']));
    await svc.removePendingScan(gone.id);
    clock.now = new Date('2027-02-01T10:00:00Z'); // `old` is now 34 days old
    expect((await svc.pendingScans()).map((s) => s.id)).toEqual([keep.id]);
    expect(await svc.pendingImage(old.id)).toBeUndefined();
    await svc.clearPendingScans();
    expect(await svc.pendingScans()).toEqual([]);
  });
});

describe('AnalyticsService with both sources', () => {
  it('feeds expenses and receipt lines through the same dashboard', async () => {
    const expenses = new InMemoryExpenseRepository([
      { id: 'a', date: '2026-11-03', description: 'Rent', amount: money(-90000), categoryId: 'housing', source: 'manual' },
      { id: 'b', date: '2026-11-01', description: 'Gehalt', amount: money(300000), categoryId: 'income', source: 'manual' },
    ]);
    const lines = new InMemoryRecordStore<ReceiptLineRecord>([
      { id: 'l1', expenseId: 'x', date: '2026-11-05', merchant: 'REWE', lineNo: 1, description: 'Milch', amountCents: 119, currency: 'EUR', productCategoryId: 'dairy' },
    ]);
    const svc = new AnalyticsService([
      new ExpensesSource(expenses, new StaticCategoryRepository()),
      new ShoppingSource(lines, new StaticCategoryRepository(DEFAULT_PRODUCT_CATEGORIES)),
    ]);
    const nov = period('2026-11');
    const overview = await svc.dashboard('expenses', nov);
    expect(overview.kpis).toMatchObject({ spent: 90000, income: 300000, net: 210000 });
    expect(overview.categories.some((c) => c.id === 'income')).toBe(false);
    const shopping = await svc.dashboard('shopping', nov);
    expect(shopping.source.hasIncome).toBe(false);
    expect(shopping.byCategory).toEqual([{ categoryId: 'dairy', cents: 119, count: 1 }]);
    await expect(svc.dashboard('nope', nov)).rejects.toThrow();
  });
});

describe('BankImportService', () => {
  const txs = [
    { externalId: 'a', date: '2026-12-01', description: 'Abo 123', merchant: 'NETFLIX', amountCents: -1299, currency: 'EUR' },
    { externalId: 'b', date: '2026-12-02', description: 'Gehalt', amountCents: 300000, currency: 'EUR' },
  ];
  const fake = (seen: BankImportInput[] = []): BankConnector => ({
    id: 'fake',
    displayName: 'Fake Bank',
    supports: ['file', 'api'],
    fetchTransactions: async (input) => (seen.push(input), txs),
  });
  const setup = (connector = fake(), expenses = new InMemoryExpenseRepository()) => {
    const sync = new InMemoryRecordStore<BankSyncState>();
    const raw = new InMemoryRecordStore<BankTransactionRecord>();
    const svc = new BankImportService([connector], {
      expenses,
      sync,
      raw,
      categories: new StaticCategoryRepository(),
      ids: seqIds(),
      now: () => new Date('2026-12-29T10:00:00Z'),
    });
    return { svc, sync, raw, expenses };
  };
  const creds = { username: 'u', password: 'p', clientId: 'c', clientSecret: 's' };
  const noTan = async () => undefined;

  it('imports, classifies by keyword and skips duplicates on re-import', async () => {
    const { svc, expenses, raw } = setup();
    const input = { kind: 'file' as const, file: new File([''], 'x.csv') };
    expect(await svc.import('fake', input)).toEqual({ imported: 2, skippedDuplicates: 0 });
    expect(await svc.import('fake', input)).toEqual({ imported: 0, skippedDuplicates: 2 });
    expect((await expenses.list()).map((e) => e.categoryId)).toEqual(['subscriptions', 'income']);
    expect((await raw.list()).map((r) => r.id)).toEqual(['fake:a', 'fake:b']);
  });

  it('prefers the category of an earlier transaction with the same reason over keywords', async () => {
    const expenses = new InMemoryExpenseRepository();
    await expenses.save({
      id: 'old', date: '2026-11-01', description: 'Abo 99', merchant: 'Netflix', amount: money(-1299),
      categoryId: 'shopping', source: 'manual',
    });
    const { svc } = setup(fake(), expenses);
    await svc.pull('fake', creds, noTan);
    const byExt = Object.fromEntries((await expenses.list()).map((e) => [e.externalId, e.categoryId]));
    expect(byExt).toMatchObject({ a: 'shopping', b: 'income' });
  });

  it('pulls the last year first, then only since the last booking, and records the pull', async () => {
    const seen: BankImportInput[] = [];
    const { svc, sync } = setup(fake(seen));
    expect((await svc.status('fake')).stale).toBe(true);
    await svc.pull('fake', creds, noTan);
    await svc.pull('fake', creds, noTan);
    expect(seen.map((i) => (i.kind === 'api' ? i.earliest : ''))).toEqual(['2025-12-29', '2026-11-29']);
    expect(await sync.list()).toEqual([
      { id: 'fake', lastPulledAt: '2026-12-29T10:00:00.000Z', lastBookingDate: '2026-12-02' },
    ]);
    expect(await svc.status('fake')).toMatchObject({ ageDays: 0, stale: false });
  });

  it('runs only one pull at a time and records nothing when a pull fails', async () => {
    let release!: () => void;
    const slow: BankConnector = { ...fake(), fetchTransactions: () => new Promise((r) => (release = () => r(txs))) };
    const { svc, sync } = setup(slow);
    const first = svc.pull('fake', creds, noTan);
    await expect(svc.pull('fake', creds, noTan)).rejects.toThrow('already running');
    release();
    await first;

    const failing: BankConnector = { ...fake(), fetchTransactions: async () => Promise.reject(new Error('boom')) };
    const broken = setup(failing);
    await expect(broken.svc.pull('fake', creds, noTan)).rejects.toThrow('boom');
    expect(await broken.sync.list()).toEqual([]);
    expect(await sync.list()).toHaveLength(1);
  });

  it('rejects unknown connectors and unsupported kinds', async () => {
    const { svc } = setup({ ...fake(), supports: ['file'] });
    await expect(svc.import('nope', { kind: 'file', file: new File([''], 'x') })).rejects.toThrow();
    await expect(svc.pull('fake', creds, noTan)).rejects.toThrow('does not support api');
  });
});

describe('CategoryRuleService', () => {
  it('saves rules that categorise new expenses, reorders them and backfills old ones', async () => {
    const expenses = new InMemoryExpenseRepository();
    const rules = new InMemoryRecordStore<CategoryRule>();
    const categories = new StaticCategoryRepository();
    const ids = seqIds();
    const old = await new ExpenseService(expenses, categories, ids).add({ date: '2026-11-01', description: 'Airport parking', amountCents: -900 });
    expect(old.categoryId).toBe('uncategorized');

    const svc = new CategoryRuleService({ rules, categories, expenses, ids, now: () => new Date('2026-12-29T00:00:00Z') });
    await expect(svc.add({ categoryId: 'nope', match: 'contains', pattern: 'x' })).rejects.toThrow(/Unknown category/);
    const a = await svc.add({ categoryId: 'shopping', match: 'contains', pattern: 'AIRPORT shop' });
    const b = await svc.add({ categoryId: 'transport', match: 'contains', pattern: 'airport' });
    expect((await svc.matches({ match: 'contains', pattern: 'airport', field: 'any' })).map((e) => e.id)).toEqual([old.id]);

    const expenseSvc = new ExpenseService(expenses, categories, ids, rules);
    expect((await expenseSvc.add({ date: '2026-12-01', description: 'Airport Shop', amountCents: -5 })).categoryId).toBe('shopping');
    await svc.move(b.id, 'up');
    expect((await svc.list()).map((r) => r.id)).toEqual([b.id, a.id]);

    expect(await svc.previewBackfill('uncategorized')).toEqual([
      { expenseId: old.id, from: 'uncategorized', to: 'transport', source: 'rule', ruleId: b.id },
    ]);
    expect(await svc.backfill('uncategorized')).toBe(1);
    expect(await svc.backfill('all')).toBe(1); // the Airport Shop expense now follows the first rule
    await svc.remove(a.id);
    expect(await svc.list()).toHaveLength(1);
  });
});
