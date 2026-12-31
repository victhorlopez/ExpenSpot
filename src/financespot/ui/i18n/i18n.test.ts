import { describe, expect, it } from 'vitest';
import { ExpenseError, ERROR_TEXT, type ErrorCode } from '../../domain/expenseError';
import { DEFAULT_CATEGORIES } from '../../domain/category';
import { DEFAULT_PRODUCT_CATEGORIES } from '../../domain/productCategory';
import { receiptDescription, UNKNOWN_STORE } from '../../domain/receipt';
import { LANGUAGES } from '../../../shared/ui/i18n/i18n';
import { createExpenseI18n } from './i18n';

const all = LANGUAGES.map((l) => createExpenseI18n(l.value));
const en = createExpenseI18n('en');
const es = createExpenseI18n('es');
const ca = createExpenseI18n('ca');

describe('FinanceSpot i18n', () => {
  it('keeps the values to fill in when translating errors', () => {
    const marks = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const { t } of all)
      for (const code of Object.keys(ERROR_TEXT) as ErrorCode[]) expect(marks(t.errors[code]), code).toEqual(marks(ERROR_TEXT[code]));
  });

  it('translates errors by code and leaves others as they are', () => {
    const e = new ExpenseError('categoryNameTaken', { name: 'Pets' });
    expect(e.message).toBe('A category named "Pets" already exists');
    expect(en.errorText(e)).toBe(e.message);
    expect(es.errorText(e)).toBe('Ya existe una categoría llamada «Pets»');
    expect(ca.errorText(new Error('boom'))).toBe('boom');
  });

  it('names every built-in category, in English exactly as saved', () => {
    for (const c of [...DEFAULT_CATEGORIES, ...DEFAULT_PRODUCT_CATEGORIES]) {
      expect(en.categoryLabel(c)).toBe(c.name);
      for (const { t } of all) expect(Object.keys(t.categoryNames)).toContain(c.id);
    }
  });

  it('translates built-in category names, not the ones the user chose', () => {
    expect(ca.categoryLabel({ id: 'groceries', name: 'Groceries' })).toBe('Supermercat');
    expect(ca.categoryLabel({ id: 'groceries', name: 'Food' })).toBe('Food');
    expect(ca.categoryLabel({ id: 'custom-groceries', name: 'Groceries' })).toBe('Groceries');
  });

  it('translates the texts the app saves', () => {
    expect(es.storedText(receiptDescription('Lidl'))).toBe('Ticket Lidl');
    expect(ca.storedText(receiptDescription(UNKNOWN_STORE))).toBe('Tiquet Botiga desconeguda');
    expect(es.storedText('REWE SAGT DANKE')).toBe('REWE SAGT DANKE');
    expect(en.storedText(receiptDescription('Lidl'))).toBe('Receipt Lidl');
  });

  it('shortens large amounts and leaves cents out of estimates', () => {
    expect(en.eurShort(220_000_000)).toBe('€2.20M');
    expect(es.eurShort(220_000_000)).toBe('2,20 M€');
    expect(en.eurShort(120_000)).toBe('€1.2k');
    expect(en.eurWhole(206_958_320)).toMatch(/^2\.069\.583\s€$/);
  });

  it('formats months and amounts for the language', () => {
    expect(en.monthLabel('2026-01', 'long')).toBe('January 2026');
    expect(es.monthLabel('2026-01', 'long')).toBe('Enero de 2026');
    expect(ca.monthLabel('2026-01', 'long')).toMatch(/^Gener de/);
    for (const i of all) expect(i.eur(1250).replace(/\s/g, ' ')).toBe('12,50 €');
    expect([en.eurShort(123_400), es.eurShort(123_400)]).toEqual(['€1.2k', '1,2k €']);
  });
});
