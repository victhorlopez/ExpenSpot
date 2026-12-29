import type { Category } from '../../../../domain/category';

/** Validated categorical slots (see styles.css). Colour follows the category's fixed position, never its rank. */
const SLOTS = 8;

export const categoryColor = (categories: readonly Category[], id: string): string => {
  const i = categories.findIndex((c) => c.id === id);
  return i >= 0 && i < SLOTS ? `var(--series-${i + 1})` : 'var(--series-other)';
};

export const categoryName = (categories: readonly Category[], id: string) =>
  categories.find((c) => c.id === id)?.name ?? id;
