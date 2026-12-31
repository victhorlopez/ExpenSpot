import { useCallback, useState } from 'react';
import type { Expense } from '../../domain/expense';

export type SortKey = 'date' | 'amount';
export interface Sort {
  key: SortKey;
  desc: boolean;
}

/** Newest first to begin with. Sorting again by the same column turns it around. */
export const useExpenseSort = (): [Sort, (key: SortKey) => void] => {
  const [sort, setSort] = useState<Sort>({ key: 'date', desc: true });
  const sortBy = useCallback((key: SortKey) => setSort((s) => ({ key, desc: s.key === key ? !s.desc : true })), []);
  return [sort, sortBy];
};

export const sortExpenses = (expenses: readonly Expense[], sort: Sort): Expense[] =>
  [...expenses].sort((a, b) => {
    const d = sort.key === 'date' ? a.date.localeCompare(b.date) : a.amount.cents - b.amount.cents;
    return sort.desc ? -d : d;
  });
