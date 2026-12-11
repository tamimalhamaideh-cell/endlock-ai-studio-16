import { useState, useRef, useEffect } from 'react';
import { Globe, Check, ChevronDown } from 'lucide-react';
import { useLanguage, LANGUAGES } from '@/i18n/LanguageContext';

interface LanguageSwitcherProps {
  variant?: 'header' | 'sidebar';
  className?: string;
}

export function LanguageSwitcher({
  variant = 'header',
  className = '',
}: LanguageSwitcherProps) {
  const { language, setLanguage, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const current = LANGUAGES.find(l => l.code === language) ?? LANGUAGES[0];

  useEffect(() => {
    if (!open) return;
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  if (variant === 'sidebar') {
    return (
      <div ref={ref} className={`relative ${className}`}>
        <button
          type="button"
          onClick={() => setOpen(prev => !prev)}
          aria-expanded={open}
          aria-label={t.settings.language}
          title={`${t.settings.language}: ${current.nativeLabel}`}
          className="inline-flex items-center gap-1.5 rounded-full border border-sky-200/90 bg-sky-50/85 px-3 py-1.5 text-[11px] font-semibold text-sky-800 shadow-2xs transition-all hover:border-sky-300 hover:bg-sky-100 active:scale-[0.97]"
        >
          <span aria-hidden="true">🌐</span>
          <span aria-hidden="true">{current.flagEmoji}</span>
          <span className="max-w-[105px] truncate font-bold">{current.nativeLabel}</span>
          <ChevronDown size={11} className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>

        {open && (
          <div
            role="listbox"
            aria-label={t.settings.language}
            className="absolute bottom-full start-0 z-50 mb-1.5 max-h-72 w-60 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl shadow-slate-900/15"
          >
            {LANGUAGES.map(lang => {
              const isSelected = lang.code === language;
              const displayName =
                lang.code === 'ar'
                  ? `${lang.nativeLabel} (${lang.label})`
                  : lang.nativeLabel;
              return (
                <button
                  key={lang.code}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    setLanguage(lang.code);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-start text-xs transition-colors ${
                    isSelected
                      ? 'bg-indigo-50 font-semibold text-indigo-700'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="text-base leading-none" aria-hidden="true">{lang.flagEmoji}</span>
                  <span className="min-w-0 flex-1 truncate">{displayName}</span>
                  {isSelected && <Check size={13} className="shrink-0 text-indigo-600" />}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div ref={ref} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen(prev => !prev)}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={t.settings.language}
        title={`${t.settings.language}: ${current.nativeLabel}`}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-sky-200 bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-sm shadow-sky-500/10 backdrop-blur-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-indigo-300 hover:bg-sky-50/90 hover:text-indigo-900 active:translate-y-0 active:scale-[0.97]"
      >
        <span aria-hidden="true" className="text-sm leading-none">🌐</span>
        <span aria-hidden="true" className="text-sm leading-none">{current.flagEmoji}</span>
        <span className="max-w-[130px] truncate font-bold text-slate-800">
          {current.nativeLabel}
        </span>
        <ChevronDown
          size={13}
          className={`shrink-0 text-indigo-600 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={t.settings.language}
          className="absolute end-0 top-full z-50 mt-1.5 max-h-80 w-64 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl shadow-slate-900/15"
        >
          <div className="mb-1 flex items-center gap-1.5 border-b border-slate-100 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <Globe size={11} className="text-indigo-500" />
            <span>{t.settings.language}</span>
          </div>
          {LANGUAGES.map(lang => {
            const isSelected = lang.code === language;
            const displayName =
              lang.code === 'ar'
                ? `${lang.nativeLabel} (${lang.label})`
                : lang.nativeLabel;
            return (
              <button
                key={lang.code}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  setLanguage(lang.code);
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-start text-xs transition-colors ${
                  isSelected
                    ? 'bg-indigo-50/90 font-semibold text-indigo-700'
                    : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="text-base leading-none" aria-hidden="true">
                  {lang.flagEmoji}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{displayName}</div>
                  {lang.label !== lang.nativeLabel && lang.code !== 'ar' && (
                    <div className="truncate text-[10px] text-slate-400">{lang.label}</div>
                  )}
                </div>
                {isSelected && <Check size={14} className="shrink-0 text-indigo-600" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
