import { describe, expect, it } from 'vitest';
import { SharedError } from '../../../shared/domain/appError';
import { LANGUAGES } from '../../../shared/ui/i18n/i18n';
import { ERROR_TEXT, FitError, type ErrorCode } from '../../domain/fitError';
import { createFitI18n } from './i18n';

const all = LANGUAGES.map((l) => createFitI18n(l.value));

describe('FitSpot i18n', () => {
  it('keeps the values to fill in when translating errors', () => {
    const marks = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const { t } of all)
      for (const code of Object.keys(ERROR_TEXT) as ErrorCode[]) expect(marks(t.errors[code]), code).toEqual(marks(ERROR_TEXT[code]));
  });

  it("translates its own errors and the shared ones, and keeps the shared texts", () => {
    const es = createFitI18n('es');
    expect(es.errorText(new FitError('routineEmpty'))).toBe(es.t.errors.routineEmpty);
    expect(es.errorText(new SharedError('googleSignInCancelled'))).toBe(es.t.errors.googleSignInCancelled);
    expect(es.t.common.cancel).toBe('Cancelar');
  });
});
