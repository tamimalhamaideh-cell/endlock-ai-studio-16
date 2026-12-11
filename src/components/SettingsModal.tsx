import { useState, useEffect } from 'react';
import {
  X,
  Zap,
  Globe,
  Infinity as InfinityIcon,
  Mail,
  Check,
  Trash2,
} from 'lucide-react';
import { useLanguage, LANGUAGES } from '@/i18n/LanguageContext';
import {
  clearStoredUserEmail,
  getStoredByokConfig,
  getStoredUserEmail,
  isValidUserEmail,
  setStoredUserEmail,
} from '@/services/aiService';
import {
  WELCOME_BUILD_CREDITS,
  formatCredits,
  getStoredBuildCredits,
} from '@/utils/buildCredits';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  onOpenRewardModal?: () => void;
}

export function SettingsModal({ open, onClose, onOpenRewardModal }: SettingsModalProps) {
  const { t, language, setLanguage } = useLanguage();
  const [emailInput, setEmailInput] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);
  const [emailError, setEmailError] = useState('');
  const [buildCredits, setBuildCredits] = useState(() => getStoredBuildCredits());
  const [hasByok, setHasByok] = useState(() => Boolean(getStoredByokConfig()));

  useEffect(() => {
    if (!open) return;
    const currentEmail = getStoredUserEmail();
    setEmailInput(currentEmail);
    setSavedNotice(false);
    setEmailError('');
    setBuildCredits(getStoredBuildCredits());
    setHasByok(Boolean(getStoredByokConfig()));
  }, [open]);

  if (!open) return null;

  const handleSaveEmail = async () => {
    const normalized = emailInput.trim().toLowerCase();
    if (!isValidUserEmail(normalized)) {
      setEmailError(t.emailGate.invalidEmail);
      return;
    }
    setEmailError('');
    const saved = setStoredUserEmail(normalized);
    setEmailInput(saved);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleClearEmail = () => {
    clearStoredUserEmail();
    setEmailInput('');
    setSavedNotice(false);
    setEmailError('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-2xl shadow-indigo-500/10 sm:p-7">
        <button
          onClick={onClose}
          className="absolute end-4 top-4 rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          aria-label="Close"
        >
          <X size={18} />
        </button>

        {/* Header */}
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 shadow-md shadow-indigo-500/20">
            <Zap size={18} className="text-white" fill="currentColor" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">{t.settings.aiConfig}</h2>
            <p className="text-xs text-slate-500">{t.settings.zeroKeys}</p>
          </div>
        </div>

        {/* Kilo AI Gateway Status Card */}
        <div className="mb-4 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3">
          <InfinityIcon size={18} className="mt-0.5 shrink-0 text-emerald-600" />
          <div className="flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-emerald-800">
                {t.settings.kiloActive}
              </p>
              {hasByok ? (
                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-indigo-700 ring-1 ring-indigo-200">
                  {t.credits.byokFreeUnlimited}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenRewardModal?.();
                  }}
                  className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold tabular-nums text-emerald-700 ring-1 ring-emerald-200 transition-colors hover:bg-emerald-100"
                >
                  {formatCredits(buildCredits)} {t.credits.freeBuildsLabel} • +3.0
                </button>
              )}
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-emerald-700/90">
              {t.emailGate.perksNote.replace('{amount}', formatCredits(WELCOME_BUILD_CREDITS))}
            </p>
          </div>
        </div>

        {/* Unlocked Email Card */}
        <div className="mb-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
          <label
            htmlFor="settings-user-email"
            className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-800"
          >
            <Mail size={13} className="text-indigo-600" />
            {t.settings.builderEmailTitle}
          </label>
          <p className="mb-2.5 text-[11px] leading-relaxed text-slate-500">
            {t.settings.builderEmailDesc}
          </p>

          <div className="flex items-center gap-1.5">
            <input
              id="settings-user-email"
              type="email"
              value={emailInput}
              onChange={e => {
                setEmailInput(e.target.value);
                setSavedNotice(false);
                if (emailError) setEmailError('');
              }}
              placeholder={t.emailGate.emailPlaceholder}
              className="flex-1 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
            />
            <button
              type="button"
              onClick={handleSaveEmail}
              className="flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700"
            >
              {savedNotice ? <Check size={13} /> : null}
              {savedNotice ? t.settings.saved : t.settings.save}
            </button>
            {emailInput && (
              <button
                type="button"
                onClick={handleClearEmail}
                title="Clear saved email"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-slate-500 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
          {emailError && (
            <p className="mt-2 text-[11px] font-medium text-red-600">{emailError}</p>
          )}
        </div>

        {/* Language switcher */}
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <Globe size={13} className="text-cyan-600" />
                {t.settings.language}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">{t.settings.changeLanguage}</p>
            </div>
            <select
              value={language}
              onChange={e => setLanguage(e.target.value as typeof language)}
              className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-400 focus:outline-none"
            >
              {LANGUAGES.map(l => (
                <option key={l.code} value={l.code}>
                  {l.flagEmoji} {l.nativeLabel} ({l.flag})
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          onClick={onClose}
          className="mt-5 flex w-full items-center justify-center rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-3 text-xs font-semibold text-white shadow-md shadow-indigo-500/20 transition-all hover:shadow-lg hover:shadow-indigo-500/30"
        >
          {t.settings.gotIt}
        </button>
      </div>
    </div>
  );
}
