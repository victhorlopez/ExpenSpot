import type { CategoryRule } from '../../domain/categoryRules';
import type { CategoryAlert } from '../../domain/categoryAlerts';
import { CategoryAlertService } from './CategoryAlertService';
import { CategoryRuleService } from './CategoryRuleService';
import { CategoryService } from './CategoryService';
import type { Account } from '../../domain/account';
import { AccountService } from './AccountService';
import type { Category } from '../../domain/category';
import { describe, expect, it, vi } from 'vitest';
import { InMemoryExpenseRepository } from '../../adapters/memory/InMemoryExpenseRepository';
import { InMemoryImageStore } from '../../adapters/memory/InMemoryImageStore';
import { StaticCategoryRepository } from '../../adapters/memory/StaticCategoryRepository';
import { money } from '../../domain/money';
import { InMemoryRecordStore } from '../../../shared/adapters/memory/InMemoryRecordStore';
import { period } from '../../domain/period';
import { DEFAULT_PRODUCT_CATEGORIES } from '../../domain/productCategory';
import type { ParsedReceipt, ReceiptCorrection, ReceiptLineRecord } from '../../domain/receipt';
import { ExpensesSource } from '../sources/ExpensesSource';
import { ShoppingSource } from '../sources/ShoppingSource';
import { AnalyticsService } from './AnalyticsService';
import type { BankConnector, BankImportInput, BankTransactionRecord } from '../ports/out';
import type { BankSyncState } from '../../domain/bankSync';
import type { Expense } from '../../domain/expense';
import { BankImportService } from './BankImportService';
import { ExpenseService } from './ExpenseService';
import { ReceiptService } from './ReceiptService';
import { InMemoryPendingScanStore } from '../../adapters/memory/InMemoryPendingScanStore';
import { MAX_PENDING_SCANS } from '../../domain/pendingScan';

const seqIds = () => {
  let n = 0;
  return { next: () => `id-${++n}` };
};

const attachments = () => ({
  accounts: new InMemoryRecordStore<Account>(),
  lines: new InMemoryRecordStore<ReceiptLineRecord>(),
  bankTransactions: new InMemoryRecordStore<BankTransactionRecord>(),
});

describe('CategoryService', () => {
  const setup = () => {
    const custom = new InMemoryRecordStore<Category>();
    const categories = new StaticCategoryRepository(undefined, custom);
    const expenses = new InMemoryExpenseRepository();
    const rules = new InMemoryRecordStore<CategoryRule>();
    const alerts = new InMemoryRecordStore<CategoryAlert>();
    const svc = new CategoryService({ categories, expenses, rules, alerts });
    const expenseSvc = new ExpenseService(expenses, categories, seqIds(), rules, attachments());
    const alertSvc = new CategoryAlertService({ alerts, categories, expenses, ids: seqIds() });
    const ruleSvc = new CategoryRuleService({ rules, categories, expenses, ids: seqIds() });
    return { svc, custom, categories, expenses, rules, alerts, expenseSvc, alertSvc, ruleSvc };
  };
  /** A category with a transaction, a rule and a budget pointing at it. */
  const used = async () => {
    const s = setup();
    await s.svc.add({ name: 'Pets' });
    await s.expenseSvc.add({ date: '2026-12-01', description: 'Vet', amountCents: -100, categoryId: 'custom-pets' });
    await s.expenseSvc.add({ date: '2026-12-01', description: 'Rent', amountCents: -100, categoryId: 'housing' });
    await s.ruleSvc.add({ categoryId: 'custom-pets', match: 'contains', pattern: 'vet' });
    await s.alertSvc.save({ categoryId: 'custom-pets', period: 'month', limitCents: 100 });
    return s;
  };

  it('adds custom categories to the profile and classifies with their keywords', async () => {
    const { svc, custom, expenseSvc } = setup();
    const pets = await svc.add({ name: ' Pets ', keywords: 'Fressnapf, vet' });
    expect(pets).toEqual({ id: 'custom-pets', name: 'Pets', keywords: ['fressnapf', 'vet'] });
    expect(await custom.list()).toHaveLength(1);
    expect((await expenseSvc.categories()).map((c) => c.id)).toContain('custom-pets');
    await expect(svc.add({ name: 'pets' })).rejects.toThrow(/already exists/);
    const e = await expenseSvc.add({ date: '2026-12-01', description: 'FRESSNAPF Berlin', amountCents: -1999 });
    expect(e.categoryId).toBe('custom-pets');
  });

  it('renames in one place: the id, and so everything pointing at it, stays', async () => {
    const { svc, expenses, expenseSvc } = await used();
    const before = await expenses.list();
    await svc.update('custom-pets', { name: 'Animals', kind: 'spend' });
    expect(await expenses.list()).toEqual(before);
    expect((await expenseSvc.categories()).find((c) => c.id === 'custom-pets')?.name).toBe('Animals');
    await expect(svc.update('custom-pets', { name: 'groceries' })).rejects.toThrow(/already exists/);
  });

  it('renames built-in categories in place, but keeps their type', async () => {
    const { svc, expenseSvc } = setup();
    const order = (await expenseSvc.categories()).map((c) => c.id);
    await svc.update('groceries', { name: 'Food', keywords: 'lidl' });
    const after = await expenseSvc.categories();
    expect(after.map((c) => c.id)).toEqual(order);
    expect(after[0]).toMatchObject({ id: 'groceries', name: 'Food', keywords: ['lidl'] });
    await expect(svc.update('income', { name: 'Income', kind: 'spend' })).rejects.toThrow(/type/);
    await expect(svc.update('uncategorized', { name: 'x' })).rejects.toThrow();
  });

  it('keeps the space in a built-in keyword when the category is edited', async () => {
    const { svc } = setup();
    const edited = await svc.update('transport', { name: 'Travel', keywords: 'db , bahn, Taxi' });
    expect(edited.keywords).toEqual(['db ', 'bahn', 'taxi']);
  });

  it('refuses to turn a category with a budget into income', async () => {
    const { svc, alerts } = await used();
    await expect(svc.update('custom-pets', { name: 'Pets', kind: 'income' })).rejects.toThrow(/budget/);
    await alerts.removeMany((await alerts.list()).map((a) => a.id));
    expect((await svc.update('custom-pets', { name: 'Pets', kind: 'income' })).kind).toBe('income');
  });

  it('deletes a category without leaving anything pointing at it', async () => {
    const { svc, expenses, rules, alerts, custom } = await used();
    expect((await svc.usage()).get('custom-pets')).toEqual({ expenses: 1, rules: 1, budgets: 1 });
    await svc.remove('custom-pets');
    expect((await expenses.list()).map((e) => e.categoryId)).toEqual(['uncategorized', 'housing']);
    expect(await rules.list()).toEqual([]);
    expect(await alerts.list()).toEqual([]);
    expect(await custom.list()).toEqual([]);
  });

  it('moves transactions and rules to another category when asked', async () => {
    const { svc, expenses, rules } = await used();
    await expect(svc.remove('custom-pets', 'nope')).rejects.toThrow(/Unknown/);
    await svc.remove('custom-pets', 'shopping');
    expect((await expenses.list()).map((e) => e.categoryId)).toEqual(['shopping', 'housing']);
    expect((await rules.list()).map((r) => r.categoryId)).toEqual(['shopping']);
    await expect(svc.remove('groceries')).rejects.toThrow(/Built-in/);
  });

  it('allows budgets for all spending and spending categories only', async () => {
    const { alertSvc } = setup();
    await alertSvc.save({ categoryId: 'all', period: 'month', limitCents: 100 });
    await expect(alertSvc.save({ categoryId: 'transfer', period: 'month', limitCents: 100 })).rejects.toThrow(/Only spending/);
  });
});

describe('ExpenseService editing', () => {
  const edit = { date: '2026-12-05', description: ' Lidl Berlin ', merchant: 'Lidl', amountCents: -500, categoryId: 'groceries' };
  const line = (expenseId: string): ReceiptLineRecord => ({
    id: `l-${expenseId}`, expenseId, date: '2026-12-01', merchant: 'Old', lineNo: 1, description: 'Milch', amountCents: 119, currency: 'EUR', productCategoryId: 'dairy',
  });
  const expense = (id: string, over: Partial<Expense> = {}): Expense => ({
    id, date: '2026-12-01', description: 'x', amount: money(-119), categoryId: 'shopping', source: 'manual', ...over,
  });
  const setup = async (...items: Expense[]) => {
    const expenses = new InMemoryExpenseRepository(items);
    const attached = attachments();
    await attached.lines.saveMany(items.map((e) => line(e.id)));
    return { expenses, ...attached, svc: new ExpenseService(expenses, new StaticCategoryRepository(), seqIds(), undefined, attached) };
  };

  it('edits a transaction, and its ticket lines follow the date and store', async () => {
    const { svc, expenses, lines } = await setup(expense('t', { source: 'receipt' }));
    await svc.update('t', edit);
    expect(await expenses.list()).toEqual([
      { id: 't', source: 'receipt', date: '2026-12-05', description: 'Lidl Berlin', merchant: 'Lidl', amount: money(-500), categoryId: 'groceries' },
    ]);
    expect((await lines.list())[0]).toMatchObject({ date: '2026-12-05', merchant: 'Lidl' });
    await expect(svc.update('t', { ...edit, categoryId: 'nope' })).rejects.toThrow(/Unknown/);
    await expect(svc.update('t', { ...edit, amountCents: 0 })).rejects.toThrow(/zero/);
    await expect(svc.update('gone', edit)).rejects.toThrow(/not found/);
  });

  it("keeps a bank transaction's date and amount", async () => {
    const { svc, lines } = await setup(expense('b', { source: 'bank:fake', externalId: 'a' }));
    await expect(svc.update('b', edit)).rejects.toThrow(/bank/);
    const e = await svc.update('b', { ...edit, date: '2026-12-01', amountCents: -119 });
    expect(e).toMatchObject({ description: 'Lidl Berlin', externalId: 'a' });
    expect((await lines.list())[0]).toMatchObject({ date: '2026-12-01', merchant: 'Old' });
  });

  it('deletes a transaction with its own ticket lines only', async () => {
    const { svc, expenses, lines, bankTransactions } = await setup(expense('a'), expense('b'));
    await svc.remove('a');
    expect((await expenses.list()).map((e) => e.id)).toEqual(['b']);
    expect((await lines.list()).map((l) => l.expenseId)).toEqual(['b']);
    expect(await bankTransactions.list()).toEqual([]);
  });
});

describe('ExpenseService', () => {
  it('adds, auto-classifies and reclassifies', async () => {
    const svc = new ExpenseService(new InMemoryExpenseRepository(), new StaticCategoryRepository(), seqIds(), undefined, attachments());
    const e = await svc.add({ date: '2026-12-01', description: 'REWE Markt', amountCents: -2350 });
    expect(e.categoryId).toBe('groceries');
    const updated = await svc.classify(e.id, 'shopping');
    expect((await svc.list())[0].categoryId).toBe(updated.categoryId);
  });

  it('rejects invalid input', async () => {
    const svc = new ExpenseService(new InMemoryExpenseRepository(), new StaticCategoryRepository(), seqIds(), undefined, attachments());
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

  it('saves a ticket typed in by hand, without a photo', async () => {
    const { svc, lines } = setup(ticket);
    const e = await svc.confirm(undefined, { ...ticket, total: money(467) });
    expect(e).toMatchObject({ amount: { cents: -467 }, source: 'receipt', receiptImageId: undefined });
    expect(await lines.list()).toHaveLength(3);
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

describe('ReceiptService linking with bank bookings', () => {
  const card: Expense = {
    id: 'bank1', date: '2026-12-21', description: 'LIDL SAGT DANKE', amount: money(-467), categoryId: 'groceries',
    source: 'bank:comdirect', externalId: 'x1',
  };
  const ticket: ParsedReceipt = {
    merchant: 'Lidl', date: '2026-12-20', total: money(467), rawText: '',
    lines: [{ description: 'Milch', amount: money(119) }, { description: 'Brot', amount: money(348) }],
  };
  const setup = async () => {
    const expenses = new InMemoryExpenseRepository();
    await expenses.save(card);
    const lines = new InMemoryRecordStore<ReceiptLineRecord>();
    const svc = new ReceiptService({
      parser: { parse: async () => ticket },
      pending: new InMemoryPendingScanStore(),
      images: new InMemoryImageStore(),
      expenses,
      lines,
      corrections: new InMemoryRecordStore<ReceiptCorrection>(),
      categories: new StaticCategoryRepository(),
      productCategories: new StaticCategoryRepository(DEFAULT_PRODUCT_CATEGORIES),
      ids: seqIds(),
    });
    return { svc, expenses, lines };
  };

  it('finds the booking and attaches the lines to it instead of adding an expense', async () => {
    const { svc, expenses, lines } = await setup();
    expect(await svc.findBooking(ticket)).toMatchObject({ kind: 'match', item: { id: 'bank1' } });
    await svc.confirm(new Blob(['x']), ticket, { linkTo: 'bank1' });
    expect(await expenses.list()).toHaveLength(1);
    expect((await lines.list()).every((l) => l.expenseId === 'bank1')).toBe(true);
    expect((await expenses.list())[0].receiptImageId).toBeDefined();
    expect((await svc.findBooking(ticket)).kind).toBe('none'); // a booking takes one ticket
  });

  it('saves as a separate expense, then links and unlinks by hand', async () => {
    const { svc, expenses, lines } = await setup();
    const own = await svc.confirm(new Blob(['x']), ticket);
    expect(await expenses.list()).toHaveLength(2);
    expect((await svc.linkCandidates(own.id, '2026-12')).map((c) => [c.booking.id, c.sameAmount])).toEqual([['bank1', true]]);

    await svc.link(own.id, 'bank1');
    expect((await expenses.list()).map((e) => e.id)).toEqual(['bank1']);
    expect((await lines.list()).every((l) => l.expenseId === 'bank1')).toBe(true);

    const split = await svc.unlink('bank1');
    expect(split).toMatchObject({ source: 'receipt', amount: { cents: -467 }, date: '2026-12-20', merchant: 'Lidl' });
    expect(await expenses.list()).toHaveLength(2);
    expect((await lines.list()).every((l) => l.expenseId === split.id)).toBe(true);
    expect((await expenses.list()).find((e) => e.id === 'bank1')!.receiptImageId).toBeUndefined();
    await expect(svc.unlink(split.id)).rejects.toThrow(/not linked/);
  });

  it('moves a ticket to its real date so it can be linked, and deletes a duplicate', async () => {
    const { svc, expenses, lines } = await setup();
    const undated = { ...ticket, date: '2027-02-10' }; // saved with the wrong day
    const first = await svc.confirm(new Blob(['x']), undated);
    const twice = await svc.confirm(new Blob(['x']), undated);
    expect(await svc.linkCandidates(first.id, '2027-02')).toEqual([]);

    await svc.deleteTicket(twice.id);
    expect((await expenses.list()).map((e) => e.id).sort()).toEqual(['bank1', first.id].sort());
    expect((await lines.list()).every((l) => l.expenseId === first.id)).toBe(true);

    await svc.setTicketDate(first.id, '2026-12-20');
    expect((await lines.list()).every((l) => l.date === '2026-12-20')).toBe(true);
    expect((await svc.linkCandidates(first.id, '2026-12')).map((c) => c.booking.id)).toEqual(['bank1']);
    await expect(svc.setTicketDate(first.id, 'nope')).rejects.toThrow();
  });

  it('lists a month of card payments for Link…, same amount first, then the closest amounts', async () => {
    const { svc, expenses } = await setup();
    const bank = (id: string, date: string, cents: number, description: string): Expense =>
      ({ id, date, description, amount: money(cents), categoryId: 'groceries', source: 'bank:comdirect', externalId: id });
    await expenses.saveMany([
      bank('far', '2026-12-20', -1500, 'REWE'),
      bank('close', '2026-12-28', -470, 'DM Drogerie'),
      bank('close-lidl', '2026-12-29', -464, 'LIDL SAGT DANKE'),
      bank('salary', '2026-12-01', 300000, 'Gehalt'),
      bank('nov', '2026-11-30', -467, 'LIDL'),
    ]);
    const own = await svc.confirm(new Blob(['x']), ticket);
    // -464 and -470 are both 3 cents off; the one naming the store wins the tie.
    expect((await svc.linkCandidates(own.id, '2026-12')).map((c) => c.booking.id)).toEqual(['bank1', 'close-lidl', 'close', 'far']);
    expect((await svc.linkCandidates(own.id, '2026-12'))[2]).toMatchObject({ sameAmount: false, differenceCents: -3 });
    expect((await svc.linkCandidates(own.id, '2026-11')).map((c) => [c.booking.id, c.sameAmount])).toEqual([['nov', true]]);
  });

  it('deleting a linked ticket keeps the bank booking', async () => {
    const { svc, expenses, lines } = await setup();
    await svc.confirm(new Blob(['x']), ticket, { linkTo: 'bank1' });
    await svc.deleteTicket('bank1');
    expect(await lines.list()).toEqual([]);
    const left = await expenses.list();
    expect(left).toHaveLength(1);
    expect(left[0]).toMatchObject({ ...card, merchant: 'Lidl' });
    expect(left[0].receiptImageId).toBeUndefined();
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

  it('subtracts refunds from spending and leaves transfers out', async () => {
    const e = (id: string, cents: number, categoryId: string): Expense =>
      ({ id, date: '2026-11-03', description: id, amount: money(cents), categoryId, source: 'manual' });
    const expenses = new InMemoryExpenseRepository([
      e('salary', 300000, 'income'),
      e('unknown money in', 1000, 'uncategorized'),
      e('jacket', -10000, 'shopping'),
      e('jacket back', 4000, 'shopping'),
      e('to savings', -50000, 'transfer'),
      e('from savings', 20000, 'transfer'),
      e('to the broker', -30000, 'savings'),
      e('interest', 500, 'custom-interest'),
    ]);
    const custom = new InMemoryRecordStore<Category>([{ id: 'custom-interest', name: 'Interest', keywords: [], kind: 'income' }]);
    const svc = new AnalyticsService([new ExpensesSource(expenses, new StaticCategoryRepository(undefined, custom))]);
    const model = await svc.dashboard('expenses', period('2026-11'));
    expect(model.kpis).toMatchObject({ spent: 6000, income: 301500, net: 295500 });
    expect(model.byCategory).toEqual([{ categoryId: 'shopping', cents: 6000, count: 2 }]);
    expect(model.categories.map((c) => c.id)).not.toContain('transfer');
    expect(model.categories.map((c) => c.id)).not.toContain('savings');
  });

  it('keeps Pfand out of shopping spend and reports what is still outstanding', async () => {
    const line = (id: string, date: string, description: string, amountCents: number, productCategoryId: string) =>
      ({ id, expenseId: 'x', date, merchant: 'Lidl', lineNo: 1, description, amountCents, currency: 'EUR', productCategoryId });
    const lines = new InMemoryRecordStore<ReceiptLineRecord>([
      line('o', '2026-10-02', 'Pfand', 25, 'deposit'),
      line('c', '2026-11-05', 'Cola', 119, 'drinks'),
      line('p', '2026-11-05', 'Pfand', 25, 'deposit'),
      line('p2', '2026-11-05', 'Pfand', 25, 'deposit'),
      line('r', '2026-11-20', 'Leergut', -25, 'deposit'),
      line('later', '2026-12-01', 'Pfand', 25, 'deposit'),
    ]);
    const svc = new AnalyticsService([new ShoppingSource(lines, new StaticCategoryRepository(DEFAULT_PRODUCT_CATEGORIES))]);
    const nov = await svc.dashboard('shopping', period('2026-11'));
    expect(nov.kpis.spent).toBe(119);
    expect(nov.byCategory.map((c) => c.categoryId)).toEqual(['drinks']);
    expect(nov.categories.some((c) => c.id === 'deposit')).toBe(false);
    expect(nov.heldApart).toEqual({ label: 'Pfand outstanding', outstandingCents: 50, paidCents: 50, refundedCents: 25 });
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
  const ACCOUNT: Account = { id: 'acc', name: 'Fake', bankId: 'fake', type: 'giro' };
  const setup = (connector = fake(), expenses = new InMemoryExpenseRepository()) => {
    const sync = new InMemoryRecordStore<BankSyncState>();
    const raw = new InMemoryRecordStore<BankTransactionRecord>();
    const accounts = new InMemoryRecordStore<Account>([ACCOUNT, { id: 'tg', name: 'Savings', bankId: 'fake', type: 'savings' }]);
    const svc = new BankImportService([connector], {
      accounts,
      expenses,
      sync,
      raw,
      categories: new StaticCategoryRepository(),
      ids: seqIds(),
      now: () => new Date('2026-12-29T10:00:00Z'),
    });
    return { svc, sync, raw, expenses, accounts };
  };
  const creds = { username: 'u', password: 'p', clientId: 'c', clientSecret: 's' };
  const noTan = async () => undefined;

  it('imports, classifies by keyword and skips duplicates on re-import', async () => {
    const { svc, expenses, raw } = setup();
    const input = { kind: 'file' as const, file: new File([''], 'x.csv') };
    expect(await svc.import('acc', input)).toEqual({ imported: 2, skippedDuplicates: 0, matchedTickets: 0 });
    expect(await svc.import('acc', input)).toEqual({ imported: 0, skippedDuplicates: 2, matchedTickets: 0 });
    expect((await expenses.list()).map((e) => e.categoryId)).toEqual(['subscriptions', 'income']);
    expect((await raw.list()).map((r) => r.id)).toEqual(['fake:acc:a', 'fake:acc:b']);
  });

  it('does not bring back a bank transaction the user deleted', async () => {
    const { svc, expenses, raw } = setup();
    const input = { kind: 'file' as const, file: new File([''], 'x.csv') };
    await svc.import('acc', input);
    const expenseSvc = new ExpenseService(expenses, new StaticCategoryRepository(), seqIds(), undefined, { ...attachments(), bankTransactions: raw });
    await expenseSvc.remove((await expenses.list()).find((e) => e.externalId === 'a')!.id);
    expect(await svc.import('acc', input)).toEqual({ imported: 0, skippedDuplicates: 2, matchedTickets: 0 });
    expect((await expenses.list()).map((e) => e.externalId)).toEqual(['b']);
  });

  it('merges a new booking into the waiting ticket it pays for', async () => {
    const expenses = new InMemoryExpenseRepository();
    await expenses.save({
      id: 'ticket', date: '2026-11-30', description: 'Receipt Netflix', merchant: 'Netflix', amount: money(-1299),
      categoryId: 'fun', source: 'receipt', receiptImageId: 'img',
    });
    const { svc } = setup(fake(), expenses);
    const input = { kind: 'file' as const, file: new File([''], 'x.csv') };
    expect(await svc.import('acc', input)).toEqual({ imported: 2, skippedDuplicates: 0, matchedTickets: 1 });
    const all = await expenses.list();
    expect(all).toHaveLength(2);
    expect(all.find((e) => e.id === 'ticket')).toMatchObject({
      date: '2026-12-01', description: 'Abo 123', merchant: 'Netflix', categoryId: 'fun',
      source: 'bank:fake', accountId: 'acc', externalId: 'a', receiptImageId: 'img',
    });
    expect(await svc.import('acc', input)).toMatchObject({ imported: 0, matchedTickets: 0 });
    expect(await expenses.list()).toHaveLength(2);
  });

  it('leaves a ticket alone when the booking only shares the amount', async () => {
    const expenses = new InMemoryExpenseRepository();
    await expenses.save({
      id: 'ticket', date: '2026-10-01', description: 'Receipt Netflix', merchant: 'Netflix', amount: money(-1299),
      categoryId: 'fun', source: 'receipt',
    });
    const { svc } = setup(fake(), expenses);
    expect((await svc.import('acc', { kind: 'file', file: new File([''], 'x.csv') })).matchedTickets).toBe(0);
    expect(await expenses.list()).toHaveLength(3);
  });

  it('prefers the category of an earlier transaction with the same reason over keywords', async () => {
    const expenses = new InMemoryExpenseRepository();
    await expenses.save({
      id: 'old', date: '2026-11-01', description: 'Abo 99', merchant: 'Netflix', amount: money(-1299),
      categoryId: 'shopping', source: 'manual',
    });
    const { svc } = setup(fake(), expenses);
    await svc.pull('acc', creds, noTan);
    const byExt = Object.fromEntries((await expenses.list()).map((e) => [e.externalId, e.categoryId]));
    expect(byExt).toMatchObject({ a: 'shopping', b: 'income' });
  });

  it('pulls the last year first, then only since the last booking, and records the pull', async () => {
    const seen: BankImportInput[] = [];
    const { svc, sync } = setup(fake(seen));
    expect((await svc.status('acc')).stale).toBe(true);
    await svc.pull('acc', creds, noTan);
    await svc.pull('acc', creds, noTan);
    expect(seen.map((i) => (i.kind === 'api' ? i.earliest : ''))).toEqual(['2025-12-29', '2026-11-29']);
    expect(await sync.list()).toEqual([
      { id: 'acc', lastPulledAt: '2026-12-29T10:00:00.000Z', lastBookingDate: '2026-12-02' },
    ]);
    expect(await svc.status('acc')).toMatchObject({ ageDays: 0, stale: false });
  });

  it('re-reads older history on request without duplicating known bookings', async () => {
    const seen: BankImportInput[] = [];
    const { svc, sync } = setup(fake(seen));
    await svc.pull('acc', creds, noTan);
    const again = await svc.pull('acc', creds, noTan, undefined, 730);
    expect(seen[1]).toMatchObject({ earliest: '2024-12-29' });
    expect(again.imported).toBe(0);
    expect((await sync.list())[0].lastBookingDate).toBe('2026-12-02');
  });

  it('runs only one pull at a time and records nothing when a pull fails', async () => {
    let release: (() => void) | undefined;
    const slow: BankConnector = { ...fake(), fetchTransactions: () => new Promise((r) => (release = () => r(txs))) };
    const { svc, sync } = setup(slow);
    const first = svc.pull('acc', creds, noTan);
    await expect(svc.pull('acc', creds, noTan)).rejects.toThrow('already running');
    await vi.waitFor(() => expect(release).toBeDefined());
    release!();
    await first;

    const failing: BankConnector = { ...fake(), fetchTransactions: async () => Promise.reject(new Error('boom')) };
    const broken = setup(failing);
    await expect(broken.svc.pull('acc', creds, noTan)).rejects.toThrow('boom');
    expect(await broken.sync.list()).toEqual([]);
    expect(await sync.list()).toHaveLength(1);
  });

  it('keeps accounts apart: same reference, last pull and deleted transactions', async () => {
    const seen: BankImportInput[] = [];
    const { svc, expenses, raw, accounts } = setup(fake(seen));
    await svc.pull('acc', creds, noTan);
    const expenseSvc = new ExpenseService(expenses, new StaticCategoryRepository(), seqIds(), undefined, { ...attachments(), accounts, bankTransactions: raw });
    await expenseSvc.remove((await expenses.list()).find((e) => e.externalId === 'a')!.id);
    expect(await raw.list()).toHaveLength(2);

    expect((await svc.status('tg')).ageDays).toBeNull();
    expect((await svc.pull('tg', creds, noTan)).imported).toBe(2);
    expect(seen.map((i) => i.kind === 'api' && [i.accountType, i.earliest])).toEqual([['giro', '2025-12-29'], ['savings', '2025-12-29']]);
    expect((await expenses.list()).map((e) => `${e.accountId}:${e.externalId}`).sort()).toEqual(['acc:b', 'tg:a', 'tg:b']);
    expect((await svc.pull('acc', creds, noTan)).imported).toBe(0);
    expect((await svc.pull('tg', creds, noTan)).imported).toBe(0);
  });

  it('rejects unknown connectors and unsupported kinds', async () => {
    const { svc } = setup({ ...fake(), supports: ['file'] });
    await expect(svc.import('nope', { kind: 'file', file: new File([''], 'x') })).rejects.toThrow();
    await expect(svc.pull('acc', creds, noTan)).rejects.toThrow('does not support api');
  });
});

describe('AccountService', () => {
  const setup = () => {
    const expenses = new InMemoryExpenseRepository();
    const sync = new InMemoryRecordStore<BankSyncState>();
    const { accounts, bankTransactions: raw, lines } = attachments();
    const ids = seqIds();
    const svc = new AccountService({ accounts, expenses, sync, raw, ids });
    const expenseSvc = new ExpenseService(expenses, new StaticCategoryRepository(), ids, undefined, { accounts, bankTransactions: raw, lines });
    const connector: BankConnector = {
      id: 'comdirect', displayName: 'comdirect', supports: ['api'],
      fetchTransactions: async () => ['old', 'gone', 'new'].map((externalId) => ({ externalId, date: '2026-12-02', description: externalId, amountCents: -100, currency: 'EUR' })),
    };
    const banks = new BankImportService([connector], { accounts, expenses, sync, raw, categories: new StaticCategoryRepository(), ids });
    return { svc, accounts, expenses, sync, raw, expenseSvc, banks };
  };
  /** What a pull from before accounts existed left behind; the user deleted "gone". */
  const withOldData = async () => {
    const s = setup();
    await s.expenses.save({ id: 'e1', date: '2026-12-01', description: 'Old', amount: money(-100), categoryId: 'housing', source: 'bank:comdirect', externalId: 'old' });
    await s.expenseSvc.add({ date: '2026-12-01', description: 'Cash', amountCents: -100 });
    const rec = { connectorId: 'comdirect', date: '2026-12-01', amountCents: -100, currency: 'EUR', pulledAt: 'x' };
    await s.raw.saveMany([
      { ...rec, id: 'comdirect:old', externalId: 'old' },
      { ...rec, id: 'comdirect:gone', externalId: 'gone', dismissedAt: 'x' },
    ]);
    await s.sync.save({ id: 'comdirect', lastPulledAt: '2026-12-20T00:00:00Z', lastBookingDate: '2026-12-01' });
    return s;
  };
  const GIRO = { name: 'comdirect', bankId: 'comdirect', type: 'giro' } as const;
  const creds = { username: 'u', password: 'p', clientId: '', clientSecret: '' };

  it('links data pulled before accounts existed to the Girokonto, and only new bookings are imported after', async () => {
    const { svc, expenses, sync, raw, banks } = await withOldData();
    const savings = await svc.add({ name: 'Savings', bankId: 'comdirect', type: 'savings' });
    expect((await svc.usage()).get(savings.id)).toMatchObject({ expenses: 0, pulled: false });

    const giro = await svc.add(GIRO);
    expect((await expenses.list()).map((e) => [e.description, e.accountId])).toEqual([['Old', giro.id], ['Cash', undefined]]);
    expect((await raw.list()).every((t) => t.accountId === giro.id)).toBe(true);
    expect(await sync.list()).toEqual([{ id: giro.id, lastPulledAt: '2026-12-20T00:00:00Z', lastBookingDate: '2026-12-01' }]);
    expect(await banks.pull(giro.id, creds, async () => undefined)).toMatchObject({ imported: 1, skippedDuplicates: 2 });
  });

  it('finishes linking on the next pull if it was interrupted', async () => {
    const { accounts, banks, expenses } = await withOldData();
    await accounts.save({ id: 'g', ...GIRO });
    expect(await banks.pull('g', creds, async () => undefined)).toMatchObject({ imported: 1 });
    expect((await expenses.list()).filter((e) => e.accountId === 'g')).toHaveLength(2);
  });

  it('refuses empty or taken names and a second account of one type', async () => {
    const { svc } = setup();
    await svc.add(GIRO);
    await expect(svc.add({ name: ' ' })).rejects.toThrow('required');
    await expect(svc.add({ name: 'COMDIRECT' })).rejects.toThrow('already exists');
    await expect(svc.add({ ...GIRO, name: 'Other' })).rejects.toThrow('already have a comdirect Girokonto');
  });

  it('fixes the bank and type once there are transactions, but not the name', async () => {
    const { svc, expenseSvc } = setup();
    const cash = await svc.add({ name: 'Cash' });
    expect(await svc.update(cash.id, GIRO)).toMatchObject({ bankId: 'comdirect', type: 'giro' });
    await expenseSvc.add({ date: '2026-12-01', description: 'x', amountCents: -1, accountId: cash.id });
    await expect(svc.update(cash.id, { ...GIRO, type: 'savings' })).rejects.toThrow('cannot be changed');
    expect((await svc.update(cash.id, { ...GIRO, name: 'Main' })).name).toBe('Main');
  });

  it('moves manual transactions on delete and keeps accounts with bank transactions', async () => {
    const { svc, expenses, expenseSvc } = await withOldData();
    const giro = await svc.add(GIRO);
    const cash = await svc.add({ name: 'Cash' });
    const e = await expenseSvc.add({ date: '2026-12-01', description: 'x', amountCents: -1, accountId: cash.id });
    await expect(svc.remove(giro.id)).rejects.toThrow('cannot be deleted');
    await svc.remove(cash.id, giro.id);
    expect((await expenses.list()).find((x) => x.id === e.id)?.accountId).toBe(giro.id);
    // Even with its bank transactions deleted, their records must stay.
    await expenseSvc.remove('e1');
    await expect(svc.remove(giro.id)).rejects.toThrow('cannot be deleted');
  });

  it('only lets transactions added by hand change account', async () => {
    const { svc, expenseSvc } = await withOldData();
    const giro = await svc.add(GIRO);
    const cash = await svc.add({ name: 'Cash' });
    const edit = { date: '2026-12-01', description: 'x', amountCents: -100, categoryId: 'housing' };
    await expect(expenseSvc.update('e1', { ...edit, accountId: cash.id })).rejects.toThrow('added by hand');
    expect((await expenseSvc.update('e1', edit)).accountId).toBe(giro.id);
    const manual = (await expenseSvc.list()).find((e) => e.source === 'manual')!;
    expect((await expenseSvc.update(manual.id, { ...edit, accountId: cash.id })).accountId).toBe(cash.id);
    expect((await expenseSvc.update(manual.id, { ...edit, accountId: '' })).accountId).toBeUndefined();
    await expect(expenseSvc.update(manual.id, { ...edit, accountId: 'nope' })).rejects.toThrow('Unknown account');
  });
});

describe('CategoryRuleService', () => {
  it('saves rules that categorise new expenses, reorders them and backfills old ones', async () => {
    const expenses = new InMemoryExpenseRepository();
    const rules = new InMemoryRecordStore<CategoryRule>();
    const categories = new StaticCategoryRepository();
    const ids = seqIds();
    const old = await new ExpenseService(expenses, categories, ids, undefined, attachments()).add({ date: '2026-11-01', description: 'Airport parking', amountCents: -900 });
    expect(old.categoryId).toBe('uncategorized');

    const svc = new CategoryRuleService({ rules, categories, expenses, ids, now: () => new Date('2026-12-29T00:00:00Z') });
    await expect(svc.add({ categoryId: 'nope', match: 'contains', pattern: 'x' })).rejects.toThrow(/Unknown category/);
    const a = await svc.add({ categoryId: 'shopping', match: 'contains', pattern: 'AIRPORT shop' });
    const b = await svc.add({ categoryId: 'transport', match: 'contains', pattern: 'airport' });
    expect((await svc.matches({ match: 'contains', pattern: 'airport', field: 'any' })).map((e) => e.id)).toEqual([old.id]);

    const expenseSvc = new ExpenseService(expenses, categories, ids, rules, attachments());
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
