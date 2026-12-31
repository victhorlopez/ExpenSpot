export interface SearchOption {
  value: string;
  label: string;
  /** Shown beside the label, and searched too. */
  hint?: string;
  /** Other names it is found by. */
  keywords?: string;
}

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Options that contain every word typed, whatever the accents; names that start with the text come first. */
export const searchOptions = (options: readonly SearchOption[], query: string): SearchOption[] => {
  const text = plain(query).trim();
  const words = text.split(/\s+/);
  return options
    .flatMap((option, i) => {
      const names = [option.label, option.keywords ?? ''].map(plain);
      const all = [...names, plain(option.hint ?? '')].join(' ');
      if (!words.every((w) => all.includes(w))) return [];
      const rank = names.includes(text) ? 0 : names.some((n) => n.startsWith(text)) ? 1 : 2;
      return [{ option, rank, i }];
    })
    .sort((a, b) => a.rank - b.rank || a.i - b.i)
    .map((x) => x.option);
};
