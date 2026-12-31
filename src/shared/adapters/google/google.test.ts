import { describe, expect, it } from 'vitest';
import { fromRows, toRows, type Cell } from './rows';
import { date, group, id, number, optional, text, type Schema } from '../../domain/schema';
import { columnLetter } from './SheetsClient';
import { SheetsRecordStore, type TabWriter } from './SheetsRecordStore';

/** A record with a nested field, like the apps' own. */
interface Expense {
  id: string;
  date: string;
  description: string;
  merchant?: string;
  amount: { cents: number; currency: string };
  categoryId: string;
  source: string;
}

const EXPENSE: Schema<Expense> = {
  id: id(),
  date: date(),
  description: text(),
  merchant: optional(text()),
  amount: group({ cents: number(), currency: text() }),
  categoryId: text(),
  source: text(),
};

const expense = (id: string, extra: Partial<Expense> = {}): Expense => ({
  id,
  date: '2026-03-01',
  description: '123',
  amount: { cents: -1250, currency: 'EUR' },
  categoryId: 'food',
  source: 'manual',
  ...extra,
});

describe('rows', () => {
  it('flattens nested fields into dotted columns and back', () => {
    const records = [expense('a'), expense('b', { merchant: 'Rewe' })];
    const rows = toRows(records);
    expect(rows[0]).toEqual(['id', 'date', 'description', 'amount.cents', 'amount.currency', 'categoryId', 'source', 'merchant']);
    expect(rows[1][7]).toBe('');
    expect(fromRows<Expense>(rows).records).toEqual(records);
  });

  it('keeps the existing column order and appends new keys', () => {
    const rows = toRows([{ id: 'x', b: 1, a: 2 }], ['a', 'id']);
    expect(rows).toEqual([['a', 'id', 'b'], [2, 'x', 1]]);
  });

  it('skips blank rows and handles an empty tab', () => {
    expect(fromRows([]).records).toEqual([]);
    expect(fromRows([['id'], [''], ['z']]).records).toEqual([{ id: 'z' }]);
  });
});

describe('columnLetter', () => {
  it('names columns like Sheets does', () => {
    expect([1, 12, 26, 27, 52, 53].map(columnLetter)).toEqual(['A', 'L', 'Z', 'AA', 'AZ', 'BA']);
  });
});

/** Records every call and keeps a copy of the tab, like the real sheet would. */
const fakeSheet = (initial: Cell[][]) => {
  let tab = initial.map((r) => [...r]);
  const calls: string[] = [];
  const writer: TabWriter = {
    writeTab: async (_t, rows) => {
      calls.push('rewrite');
      tab = rows.map((r) => [...r]);
    },
    appendRows: async (_t, rows) => {
      calls.push(`append ${rows.length}`);
      const first = tab.length + 1;
      tab.push(...rows.map((r) => [...r]));
      return first;
    },
    updateRows: async (_t, updates) => {
      calls.push(`update ${updates.map((u) => u.row).join(',')}`);
      for (const u of updates) tab[u.row - 1] = [...u.values];
    },
  };
  return { writer, calls, tab: () => tab };
};

describe('SheetsRecordStore', () => {
  it('appends new records, rewrites only changed rows and skips unchanged ones', async () => {
    const sheet = fakeSheet(toRows([expense('a'), expense('b')]));
    const store = new SheetsRecordStore<Expense>(sheet.writer, 'Expenses', sheet.tab(), EXPENSE);
    expect(await store.list()).toHaveLength(2);

    await store.saveMany([expense('c'), expense('d')]);
    await store.save(expense('b', { description: 'edited' }));
    await store.saveMany([expense('a'), expense('c', { description: 'c2' })]); // a unchanged
    await store.save(expense('d'));
    expect(sheet.calls).toEqual(['append 2', 'update 3', 'update 4']);
    expect(fromRows<Expense>(sheet.tab()).records.map((e) => `${e.id}:${e.description}`)).toEqual([
      'a:123', 'b:edited', 'c:c2', 'd:123',
    ]);
  });

  it('rewrites the tab for a new column or a removal, then goes back to row writes', async () => {
    const sheet = fakeSheet(toRows([expense('a'), expense('b')]));
    const store = new SheetsRecordStore<Expense>(sheet.writer, 'Expenses', sheet.tab(), EXPENSE);
    await store.save(expense('a', { merchant: 'Rewe' }));
    await store.removeMany(['b']);
    await store.save(expense('a', { merchant: 'Lidl' }));
    expect(sheet.calls).toEqual(['rewrite', 'rewrite', 'update 2']);
    expect(fromRows<Expense>(sheet.tab()).records).toEqual([expense('a', { merchant: 'Lidl' })]);
  });

  it('rewrites everything after a failed write', async () => {
    const sheet = fakeSheet(toRows([expense('a')]));
    let fail = true;
    const store = new SheetsRecordStore<Expense>(
      { ...sheet.writer, appendRows: async (t, r) => (fail ? Promise.reject(new Error('offline')) : sheet.writer.appendRows(t, r)) },
      'Expenses',
      sheet.tab(),
      EXPENSE,
    );
    await expect(store.save(expense('b'))).rejects.toThrow('offline');
    fail = false;
    await store.save(expense('c'));
    expect(sheet.calls).toEqual(['rewrite']);
    expect(fromRows<Expense>(sheet.tab()).records.map((e) => e.id)).toEqual(['a', 'b', 'c']);
  });

  it('copes with rows the API returns shorter than the header', async () => {
    const rows = toRows([expense('a', { merchant: 'Rewe' }), expense('b')]);
    rows[2] = rows[2].slice(0, 7); // trailing empty merchant cell left out
    const sheet = fakeSheet(rows);
    const store = new SheetsRecordStore<Expense>(sheet.writer, 'Expenses', sheet.tab(), EXPENSE);
    await store.save(expense('b'));
    expect(sheet.calls).toEqual([]);
  });

  describe('with rows it cannot use', () => {
    // Rows 2 to 7: good, a comma in the amount, no id, the id of row 2 again, blank, good.
    const rows = (): Cell[][] => {
      const [header, a, b, c, a2, d] = toRows([expense('a'), expense('b'), expense('c'), expense('a', { description: 'later' }), expense('d')]);
      b[3] = '-12,50';
      c[0] = '';
      return [header, a, b, c, a2, [], [...d, 'a note next to it']];
    };
    const open = () => {
      const sheet = fakeSheet(rows());
      return { sheet, store: new SheetsRecordStore<Expense>(sheet.writer, 'Expenses', sheet.tab(), EXPENSE) };
    };
    const ids = async (store: SheetsRecordStore<Expense>) => (await store.list()).map((e) => `${e.id}:${e.description}`);

    it('leaves them out and says where they are; of a repeated id the last one counts', async () => {
      const { store } = open();
      expect(await ids(store)).toEqual(['a:later', 'd:123']);
      expect(store.problems()).toEqual([
        { tab: 'Expenses', row: 2, column: 'id', problem: 'repeatedId' },
        { tab: 'Expenses', row: 3, column: 'amount.cents', problem: 'number' },
        { tab: 'Expenses', row: 4, column: 'id', problem: 'missing' },
      ]);
    });

    it('edits and adds next to them, each in its own row', async () => {
      const { sheet, store } = open();
      await store.save(expense('a', { description: 'edited' }));
      await store.save(expense('e'));
      expect(sheet.calls).toEqual(['update 5', 'append 1']);
      expect(sheet.tab().slice(1, 4)).toEqual(rows().slice(1, 4));
      expect(sheet.tab()[4][2]).toBe('edited');
    });

    it('writes them back as they were, in their order, when the tab is rewritten', async () => {
      const { sheet, store } = open();
      await store.remove('d');
      await store.save(expense('a', { description: 'later', merchant: 'Rewe' })); // a new column
      expect(sheet.calls).toEqual(['rewrite', 'rewrite']);
      const old = rows();
      expect(sheet.tab().map((r) => r.slice(0, 7))).toEqual([old[0], old[1], old[2], old[3], old[4]]);
      expect(store.problems().map((p) => p.row)).toEqual([2, 3, 4]);
      await store.remove('a');
      expect(sheet.tab()).toHaveLength(4);
      expect(store.problems()).toHaveLength(3);
    });

    it('gives a record saved again the row it could not use', async () => {
      const { sheet, store } = open();
      await store.save(expense('b'));
      expect(sheet.calls).toEqual(['update 3']);
      expect(store.problems().map((p) => p.row)).toEqual([2, 4]);
      const again = new SheetsRecordStore<Expense>(sheet.writer, 'Expenses', sheet.tab(), EXPENSE);
      expect((await again.list()).map((e) => e.id).sort()).toEqual(['a', 'b', 'd']);
    });

    it('keeps everything when a column was renamed', async () => {
      const sheet = fakeSheet(toRows([expense('a'), expense('b')]));
      sheet.tab()[0][1] = 'Datum';
      const store = new SheetsRecordStore<Expense>(sheet.writer, 'Expenses', sheet.tab(), EXPENSE);
      expect(store.problems()).toHaveLength(2);
      await store.save(expense('c'));
      expect(sheet.tab().slice(1, 3).map((r) => r.slice(0, 7))).toEqual(toRows([expense('a'), expense('b')]).slice(1));
    });
  });
});
