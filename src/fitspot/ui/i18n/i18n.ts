import { createI18n, type Language } from '../../../shared/ui/i18n/i18n';
import { ca } from './ca';
import { en, type Messages } from './en';
import { es } from './es';

const MESSAGES: Record<Language, Messages> = { en, ca, es };

/** FitSpot's texts and formats. */
export const createFitI18n = (language: Language) => createI18n(language, MESSAGES[language]);
