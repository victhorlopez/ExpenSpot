export interface Category {
  readonly id: string;
  readonly name: string;
  /** Lowercase keywords matched against descriptions / merchants for auto-classification. */
  readonly keywords: readonly string[];
}

export const UNCATEGORIZED_ID = 'uncategorized';

export const DEFAULT_CATEGORIES: readonly Category[] = [
  { id: 'groceries', name: 'Groceries', keywords: ['lidl', 'aldi', 'rewe', 'edeka', 'netto', 'penny', 'kaufland'] },
  { id: 'transport', name: 'Transport', keywords: ['db ', 'bahn', 'bvg', 'mvg', 'shell', 'aral', 'uber'] },
  { id: 'housing', name: 'Housing', keywords: ['miete', 'rent', 'strom', 'vattenfall'] },
  { id: 'eating-out', name: 'Eating out', keywords: ['restaurant', 'lieferando', 'cafe'] },
  { id: 'shopping', name: 'Shopping', keywords: ['amazon', 'zalando', 'ikea'] },
  { id: 'subscriptions', name: 'Subscriptions', keywords: ['netflix', 'spotify', 'apple.com'] },
  { id: 'income', name: 'Income', keywords: ['gehalt', 'salary', 'lohn'] },
  { id: UNCATEGORIZED_ID, name: 'Uncategorized', keywords: [] },
];

/** Builds a new category from what the user typed; keywords are comma-separated. */
export const newCategory = (name: string, keywords: string, existing: readonly Category[]): Category => {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Category name is required');
  if (existing.some((c) => c.name.toLowerCase() === trimmed.toLowerCase()))
    throw new Error(`A category named "${trimmed}" already exists`);
  const base = trimmed.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'category';
  let id = `custom-${base}`;
  for (let n = 2; existing.some((c) => c.id === id); n++) id = `custom-${base}-${n}`;
  return {
    id,
    name: trimmed,
    keywords: keywords.split(',').map((k) => k.trim().toLowerCase()).filter(Boolean),
  };
};
