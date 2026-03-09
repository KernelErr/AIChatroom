import { createContext, useContext, useState, useCallback, type ReactNode } from 'react';
import { locales, type Locale } from './locales';

interface I18nContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string, ...args: (string | number)[]) => string;
}

const I18nContext = createContext<I18nContextValue>(null!);

function getInitialLocale(): Locale {
  const saved = localStorage.getItem('aichatroom-locale');
  if (saved && locales[saved]) return saved;
  const lang = navigator.language.split('-')[0];
  if (locales[lang]) return lang;
  return 'en';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(getInitialLocale);

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    localStorage.setItem('aichatroom-locale', l);
  }, []);

  const t = useCallback((key: string, ...args: (string | number)[]): string => {
    let str = locales[locale]?.[key] || locales.en[key] || key;
    args.forEach((arg, i) => {
      str = str.replace(`{${i}}`, String(arg));
    });
    return str;
  }, [locale]);

  return (
    <I18nContext.Provider value={{ locale, setLocale, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
