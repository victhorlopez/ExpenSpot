import { UNCATEGORIZED_ID, type Category } from './category';

/** Pure keyword-based classification. First matching category wins. */
export const classify = (text: string, categories: readonly Category[]): string => {
  const haystack = ` ${text.toLowerCase()} `;
  for (const c of categories) {
    if (c.keywords.some((k) => haystack.includes(k))) return c.id;
  }
  return UNCATEGORIZED_ID;
};
