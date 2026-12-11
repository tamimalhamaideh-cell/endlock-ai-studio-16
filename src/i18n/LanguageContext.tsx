import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import {
  translations,
  LANGUAGES,
  DEFAULT_LANGUAGE,
  getLanguageOption,
  isSupportedLanguage,
  type LanguageCode,
  type TranslationKeys,
} from '@/i18n/translations';

export const LANGUAGE_STORAGE_KEY = 'endlock_lang';
const LEGACY_LANGUAGE_STORAGE_KEY = 'endlock_language';

export function getStoredLanguageCode(): LanguageCode {
  try {
    const primary = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (isSupportedLanguage(primary)) return primary;
    const legacy = localStorage.getItem(LEGACY_LANGUAGE_STORAGE_KEY);
    if (isSupportedLanguage(legacy)) return legacy;
  } catch {
    // ignore storage access issues
  }
  return DEFAULT_LANGUAGE;
}

function hasStoredLanguageChoice(): boolean {
  try {
    const primary = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return isSupportedLanguage(primary);
  } catch {
    return false;
  }
}

export function getAiLanguageName(code: LanguageCode): string {
  const opt = getLanguageOption(code);
  return `${opt.label} (${opt.nativeLabel})`;
}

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
  const [language, setLanguageState] = useState<LanguageCode>(() => getStoredLanguageCode());
  const [hasChosen, setHasChosen] = useState<boolean>(() => hasStoredLanguageChoice());
  const [showWelcome, setShowWelcome] = useState<boolean>(() => !hasStoredLanguageChoice());

  const setLanguage = useCallback((code: LanguageCode) => {
    setLanguageState(code);
    setHasChosen(true);
    setShowWelcome(false);
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, code);
      localStorage.removeItem(LEGACY_LANGUAGE_STORAGE_KEY);
    } catch {
      // ignore storage write issues
    }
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
