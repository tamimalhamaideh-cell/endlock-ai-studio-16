import { useRef, useEffect, useCallback, useState } from 'react';
import { Gamepad2, Smartphone, Loader2, Monitor, Rocket, Download, RotateCcw, AlertCircle, MonitorDown, Wrench } from 'lucide-react';
import type { CreationType } from '@/types';
import { useLanguage } from '@/i18n/LanguageContext';
import { repairGameError } from '@/services/aiService';

interface PreviewFrameProps {
  code: string;
  loading: boolean;
  hasGenerated: boolean;
  creationType: CreationType;
  onPublish: () => void;
  onRetry: () => void;
  hasError: boolean;
  prompt?: string;
  onOpenSummerExport: () => void;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50) || 'endlock-project';
}

// Bootstrap injected into the game HTML: reports runtime errors back to the app
const ERROR_HOOK = `<script>(function(){
  var report=function(msg){try{parent.postMessage({__gameError:true,message:String(msg).slice(0,500)},'*');}catch(e){}};
  window.onerror=function(m,s,l,c){report(m+' ('+(s||'')+':'+l+')');};
  window.addEventListener('unhandledrejection',function(e){report('Unhandled promise rejection: '+(e.reason&&e.reason.message||e.reason));});
})();</script>`;

// Only report errors from the first-load window; errors during normal gameplay
// after a fix attempt are ignored to avoid repair loops.
function injectErrorHook(code: string): string {
  if (code.includes('__gameError')) return code;
  if (code.includes('<head>')) return code.replace('<head>', '<head>' + ERROR_HOOK);
  return ERROR_HOOK + code;
}

export function PreviewFrame({ code, loading, hasGenerated, creationType, onPublish, onRetry, hasError, prompt, onOpenSummerExport }: PreviewFrameProps) {
  const { t } = useLanguage();
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const isGame = creationType === 'game';
  const [autoFixing, setAutoFixing] = useState(false);
  const [autoFixNote, setAutoFixNote] = useState('');
  const [fixedCode, setFixedCode] = useState<string | null>(null);
  const fixAttemptsRef = useRef(0);
  const codeRef = useRef('');

  const displayedCode = fixedCode ?? code;

  // Reset auto-fix state whenever a fresh code lands
  useEffect(() => {
    codeRef.current = code;
    if (fixedCode !== null) setFixedCode(null);
    fixAttemptsRef.current = 0;
    setAutoFixNote('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  useEffect(() => {
    if (displayedCode && iframeRef.current) {
      iframeRef.current.srcdoc = injectErrorHook(displayedCode);
    }
  }, [displayedCode]);

  // Auto-focus the preview iframe so keyboard controls work without clicking first
  useEffect(() => {
    if (displayedCode && !loading && iframeRef.current) {
      iframeRef.current.focus();
    }
  }, [displayedCode, loading]);

  // Self-healing: listen for runtime errors reported from the game iframe
  // and ask Pollinations to apply a fast patch fix (max 2 auto-retries).
  const handleRuntimeError = useCallback(async (message: string) => {
    if (autoFixing || fixAttemptsRef.current >= 2) return;
    const src = codeRef.current;
    if (!src) return;
    fixAttemptsRef.current += 1;
    setAutoFixing(true);
    setAutoFixNote(`Detected a runtime error — auto-fixing (attempt ${fixAttemptsRef.current} of 2)...`);
    const result = await repairGameError(src, message);
    if (result.code) {
      setFixedCode(result.code);
      codeRef.current = result.code;
      setAutoFixNote('Fixed! Your game was patched automatically.');
      setTimeout(() => setAutoFixNote(''), 5000);
    } else {
      setAutoFixNote('');
    }
    setAutoFixing(false);
  }, [autoFixing]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.data && (e.data as { __gameError?: boolean }).__gameError) {
        handleRuntimeError((e.data as { message?: string }).message || 'Unknown runtime error');
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [handleRuntimeError]);

  const handleDownload = () => {
    if (!displayedCode) return;
    const blob = new Blob([displayedCode], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slugify(isGame ? 'endlock-game' : 'endlock-app')}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="relative flex h-full w-full flex-col">
      {/* Browser chrome bar */}
      <div className="flex items-center gap-2 border-b border-[#E2E8F0] bg-white px-4 py-3">
        <div className="flex gap-1.5">
          <div className="h-3 w-3 rounded-full bg-red-400" />
          <div className="h-3 w-3 rounded-full bg-amber-400" />
          <div className="h-3 w-3 rounded-full bg-emerald-400" />
        </div>
        <div className="ml-3 flex items-center gap-2 text-xs text-slate-500">
          <Monitor size={14} />
          <span>{t.preview.localhostPreview}</span>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <div className="group relative">
            <button
              onClick={onOpenSummerExport}
              className="flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900"
            >
              <MonitorDown size={12} />
              <span className="hidden md:inline">Open in Summer Engine</span>
              <span className="md:hidden">Summer</span>
            </button>
            <span className="pointer-events-none absolute right-0 top-full z-30 mt-2 w-56 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[11px] leading-relaxed text-slate-600 opacity-0 shadow-xl transition-opacity duration-200 group-hover:opacity-100">
              Export to Summer Engine — free zero-key Godot 4 build prompt, offline AI setup and asset tools
            </span>
          </div>
          <span className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ${
            isGame ? 'bg-cyan-500/10 text-cyan-700' : 'bg-emerald-500/10 text-emerald-600'
          }`}>
            <span className={`h-1.5 w-1.5 rounded-full ${isGame ? 'bg-cyan-500' : 'bg-emerald-500'}`} />
            {isGame ? t.preview.liveGamePreview : t.preview.liveAppPreview}
          </span>
        </div>
      </div>

      {/* Auto-fix banner */}
      {(autoFixing || autoFixNote) && (
        <div className={`flex items-center gap-2 border-b px-4 py-2 text-xs ${
          autoFixing ? 'border-amber-200 bg-amber-50 text-amber-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'
        }`}>
          <Wrench size={13} className={autoFixing ? 'animate-pulse' : ''} />
          {autoFixNote}
        </div>
      )}

      {/* Preview area */}
      <div className="relative flex-1 overflow-hidden bg-[#F8FAFC]">
        {loading ? (
          <div className="flex h-full flex-col items-center justify-center gap-4">
            <div className="relative">
              <div className={`absolute inset-0 animate-ping rounded-full ${isGame ? 'bg-cyan-500/20' : 'bg-emerald-500/20'}`} />
              <div className={`relative flex h-20 w-20 items-center justify-center rounded-full ring-1 ${
                isGame
                  ? 'bg-gradient-to-br from-cyan-500/20 to-blue-500/20 ring-cyan-500/30'
                  : 'bg-gradient-to-br from-emerald-500/20 to-teal-500/20 ring-emerald-500/30'
              }`}>
                <Loader2 size={32} className={`animate-spin ${isGame ? 'text-cyan-400' : 'text-emerald-400'}`} />
              </div>
            </div>
            <p className="text-sm font-medium text-gray-400">
              {isGame ? t.preview.generatingGame : t.preview.generatingApp}
            </p>
            <p className="text-xs text-gray-600">{t.preview.mayTakeSeconds}</p>
          </div>
        ) : hasError ? (
          <div className="flex h-full flex-col items-center justify-center gap-6">
            <div className="relative">
              <div className="absolute inset-0 animate-pulse rounded-3xl blur-2xl bg-red-500/10" />
              <div className="relative flex h-20 w-20 items-center justify-center rounded-3xl border border-red-500/20 bg-red-500/5">
                <AlertCircle size={36} className="text-red-400/60" />
              </div>
            </div>
            <div className="text-center">
              <p className="text-lg font-semibold text-gray-400">{t.error.somethingWrong}</p>
              <p className="mt-1 text-sm text-gray-600">{t.preview.mayTakeSeconds}</p>
            </div>
            <button
              onClick={onRetry}
              className={`group flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white transition-all hover:scale-[1.03] ${
                isGame
                  ? 'bg-gradient-to-r from-cyan-500 to-blue-500 hover:shadow-lg hover:shadow-cyan-500/30'
                  : 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:shadow-lg hover:shadow-emerald-500/30'
              }`}
            >
              <RotateCcw size={16} className="transition-transform group-hover:rotate-180" />
              Retry
            </button>
          </div>
        ) : displayedCode ? (
          <iframe
            ref={iframeRef}
            title={isGame ? t.preview.liveGamePreview : t.preview.liveAppPreview}
            className="h-full w-full border-0 outline-none"
            tabIndex={0}
            sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-forms allow-popups allow-modals allow-presentation"
            srcDoc={displayedCode}
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-6">
            <div className="relative">
              <div className={`absolute inset-0 animate-pulse rounded-3xl blur-2xl ${isGame ? 'bg-cyan-500/5' : 'bg-emerald-500/5'}`} />
              <div className="relative flex h-24 w-24 items-center justify-center rounded-3xl border border-white/10 bg-white/5">
                {isGame ? <Gamepad2 size={40} className="text-gray-600" /> : <Smartphone size={40} className="text-gray-600" />}
              </div>
            </div>
            <div className="text-center">
              <p className="text-lg font-semibold text-gray-400">
                {hasGenerated
                  ? isGame ? t.preview.gameWillAppear : t.preview.appWillAppear
                  : isGame ? t.preview.liveGamePreview : t.preview.liveAppPreview}
              </p>
              <p className="mt-1 text-sm text-gray-600">
                {hasGenerated
                  ? isGame ? t.preview.describeGameToStart : t.preview.describeAppToStart
                  : isGame ? t.preview.describeGameLeft : t.preview.describeAppLeft}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Action bar — only shown after successful generation */}
      {hasGenerated && displayedCode && !loading && !hasError && (
        <div className="flex items-center justify-between gap-3 border-t border-[#E2E8F0] bg-white px-4 py-3">
          <p className="hidden text-xs text-slate-500 sm:block">
            {isGame ? t.preview.happyWithGame : t.preview.happyWithApp} {t.preview.shareOrSave}
          </p>
          <div className="ml-auto flex items-center gap-2">
            <button
              onClick={handleDownload}
              className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-sm font-medium text-slate-600 transition-all hover:border-slate-300 hover:text-slate-900"
            >
              <Download size={16} />
              <span className="hidden sm:inline">{t.preview.saveToDevice}</span>
              <span className="sm:hidden">{t.preview.save}</span>
            </button>
            <button
              onClick={onPublish}
              className="group flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-500/25 transition-all hover:scale-[1.03] hover:shadow-lg hover:shadow-indigo-500/30"
            >
              <Rocket size={16} className="transition-transform group-hover:translate-x-0.5" />
              {isGame ? t.preview.publishToArcade : t.preview.publishToAppStore}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
