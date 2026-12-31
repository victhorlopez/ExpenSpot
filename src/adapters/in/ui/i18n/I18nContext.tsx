import { createContext, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { createI18n, DEFAULT_LANGUAGE, isLanguage, type I18n, type Language } from './i18n';

const LANGUAGE_KEY = 'expenspot:language';

type I18nContextValue = I18n & { setLanguage: (language: Language) => void };

const Ctx = createContext<I18nContextValue | null>(null);

/** Provides the texts in the language chosen on this device; English until one is chosen. */
export const I18nProvider = ({ children }: { children: ReactNode }) => {
  const [language, setLanguage] = useState<Language>(() => {
    const saved = localStorage.getItem(LANGUAGE_KEY);
    return isLanguage(saved) ? saved : DEFAULT_LANGUAGE;
  });
  // Screen readers and the browser's own translation go by this.
  useLayoutEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  const value = useMemo(
    () => ({
      ...createI18n(language),
      setLanguage: (next: Language) => {
        localStorage.setItem(LANGUAGE_KEY, next);
        setLanguage(next);
      },
    }),
    [language],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
};

export const useI18n = (): I18nContextValue => {
  const i18n = useContext(Ctx);
  if (!i18n) throw new Error('I18nProvider missing');
  return i18n;
};
