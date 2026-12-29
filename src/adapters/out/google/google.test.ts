import { describe, expect, it } from 'vitest';
import type { Expense } from '../../../domain/expense';
import { fromRows, toRows, type Cell } from './rows';
import { SheetsRecordStore } from './SheetsRecordStore';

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

describe('SheetsRecordStore', () => {
  it('loads from rows and rewrites the whole tab on save', async () => {
    const writes: Cell[][][] = [];
    const store = new SheetsRecordStore<Expense>(
      { writeTab: async (_t, rows) => void writes.push(rows) },
      'Expenses',
      toRows([expense('a')]),
    );
    expect(await store.list()).toHaveLength(1);
    await store.save(expense('b'));
    await store.saveMany([expense('a', { description: 'edited' })]);
    expect(writes).toHaveLength(2);
    expect(fromRows<Expense>(writes[1]).records.map((e) => e.description)).toEqual(['edited', '123']);
  });
});
