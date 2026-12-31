/** Typed with a comma or a point; undefined when empty, NaN when it is no number. */
export const parse = (text: string): number | undefined => (text.trim() ? Number(text.trim().replace(',', '.')) : undefined);
export const asText = (n?: number): string => (n === undefined ? '' : String(n));
