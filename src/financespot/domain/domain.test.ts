import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES } from './category';
import { classify } from './classifier';
import { money, parseAmountToCents } from './money';
import { DEFAULT_PRODUCT_CATEGORIES } from './productCategory';
import { discountsFollowTheirProduct, type ReceiptLine } from './receipt';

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

describe('product categories', () => {
  it('files Pfand and Leergut under deposit, not drinks', () => {
    expect(classify('Pfand 0,25 M', DEFAULT_PRODUCT_CATEGORIES)).toBe('deposit');
    expect(classify('Leergut', DEFAULT_PRODUCT_CATEGORIES)).toBe('deposit');
    expect(classify('CocaCola Zero', DEFAULT_PRODUCT_CATEGORIES)).toBe('drinks');
  });
});

describe('discountsFollowTheirProduct', () => {
  const l = (description: string, cents: number, productCategoryId: string): ReceiptLine => ({ description, amount: money(cents), productCategoryId });
  it('gives a discount the category of the product above it, but leaves deposit alone', () => {
    const out = discountsFollowTheirProduct(
      [
        l('Cola', 119, 'drinks'),
        l('Pfand', 25, 'deposit'),
        l('Preisvorteil', -20, 'other'),
        l('Hackfleisch', 699, 'meat-fish'),
        l('Preisvorteil', -50, 'other'),
        l('Leergut', -25, 'deposit'),
      ],
      'deposit',
    );
    expect(out.map((x) => x.productCategoryId)).toEqual(['drinks', 'deposit', 'drinks', 'meat-fish', 'meat-fish', 'deposit']);
  });

  it('leaves a discount at the top of the ticket as it is', () => {
    expect(discountsFollowTheirProduct([l('Coupon', -100, 'other')], 'deposit')[0].productCategoryId).toBe('other');
  });
});
