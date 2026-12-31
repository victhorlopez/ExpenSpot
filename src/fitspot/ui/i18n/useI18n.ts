import { createI18nHook } from '../../../shared/ui/i18n/LanguageContext';
import { createFitI18n } from './i18n';

export const useI18n = createI18nHook(createFitI18n);
