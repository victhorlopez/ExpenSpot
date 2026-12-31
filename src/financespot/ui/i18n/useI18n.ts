import { createI18nHook } from '../../../shared/ui/i18n/LanguageContext';
import { createExpenseI18n } from './i18n';

export const useI18n = createI18nHook(createExpenseI18n);
