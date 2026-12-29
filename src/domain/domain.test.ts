import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES } from './category';
import { classify } from './classifier';
import { parseAmountToCents } from './money';

describe('parseAmountToCents', () => {
  it.each([
    ['12,34', 1234],
    ['12.34', 1234],
    ['-1.234,56', -123456],
    ['1,234.56', 123456],
    ['3,99 €', 399],
    ['abc', null],
    ['', null],
  ])('%s -> %s', (raw, expected) => expect(parseAmountToCents(raw)).toBe(expected));
});

describe('classify', () => {
  it('matches keywords case-insensitively', () => {
    expect(classify('LIDL sagt Danke', DEFAULT_CATEGORIES)).toBe('groceries');
  });
  it('falls back to uncategorized', () => {
    expect(classify('something random', DEFAULT_CATEGORIES)).toBe('uncategorized');
  });
});
