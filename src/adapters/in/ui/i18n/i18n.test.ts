import { describe, expect, it } from 'vitest';
import { AppError, ERROR_TEXT, type ErrorCode } from '../../../../domain/appError';
import { DEFAULT_CATEGORIES } from '../../../../domain/category';
import { DEFAULT_PRODUCT_CATEGORIES } from '../../../../domain/productCategory';
import { receiptDescription, UNKNOWN_STORE } from '../../../../domain/receipt';
import { createI18n, DEFAULT_LANGUAGE, isLanguage, LANGUAGES } from './i18n';

const all = LANGUAGES.map((l) => createI18n(l.value));
const en = createI18n('en');
const es = createI18n('es');
const ca = createI18n('ca');

describe('i18n', () => {
  it('offers English, Catalan and Spanish, English by default', () => {
    expect(LANGUAGES.map((l) => l.value)).toEqual(['en', 'ca', 'es']);
    expect(DEFAULT_LANGUAGE).toBe('en');
    expect(isLanguage('de')).toBe(false);
    expect(isLanguage(null)).toBe(false);
  });

  it('keeps the values to fill in when translating errors', () => {
    const marks = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const { t } of all)
      for (const code of Object.keys(ERROR_TEXT) as ErrorCode[]) expect(marks(t.errors[code]), code).toEqual(marks(ERROR_TEXT[code]));
  });

  it('translates errors by code and leaves others as they are', () => {
    const e = new AppError('categoryNameTaken', { name: 'Pets' });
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

  it('formats months and amounts for the language', () => {
    expect(en.monthLabel('2026-01', 'long')).toBe('January 2026');
    expect(es.monthLabel('2026-01', 'long')).toBe('Enero de 2026');
    expect(ca.monthLabel('2026-01', 'long')).toMatch(/^Gener de/);
    for (const i of all) expect(i.eur(1250).replace(/\s/g, ' ')).toBe('12,50 €');
    expect([en.eurShort(123_400), es.eurShort(123_400)]).toEqual(['€1.2k', '1,2k €']);
  });
});
