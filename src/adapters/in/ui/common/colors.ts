import { seriesColor, type SeriesColor } from '@kit';
import type { Category } from '../../../../domain/category';

/** Colour follows the category's fixed position, never its rank. */
export const categoryColor = (categories: readonly Category[], id: string): SeriesColor =>
  seriesColor(categories.findIndex((c) => c.id === id));

export const categoryName = (categories: readonly Category[], id: string) =>
  categories.find((c) => c.id === id)?.name ?? id;
