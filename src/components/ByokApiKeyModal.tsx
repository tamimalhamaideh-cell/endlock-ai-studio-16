import { useEffect, useRef, useState } from 'react';
import { Check, Eye, EyeOff, KeyRound, ShieldCheck, Trash2, X, Zap } from 'lucide-react';
import {
  clearStoredByokConfig,
  getStoredByokConfig,
  getStoredByokKey,
  getStoredByokProvider,
  setStoredByokConfig,
  type ByokProvider,
} from '@/services/aiService';

interface ByokApiKeyModalProps {
  open: boolean;
  onClose: () => void;
}

interface ProviderOption {
  id: ByokProvider;
  name: string;
  modelSummary: string;
  placeholder: string;
  helperText: string;
}

const PROVIDER_OPTIONS: ProviderOption[] = [
  {
    id: 'gemini',
    name: 'Google Gemini',
    modelSummary: 'gemini-4-hydrogen (automatic fallback to gemini-2.5-flash)',
    placeholder: 'AIza...',
    helperText: 'Free key from Google AI Studio. Calls Gemini directly from your browser.',
  },
  {
    id: 'groq',
    name: 'Groq',
    modelSummary: 'llama-3.3-70b-versatile — 1,000 free req/day',
    placeholder: 'gsk_...',
    helperText: 'Ultra-fast free inference from console.groq.com.',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    modelSummary: 'qwen/qwen3-coder:free',
    placeholder: 'sk-or-...',
    helperText: 'Free Qwen3 Coder access via openrouter.ai.',
  },
];

export function ByokApiKeyModal({ open, onClose }: ByokApiKeyModalProps) {
  const [selectedProvider, setSelectedProvider] = useState<ByokProvider>('gemini');
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);
  const [isActive, setIsActive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const savedConfig = getStoredByokConfig();
    setSelectedProvider(savedConfig?.provider ?? getStoredByokProvider());
    setApiKey(savedConfig?.apiKey ?? getStoredByokKey());
    setIsActive(Boolean(savedConfig));
    setShowKey(false);
    setErrorMsg('');
    setSavedNotice(false);
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 60);
    return () => clearTimeout(timer);
  }, [open]);

  if (!open) return null;

  const activeOption =
    PROVIDER_OPTIONS.find(opt => opt.id === selectedProvider) ?? PROVIDER_OPTIONS[0];

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = apiKey.trim();
    if (!trimmed) {
      setErrorMsg('Paste an API key to save, or click Clear Key to use the built-in zero-key relay.');
      return;
    }
    setErrorMsg('');
    try {
      setStoredByokConfig(selectedProvider, trimmed);
      setIsActive(true);
      setSavedNotice(true);
      setTimeout(() => {
        setSavedNotice(false);
        onClose();
      }, 650);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save API key.');
    }
  };

  const handleClearKey = () => {
    clearStoredByokConfig();
    setApiKey('');
    setIsActive(false);
    setErrorMsg('');
    setSavedNotice(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-2xl shadow-indigo-500/15 sm:p-7">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          aria-label="Close"
        >
          <X size={18} />
        </button>

        {/* Modal Header */}
        <div className="mb-4 flex items-center gap-3 pr-6">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 shadow-md shadow-indigo-500/20">
            <KeyRound size={18} className="text-white" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Optional: Use Your Own Free API Key (Choose 1)
            </h2>
            <p className="text-xs text-slate-500">
              No key is required to use the app — built-in zero-key builds work out of the box.
            </p>
          </div>
        </div>

        {/* Zero-key default notice */}
        <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-emerald-200/90 bg-emerald-50/70 px-3.5 py-2.5 text-[11px] leading-relaxed text-emerald-800">
          <Zap size={14} className="mt-0.5 shrink-0 text-emerald-600" fill="currentColor" />
          <span>
            {isActive ? (
              <>
                <strong>Direct Browser Mode Active:</strong> Builds route straight from your browser to{' '}
                <strong>{activeOption.name}</strong>. Click <strong>Clear Key</strong> anytime to return to the zero-key <code className="text-emerald-950">/api/chat</code> relay.
              </>
            ) : (
              <>
                <strong>Default Zero-Key Mode Active:</strong> You never need an API key. Power users can optionally paste 1 personal free key below for direct browser requests.
              </>
            )}
          </span>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          {/* Radio/Tab Provider Selector */}
          <div>
            <span className="mb-2 block text-xs font-semibold text-slate-700">
              Select 1 Provider
            </span>
            <div className="space-y-2" role="radiogroup" aria-label="Optional API Key Provider">
              {PROVIDER_OPTIONS.map(option => {
                const selected = option.id === selectedProvider;
                return (
                  <label
                    key={option.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-2.5 transition-all ${
                      selected
                        ? 'border-indigo-500 bg-indigo-50/50 ring-1 ring-indigo-500/30'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-slate-300 hover:bg-white'
                    }`}
                  >
                    <input
                      type="radio"
                      name="byok-provider"
                      value={option.id}
                      checked={selected}
                      onChange={() => {
                        setSelectedProvider(option.id);
                        if (errorMsg) setErrorMsg('');
                        setSavedNotice(false);
                      }}
                      className="mt-0.5 h-4 w-4 accent-indigo-600"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="text-xs font-bold text-slate-900">{option.name}</span>
                        <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-semibold text-indigo-700 ring-1 ring-indigo-200/70">
                          {option.modelSummary}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">{option.helperText}</p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {/* API Key Input */}
          <div>
            <label
              htmlFor="endlock-byok-key-input"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              {activeOption.name} API Key
            </label>
            <div className="relative">
              <input
                ref={inputRef}
                id="endlock-byok-key-input"
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={e => {
                  setApiKey(e.target.value);
                  if (errorMsg) setErrorMsg('');
                  setSavedNotice(false);
                }}
                placeholder={`Paste your ${activeOption.name} key (${activeOption.placeholder})`}
                autoComplete="off"
                spellCheck={false}
                className="w-full rounded-xl border border-[#E2E8F0] bg-slate-50/60 py-2.5 pl-3.5 pr-10 text-xs text-slate-900 placeholder-slate-400 transition-colors focus:border-indigo-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
              />
              <button
                type="button"
                onClick={() => setShowKey(s => !s)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
              >
                {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
            {errorMsg && <p className="mt-1.5 text-xs font-medium text-red-600">{errorMsg}</p>}
            <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-500">
              <ShieldCheck size={12} className="shrink-0 text-emerald-600" />
              Stored strictly in your browser&apos;s localStorage (<code className="text-slate-700">endlock_byok_provider</code>,{' '}
              <code className="text-slate-700">endlock_byok_key</code>) — never sent to our backend.
            </p>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-xs font-semibold text-white shadow-md shadow-indigo-500/20 transition-all hover:shadow-lg hover:shadow-indigo-500/30"
            >
              {savedNotice ? <Check size={14} /> : <KeyRound size={14} />}
              <span>{savedNotice ? 'Saved to Browser' : 'Save Key'}</span>
            </button>
            <button
              type="button"
              onClick={handleClearKey}
              disabled={!apiKey && !isActive}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
            >
              <Trash2 size={13} />
              <span>Clear Key</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
