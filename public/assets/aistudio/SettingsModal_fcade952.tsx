import { X, Zap, Globe, Infinity as InfinityIcon } from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageContext';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
}

export function SettingsModal({ open, onClose }: SettingsModalProps) {
  const { t } = useLanguage();

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="relative w-full max-w-md rounded-2xl border border-white/10 bg-[#0a0a12] p-8 shadow-2xl shadow-cyan-500/10">
        <button onClick={onClose} className="absolute right-4 top-4 text-gray-500 transition-colors hover:text-white" aria-label="Close">
          <X size={20} />
        </button>

        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500/20 to-blue-500/20 ring-1 ring-cyan-500/30">
            <Zap size={18} className="text-cyan-400" fill="currentColor" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">{t.settings.aiConfig}</h2>
            <p className="text-xs text-gray-500">100% Free — Zero Keys, Zero Sign-ups</p>
          </div>
        </div>

        <div className="mb-4 flex items-start gap-3 rounded-lg border border-emerald-500/15 bg-emerald-500/5 px-4 py-3.5">
          <InfinityIcon size={18} className="mt-0.5 shrink-0 text-emerald-400" />
          <div>
            <p className="text-sm font-medium text-emerald-300">Unlimited free builds</p>
            <p className="mt-1 text-xs leading-relaxed text-gray-400">
              Every game is generated in your browser using the free AI engine — no API key, no account, and nothing to configure. Just describe a game and play.
            </p>
          </div>
        </div>

        {/* Language switcher */}
        <div className="mt-4 rounded-lg border border-white/5 bg-white/[0.02] px-4 py-3">
          <p className="mb-1 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-gray-500">
            <Globe size={12} />
            {t.settings.language}
          </p>
          <p className="mb-3 text-xs text-gray-600">{t.settings.changeLanguage}</p>
          <LanguageSwitcher />
        </div>

        <button onClick={onClose} className="mt-6 flex w-full items-center justify-center rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 px-6 py-3 font-semibold text-white transition-all hover:scale-[1.02] hover:shadow-lg hover:shadow-cyan-500/30">
          {t.settings.gotIt}
        </button>
      </div>
    </div>
  );
}
