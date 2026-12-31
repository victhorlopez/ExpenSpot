import { createContext, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { DEFAULT_LANGUAGE, isLanguage, type Language } from './i18n';

const LANGUAGE_KEY = 'expenspot:language';

interface LanguageContextValue {
  language: Language;
  setLanguage: (language: Language) => void;
  /** Whether someone chose it on this device, rather than it being the default. */
  chosen: boolean;
}

const Ctx = createContext<LanguageContextValue | null>(null);

/** Provides the language chosen on this device; English until one is chosen. */
export const LanguageProvider = ({ children }: { children: ReactNode }) => {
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
      language,
      chosen: isLanguage(localStorage.getItem(LANGUAGE_KEY)),
      setLanguage: (next: Language) => {
        localStorage.setItem(LANGUAGE_KEY, next);
        setLanguage(next);
      },
    }),
    [language],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
};

export const useLanguage = (): LanguageContextValue => {
  const value = useContext(Ctx);
  if (!value) throw new Error('LanguageProvider missing');
  return value;
};

/** Makes the hook that gives an app's texts and formats in the chosen language. They are built once per language. */
export const createI18nHook = <T,>(create: (language: Language) => T) => {
  const made = new Map<Language, T>();
  return (): T => {
    const { language } = useLanguage();
    if (!made.has(language)) made.set(language, create(language));
    return made.get(language)!;
  };
};
