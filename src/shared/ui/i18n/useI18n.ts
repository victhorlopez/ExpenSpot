import { createI18n } from './i18n';
import { createI18nHook } from './LanguageContext';

/** Only the shared texts; each app has its own useI18n that adds its texts to these. */
export const useI18n = createI18nHook((language) => createI18n(language, {}));
