import { createI18n, type Language } from '../../../shared/ui/i18n/i18n';
import type { StarterFood } from '../../domain/starterFoods';
import { ca } from './ca';
import { en, type Messages } from './en';
import { es } from './es';

const MESSAGES: Record<Language, Messages> = { en, ca, es };

/** What the foods of the list to start from are called: in this language, and then in the others the list may have been added in. */
export const starterFoodNames = (first: Messages['diet']['starter']) =>
  Object.fromEntries(
    (Object.keys(first) as StarterFood[]).map((k) => [k, [first[k], ...Object.values(MESSAGES).map((m) => m.diet.starter[k])]]),
  ) as Record<StarterFood, string[]>;

/** FitSpot's texts and formats. */
export const createFitI18n = (language: Language) => createI18n(language, MESSAGES[language]);
