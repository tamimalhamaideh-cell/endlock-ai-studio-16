import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import { translations, LANGUAGES, DEFAULT_LANGUAGE, getLanguageOption, type LanguageCode, type TranslationKeys } from '@/i18n/translations';

const STORAGE_KEY = 'endlock_language';

interface LanguageContextValue {
  language: LanguageCode;
  setLanguage: (code: LanguageCode) => void;
  t: TranslationKeys;
  dir: 'ltr' | 'rtl';
  hasChosen: boolean;
  showWelcome: boolean;
  setShowWelcome: (show: boolean) => void;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<LanguageCode>(DEFAULT_LANGUAGE);
  const [hasChosen, setHasChosen] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const code = stored as LanguageCode;
      if (translations[code]) {
        setLanguageState(code);
        setHasChosen(true);
      }
    } else {
      setShowWelcome(true);
    }
  }, []);

  const setLanguage = useCallback((code: LanguageCode) => {
    setLanguageState(code);
    setHasChosen(true);
    setShowWelcome(false);
    localStorage.setItem(STORAGE_KEY, code);
  }, []);

  const option = getLanguageOption(language);
  const dir = option.dir;

  useEffect(() => {
    document.documentElement.dir = dir;
    document.documentElement.lang = language;
  }, [dir, language]);

  const value: LanguageContextValue = {
    language,
    setLanguage,
    t: translations[language],
    dir,
    hasChosen,
    showWelcome,
    setShowWelcome,
  };

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}

export { LANGUAGES };
