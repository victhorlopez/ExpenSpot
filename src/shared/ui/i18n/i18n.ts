import { AppError, fillIn } from '../../domain/appError';
import { ca } from './ca';
import { en, type SharedMessages } from './en';
import { es } from './es';

export type Language = 'en' | 'ca' | 'es';

export const DEFAULT_LANGUAGE: Language = 'en';

interface LanguageSettings {
  /** In the language itself, so people find theirs. */
  name: string;
  messages: SharedMessages;
  /** For dates. */
  locale: string;
}

/** To add a language: list it here and write its texts next to every en.ts (shared, financespot and fitspot). */
const SETTINGS: Record<Language, LanguageSettings> = {
  en: { name: 'English', messages: en, locale: 'en-GB' },
  ca: { name: 'Català', messages: ca, locale: 'ca-ES' },
  es: { name: 'Español', messages: es, locale: 'es-ES' },
};

export const LANGUAGES = (Object.keys(SETTINGS) as Language[]).map((value) => ({ value, label: SETTINGS[value].name }));

export const isLanguage = (s: unknown): s is Language => LANGUAGES.some((l) => l.value === s);

export const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

type Groups = Record<string, object>;

/** The shared texts plus an app's own. Groups in both, such as `common` and `errors`, are joined. */
const join = <M extends Groups>(shared: SharedMessages, own: M): SharedMessages & M => {
  const all: Groups = { ...shared };
  for (const [group, texts] of Object.entries(own)) all[group] = { ...all[group], ...texts };
  return all as SharedMessages & M;
};

/** What depends on the language in every app: texts, and how dates, figures and errors are shown. */
export const createI18n = <M extends Groups>(language: Language, own: M) => {
  const { messages, locale } = SETTINGS[language];
  const t = join(messages, own);
  const date = (iso: string, options: Intl.DateTimeFormatOptions) =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, { ...options, timeZone: 'UTC' });

  return {
    language,
    locale,
    t,
    /** A YYYY-MM-DD day, shown as the options say. */
    date,
    /** A plain figure, with a sign when it is a difference. */
    number: (value: number, digits = 1, signed = false) =>
      value.toLocaleString(locale, { maximumFractionDigits: digits, minimumFractionDigits: digits, signDisplay: signed ? 'exceptZero' : 'auto' }),
    /** "Mon", and the day's number next to it in the calendar. */
    weekdayLabel: (iso: string) => capitalise(date(iso, { weekday: 'short' })),
    fullDayLabel: (iso: string) => capitalise(date(iso, { weekday: 'long', day: 'numeric', month: 'long' })),
    dayLabel: (iso: string) => date(iso, { day: 'numeric', month: 'short' }),
    dateLabel: (iso: string) => new Date(iso).toLocaleDateString(locale, { dateStyle: 'medium' }),
    dateTimeLabel: (iso: string) => new Date(iso).toLocaleString(locale),
    /** Why something failed. Errors from outside the app come as they are. */
    errorText: (e: unknown): string => {
      if (e instanceof AppError) return fillIn((t.errors as Record<string, string>)[e.code] ?? e.message, e.params);
      return e instanceof Error ? e.message : String(e);
    },
  };
};
