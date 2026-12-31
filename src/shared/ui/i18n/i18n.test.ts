import { describe, expect, it } from 'vitest';
import { SHARED_ERROR_TEXT, type SharedErrorCode } from '../../domain/appError';
import { createI18n, DEFAULT_LANGUAGE, isLanguage, LANGUAGES } from './i18n';

const all = LANGUAGES.map((l) => createI18n(l.value, {}));

describe('shared i18n', () => {
  it('offers English, Catalan and Spanish, English by default', () => {
    expect(LANGUAGES.map((l) => l.value)).toEqual(['en', 'ca', 'es']);
    expect(DEFAULT_LANGUAGE).toBe('en');
    expect(isLanguage('de')).toBe(false);
    expect(isLanguage(null)).toBe(false);
  });

  it('keeps the values to fill in when translating errors', () => {
    const marks = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const { t } of all)
      for (const code of Object.keys(SHARED_ERROR_TEXT) as SharedErrorCode[]) expect(marks(t.errors[code]), code).toEqual(marks(SHARED_ERROR_TEXT[code]));
  });

  it("adds an app's texts to the shared ones, also within a group", () => {
    const { t } = createI18n('en', { common: { amount: 'Amount' }, own: { title: 'Mine' } });
    expect([t.common.save, t.common.amount, t.own.title]).toEqual(['Save', 'Amount', 'Mine']);
  });
});
