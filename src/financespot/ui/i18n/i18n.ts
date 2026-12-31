import { capitalise, createI18n, type Language } from '../../../shared/ui/i18n/i18n';
import type { SourceInfo } from '../../application/ports/in';
import { DEFAULT_CATEGORIES, type Category } from '../../domain/category';
import { formatMoney } from '../../domain/money';
import type { MonthKey, Period } from '../../domain/period';
import { DEFAULT_PRODUCT_CATEGORIES } from '../../domain/productCategory';
import { receiptStore, UNKNOWN_STORE } from '../../domain/receipt';
import { ca } from './ca';
import { en, type Messages } from './en';
import { es } from './es';

interface MoneySettings {
  messages: Messages;
  /** Amounts are typed with a decimal comma, so every language shows them that way too. */
  moneyLocale: string;
  /** Thousands on a chart axis: "€1.2k". */
  thousands: (k: number) => string;
  /** The same for millions: "€1.25M". */
  millions: (m: number) => string;
}

const commaThousands = (k: number) => `${k.toFixed(1).replace('.', ',')}k €`;
const commaMillions = (m: number) => `${m.toFixed(2).replace('.', ',')} M€`;

const SETTINGS: Record<Language, MoneySettings> = {
  en: { messages: en, moneyLocale: 'de-DE', thousands: (k) => `€${k.toFixed(1)}k`, millions: (m) => `€${m.toFixed(2)}M` },
  ca: { messages: ca, moneyLocale: 'ca-ES', thousands: commaThousands, millions: commaMillions },
  es: { messages: es, moneyLocale: 'es-ES', thousands: commaThousands, millions: commaMillions },
};

const BUILT_IN_NAME = new Map([...DEFAULT_CATEGORIES, ...DEFAULT_PRODUCT_CATEGORIES].map((c) => [c.id, c.name]));

/** FinanceSpot's texts and formats: the shared ones, plus how amounts, months and categories are shown. */
export const createExpenseI18n = (language: Language) => {
  const { messages, moneyLocale, thousands, millions } = SETTINGS[language];
  const shared = createI18n(language, messages);
  const { t, date } = shared;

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
    ...shared,
    eur,
    /** Without cents, for estimates. */
    eurWhole: (cents: number) =>
      new Intl.NumberFormat(moneyLocale, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(cents / 100),
    /** Compact axis label: "€1.2k". */
    eurShort: (cents: number) => {
      const v = cents / 100;
      if (Math.abs(v) >= 1_000_000) return millions(v / 1_000_000);
      if (Math.abs(v) >= 1000) return thousands(v / 1000);
      return language === 'en' ? `€${Math.round(v)}` : `${Math.round(v)} €`;
    },
    monthLabel,
    periodLabel: (p: Period) =>
      p.from === p.to ? monthLabel(p.from, 'long') : `${monthLabel(p.from)} – ${monthLabel(p.to)}`,
    categoryLabel,
    categoryName: (categories: readonly Category[], id: string): string => {
      const c = categories.find((x) => x.id === id);
      return c ? categoryLabel(c) : id;
    },
    categoryOptions: (categories: readonly Category[]) => categories.map((c) => ({ value: c.id, label: categoryLabel(c) })),
    storedText,
    sourceTitle: (source: SourceInfo): string =>
      ({ expenses: t.nav.overview, shopping: t.nav.shopping })[source.id] ?? source.title,
  };
};

export type I18n = ReturnType<typeof createExpenseI18n>;
