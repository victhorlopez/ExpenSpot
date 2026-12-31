import { ExpenseError } from './expenseError';

/**
 * What money in a category counts as. Transactions only store the category's id,
 * so changing its kind or name applies to all of them at once.
 * - spend: spending; money coming in is a refund and lowers it.
 * - income: money earned.
 * - transfer: moved between your own accounts; neither spending nor income.
 */
export type CategoryKind = 'spend' | 'income' | 'transfer';

export interface Category {
  readonly id: string;
  readonly name: string;
  /** Lowercase keywords matched against descriptions / merchants for auto-classification. */
  readonly keywords: readonly string[];
  /** Spending when left out. */
  readonly kind?: CategoryKind;
}

export const UNCATEGORIZED_ID = 'uncategorized';

export const kindOf = (c: Category): CategoryKind => c.kind ?? 'spend';

export const DEFAULT_CATEGORIES: readonly Category[] = [
  { id: 'groceries', name: 'Groceries', keywords: ['lidl', 'aldi', 'rewe', 'edeka', 'netto', 'penny', 'kaufland'] },
  { id: 'transport', name: 'Transport', keywords: ['db ', 'bahn', 'bvg', 'mvg', 'shell', 'aral', 'uber'] },
  { id: 'housing', name: 'Housing', keywords: ['miete', 'rent', 'strom', 'vattenfall'] },
  { id: 'eating-out', name: 'Eating out', keywords: ['restaurant', 'lieferando', 'cafe'] },
  { id: 'shopping', name: 'Shopping', keywords: ['amazon', 'zalando', 'ikea'] },
  { id: 'subscriptions', name: 'Subscriptions', keywords: ['netflix', 'spotify', 'apple.com'] },
  { id: 'income', name: 'Income', keywords: ['gehalt', 'salary', 'lohn'], kind: 'income' },
  { id: UNCATEGORIZED_ID, name: 'Uncategorized', keywords: [] },
  // Last, so the categories above keep their colours. No keywords: banks use words like "Übertrag" for ordinary payments too.
  { id: 'transfer', name: 'Transfers', keywords: [], kind: 'transfer' },
  // A transfer, not spending: the money is still yours after moving it to savings or an investment.
  { id: 'savings', name: 'Savings & investments', keywords: [], kind: 'transfer' },
];

export const isBuiltIn = (id: string): boolean => DEFAULT_CATEGORIES.some((c) => c.id === id);

const parseKeywords = (raw: string) => raw.split(',').map((k) => k.trim().toLowerCase()).filter(Boolean);

/** The trimmed name; throws when it is empty or taken by another category. */
const checkName = (name: string, others: readonly Category[]): string => {
  const trimmed = name.trim();
  if (!trimmed) throw new ExpenseError('categoryNameRequired');
  if (others.some((c) => c.name.toLowerCase() === trimmed.toLowerCase()))
    throw new ExpenseError('categoryNameTaken', { name: trimmed });
  return trimmed;
};

/** What the user typed; keywords are comma-separated. */
export interface CategoryInput {
  name: string;
  keywords?: string;
  kind?: CategoryKind;
}

/** The same category (same id) with a new name, keywords or kind. */
export const editCategory = (current: Category, input: CategoryInput, existing: readonly Category[]): Category => {
  if (current.id === UNCATEGORIZED_ID) throw new ExpenseError('categoryFixed');
  const kind = input.kind ?? kindOf(current);
  // Typed keywords are trimmed, but a built-in one may need its space: "db " must not become "db".
  const keep = (k: string) => current.keywords.find((old) => old.trim() === k) ?? k;
  if (isBuiltIn(current.id) && kind !== kindOf(current)) throw new ExpenseError('categoryBuiltInType');
  return {
    id: current.id,
    name: checkName(input.name, existing.filter((c) => c.id !== current.id)),
    keywords: input.keywords === undefined ? current.keywords : parseKeywords(input.keywords).map(keep),
    kind,
  };
};

export const newCategory = ({ name, keywords = '', kind }: CategoryInput, existing: readonly Category[]): Category => {
  const trimmed = checkName(name, existing);
  const base = trimmed.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'category';
  let id = `custom-${base}`;
  for (let n = 2; existing.some((c) => c.id === id); n++) id = `custom-${base}-${n}`;
  return {
    id,
    name: trimmed,
    keywords: parseKeywords(keywords),
    ...(kind && { kind }),
  };
};
