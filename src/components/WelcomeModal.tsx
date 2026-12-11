import { Sparkles, Globe, Check, X } from 'lucide-react';
import { useLanguage, LANGUAGES } from '@/i18n/LanguageContext';

interface WelcomeModalProps {
  open: boolean;
}

export function WelcomeModal({ open }: WelcomeModalProps) {
  const { language, setLanguage, t } = useLanguage();

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="endlock-welcome-title"
    >
      {/* Subtle studio ambient glow */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-32 -top-32 h-[420px] w-[420px] rounded-full bg-indigo-500/15 blur-[110px]" />
        <div className="absolute -bottom-32 -right-32 h-[420px] w-[420px] rounded-full bg-cyan-500/15 blur-[110px]" />
      </div>

      <div className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-200/90 bg-white p-6 shadow-2xl shadow-slate-900/15 sm:p-8">
        <button
          type="button"
          onClick={() => setLanguage('en')}
          title="Continue with English"
          aria-label="Close"
          className="absolute end-4 top-4 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
        >
          <X size={17} />
        </button>

        {/* Header */}
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-cyan-500 shadow-lg shadow-indigo-500/25">
            <Sparkles size={22} className="text-white" />
          </div>
          <h2 id="endlock-welcome-title" className="text-2xl font-extrabold tracking-tight text-slate-900">
            {t.welcome.title}
          </h2>
          <p className="mt-1.5 max-w-md text-sm leading-relaxed text-slate-500">
            {t.welcome.subtitle}
          </p>
        </div>

        {/* One-Click 11-Language Grid */}
        <div>
          <p className="mb-3 flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <span className="flex items-center gap-1.5">
              <Globe size={13} className="text-indigo-500" />
              {t.welcome.selectLanguage}
            </span>
            <span className="hidden text-[11px] font-medium normal-case text-indigo-600 sm:inline">
              {t.welcome.oneClickHint}
            </span>
          </p>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {LANGUAGES.map(lang => {
              const isCurrent = language === lang.code;
              return (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => setLanguage(lang.code)}
                  className={`group relative flex items-center gap-3 rounded-2xl border p-3.5 text-start transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 active:scale-[0.98] ${
                    isCurrent
                      ? 'border-indigo-400 bg-indigo-50/75 ring-1 ring-indigo-500/25 shadow-xs'
                      : 'border-sky-100 bg-sky-50/35 hover:border-indigo-300 hover:bg-white'
                  }`}
                >
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-lg shadow-2xs ring-1 ring-slate-200/80"
                    aria-hidden="true"
                  >
                    {lang.flagEmoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`truncate text-sm font-bold ${
                        isCurrent ? 'text-indigo-900' : 'text-slate-900 group-hover:text-indigo-700'
                      }`}
                    >
                      {lang.nativeLabel}
                    </p>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                      <span className="truncate">{lang.label}</span>
                      <span className="rounded bg-slate-100 px-1 py-0.2 text-[9.5px] font-bold uppercase text-slate-500">
                        {lang.flag}
                      </span>
                    </div>
                  </div>
                  {isCurrent && (
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white shadow-xs">
                      <Check size={11} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
