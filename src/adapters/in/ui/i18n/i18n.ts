import type { SourceInfo } from '../../../../application/ports/in';
import { AppError, fillIn } from '../../../../domain/appError';
import { DEFAULT_CATEGORIES, type Category } from '../../../../domain/category';
import { formatMoney } from '../../../../domain/money';
import type { MonthKey, Period } from '../../../../domain/period';
import { DEFAULT_PRODUCT_CATEGORIES } from '../../../../domain/productCategory';
import { receiptStore, UNKNOWN_STORE } from '../../../../domain/receipt';
import { ca } from './ca';
import { en, type Messages } from './en';
import { es } from './es';

export type Language = 'en' | 'ca' | 'es';

export const DEFAULT_LANGUAGE: Language = 'en';

interface LanguageSettings {
  /** In the language itself, so people find theirs. */
  name: string;
  messages: Messages;
  /** For dates. */
  locale: string;
  /** Amounts are typed with a decimal comma, so every language shows them that way too. */
  moneyLocale: string;
  /** Thousands on a chart axis: "€1.2k". */
  thousands: (k: number) => string;
}

const commaThousands = (k: number) => `${k.toFixed(1).replace('.', ',')}k €`;

/** To add a language: write its texts next to en.ts and list it here. */
const SETTINGS: Record<Language, LanguageSettings> = {
  en: { name: 'English', messages: en, locale: 'en-GB', moneyLocale: 'de-DE', thousands: (k) => `€${k.toFixed(1)}k` },
  ca: { name: 'Català', messages: ca, locale: 'ca-ES', moneyLocale: 'ca-ES', thousands: commaThousands },
  es: { name: 'Español', messages: es, locale: 'es-ES', moneyLocale: 'es-ES', thousands: commaThousands },
};

export const LANGUAGES = (Object.keys(SETTINGS) as Language[]).map((value) => ({ value, label: SETTINGS[value].name }));

export const isLanguage = (s: unknown): s is Language => LANGUAGES.some((l) => l.value === s);

const BUILT_IN_NAME = new Map([...DEFAULT_CATEGORIES, ...DEFAULT_PRODUCT_CATEGORIES].map((c) => [c.id, c.name]));

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Everything that depends on the language: texts, and how dates, amounts, categories and errors are shown. */
export const createI18n = (language: Language) => {
  const { messages: t, locale, moneyLocale, thousands } = SETTINGS[language];
  const date = (iso: string, options: Intl.DateTimeFormatOptions) =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, { ...options, timeZone: 'UTC' });

  const eur = (cents: number) => formatMoney({ cents, currency: 'EUR' }, moneyLocale);
  const monthLabel = (m: MonthKey, style: 'short' | 'long' = 'short') =>
    capitalise(date(`${m}-01`, { month: style, year: 'numeric' }));

  /** A category's name: translated while it is a built-in one the user has not renamed. */
  const categoryLabel = (c: Pick<Category, 'id' | 'name'>): string =>
    c.name === BUILT_IN_NAME.get(c.id) ? ((t.categoryNames as Record<string, string>)[c.id] ?? c.name) : c.name;

  /** A saved description or store name: translates the ones the app itself wrote. */
  const storedText = (text: string): string => {
    if (text === UNKNOWN_STORE) return t.stored.unknownStore;
    const store = receiptStore(text);
    return store === undefined ? text : t.stored.receipt(store === UNKNOWN_STORE ? t.stored.unknownStore : store);
  };

  return {
    language,
    locale,
    t,
    eur,
    /** Compact axis label: "€1.2k". */
    eurShort: (cents: number) => {
      const v = cents / 100;
      if (Math.abs(v) >= 1000) return thousands(v / 1000);
      return language === 'en' ? `€${Math.round(v)}` : `${Math.round(v)} €`;
    },
    /** A plain figure, with a sign when it is a difference. */
    number: (value: number, digits = 1, signed = false) =>
      value.toLocaleString(locale, { maximumFractionDigits: digits, minimumFractionDigits: digits, signDisplay: signed ? 'exceptZero' : 'auto' }),
    monthLabel,
    periodLabel: (p: Period) =>
      p.from === p.to ? monthLabel(p.from, 'long') : `${monthLabel(p.from)} – ${monthLabel(p.to)}`,
    /** "Mon", and the day's number next to it in the calendar. */
    weekdayLabel: (iso: string) => capitalise(date(iso, { weekday: 'short' })),
    fullDayLabel: (iso: string) => capitalise(date(iso, { weekday: 'long', day: 'numeric', month: 'long' })),
    dayLabel: (iso: string) => date(iso, { day: 'numeric', month: 'short' }),
    dateLabel: (iso: string) => new Date(iso).toLocaleDateString(locale, { dateStyle: 'medium' }),
    dateTimeLabel: (iso: string) => new Date(iso).toLocaleString(locale),
    categoryLabel,
    categoryName: (categories: readonly Category[], id: string): string => {
      const c = categories.find((x) => x.id === id);
      return c ? categoryLabel(c) : id;
    },
    categoryOptions: (categories: readonly Category[]) => categories.map((c) => ({ value: c.id, label: categoryLabel(c) })),
    storedText,
    sourceTitle: (source: SourceInfo): string =>
      ({ expenses: t.nav.overview, shopping: t.nav.shopping })[source.id] ?? source.title,
    /** Why something failed. Errors from outside the app come as they are. */
    errorText: (e: unknown): string => {
      if (e instanceof AppError) return fillIn(t.errors[e.code], e.params);
      return e instanceof Error ? e.message : String(e);
    },
  };
};

export type I18n = ReturnType<typeof createI18n>;
