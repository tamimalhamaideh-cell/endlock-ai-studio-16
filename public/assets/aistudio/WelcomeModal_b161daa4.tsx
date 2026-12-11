import { useState } from 'react';
import { Sparkles, Check, Globe } from 'lucide-react';
import { useLanguage, LANGUAGES } from '@/i18n/LanguageContext';
import type { LanguageCode } from '@/i18n/translations';

interface WelcomeModalProps {
  open: boolean;
}

export function WelcomeModal({ open }: WelcomeModalProps) {
  const { setLanguage, t } = useLanguage();
  const [selected, setSelected] = useState<LanguageCode | null>(null);

  if (!open) return null;

  const handleContinue = () => {
    if (selected) {
      setLanguage(selected);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 backdrop-blur-md">
      {/* Animated background orbs */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-40 -top-40 h-[500px] w-[500px] rounded-full bg-cyan-500/10 blur-[120px]" />
        <div className="absolute -bottom-40 -right-40 h-[500px] w-[500px] rounded-full bg-emerald-500/10 blur-[120px]" />
        <div className="absolute left-1/2 top-1/2 h-[300px] w-[300px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-blue-500/5 blur-[100px]" />
      </div>

      {/* Grid overlay */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.03]"
        style={{
          backgroundImage: `linear-gradient(rgba(255,255,255,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.5) 1px, transparent 1px)`,
          backgroundSize: '60px 60px',
        }}
      />

      <div className="relative w-full max-w-2xl overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#0d0d18] to-[#101020] p-8 shadow-2xl animate-[fadeInUp_0.5s_ease-out]">
        {/* Header */}
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 shadow-lg shadow-cyan-500/30">
              <Sparkles size={24} className="text-white" />
            </div>
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-white">
            {t.welcome.title}
          </h2>
          <p className="mt-2 text-sm text-gray-400">
            {t.welcome.subtitle}
          </p>
        </div>

        {/* Language grid */}
        <div className="mb-6">
          <p className="mb-3 flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-gray-500">
            <Globe size={12} />
            {t.welcome.selectLanguage}
          </p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {LANGUAGES.map(lang => {
              const isSelected = selected === lang.code;
              return (
                <button
                  key={lang.code}
                  onClick={() => setSelected(lang.code)}
                  className={`group relative flex items-center gap-3 rounded-xl border p-3.5 text-left transition-all duration-200 ${
                    isSelected
                      ? 'border-cyan-500/50 bg-cyan-500/10 ring-1 ring-cyan-500/30'
                      : 'border-white/10 bg-white/[0.02] hover:border-white/25 hover:bg-white/5'
                  }`}
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/5 text-base font-bold">
                    {lang.flag}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={`truncate text-sm font-medium ${isSelected ? 'text-cyan-300' : 'text-white'}`}>
                      {lang.nativeLabel}
                    </p>
                    <p className="truncate text-[11px] text-gray-500">{lang.label}</p>
                  </div>
                  {isSelected && (
                    <div className="absolute right-2.5 top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-cyan-500">
                      <Check size={12} className="text-white" />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Continue button */}
        <button
          onClick={handleContinue}
          disabled={!selected}
          className="group flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 px-6 py-3.5 font-semibold text-white transition-all hover:scale-[1.02] hover:shadow-lg hover:shadow-cyan-500/30 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100"
        >
          {t.welcome.continue}
        </button>
      </div>
    </div>
  );
}
