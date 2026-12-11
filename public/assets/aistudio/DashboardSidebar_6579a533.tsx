import { FolderClock, Sparkles, Settings, Loader2, Lightbulb, Gamepad2, Smartphone, ArrowLeft, Check, AlertCircle, Loader, Globe, Coins, FilePlus, Infinity as InfinityIcon } from 'lucide-react';
import type { CreationType, TabId } from '@/types';
import { useLanguage, LANGUAGES } from '@/i18n/LanguageContext';
import { useState, useRef, useEffect } from 'react';
import { LiveProgressCard } from '@/components/LiveProgressCard';

interface Props {
  creationType: CreationType; activeTab: TabId; onTabChange: (t: TabId) => void;
  onGenerate: (p: string) => void; loading: boolean; onOpenSettings: () => void;
  onBackToLanding: () => void; prompt: string; onPromptChange: (p: string) => void;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error'; projectCount: number;
  credits: number; costPerGeneration: number; onOutOfCredits: () => void;
  hasGenerated: boolean; onNewGame: () => void; liveCode: string;
}

export function DashboardSidebar({ creationType, activeTab, onTabChange, onGenerate, loading, onOpenSettings, onBackToLanding, prompt, onPromptChange, saveStatus, projectCount, credits, costPerGeneration, onOutOfCredits, hasGenerated, onNewGame, liveCode }: Props) {
  const { t, language, setLanguage } = useLanguage();
  const [langOpen, setLangOpen] = useState(false);
  const langRef = useRef<HTMLDivElement>(null);
  const isGame = creationType === 'game';
  useEffect(() => {
    if (!langOpen) return;
    const h = (e: MouseEvent) => { if (langRef.current && !langRef.current.contains(e.target as Node)) setLangOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [langOpen]);

  const currentLang = LANGUAGES.find(l => l.code === language) ?? LANGUAGES.at(0);
  const examples = isGame ? [t.examples.game1, t.examples.game2, t.examples.game3, t.examples.game4, t.examples.game5, t.examples.game6] : [t.examples.app1, t.examples.app2, t.examples.app3, t.examples.app4, t.examples.app5, t.examples.app6];
  const handleGenerate = () => { if (!prompt.trim() || loading) return; if (credits < costPerGeneration) { onOutOfCredits(); return; } onGenerate(prompt.trim()); };
  const tabs: { id: TabId; label: string; icon: typeof Lightbulb; badge?: number }[] = [
    { id: 'plan', label: t.sidebar.tabPlan, icon: Lightbulb },
    { id: 'build', label: t.sidebar.tabBuild, icon: Sparkles },
    { id: 'projects', label: t.sidebar.tabProjects, icon: FolderClock, badge: projectCount || undefined },
    { id: 'feed', label: isGame ? t.sidebar.tabArcadeFeed : t.sidebar.tabAppStoreFeed, icon: isGame ? Gamepad2 : Smartphone },
  ];
  return (
    <div className="flex h-full w-full flex-col bg-white">
      <div className="flex items-center gap-2.5 border-b border-[#E2E8F0] px-5 py-4">
        <button onClick={onBackToLanding} className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] text-slate-500 transition-colors hover:text-slate-900"><ArrowLeft size={16} /></button>
        <div className="flex-1"><h1 className="text-lg font-bold text-slate-900">Endlock <span className="text-indigo-600">AI</span></h1></div>
        <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-emerald-500 to-indigo-600 px-2.5 py-1 text-[10px] font-bold text-white shadow-sm">
          <InfinityIcon size={11} />
          100% Free • Unlimited Builds
        </span>
        <button onClick={onOutOfCredits} className="flex items-center gap-1.5 rounded-lg bg-[#F1F5F9] px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100"><Coins size={13} />{credits}</button>
      </div>
      <div className="flex gap-1.5 border-b border-[#E2E8F0] px-4 py-3">
        {tabs.map(tab => { const Icon = tab.icon; const act = activeTab === tab.id; return (
          <button key={tab.id} onClick={() => onTabChange(tab.id)} className={`relative flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-2.5 text-xs font-medium transition-colors ${act ? 'bg-cyan-500/10 text-cyan-700 ring-1 ring-cyan-500/30' : 'text-slate-500 hover:bg-slate-50'}`}>
            <Icon size={14} />{tab.label}
            {tab.badge ? <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-600 px-1 text-[9px] font-bold text-white">{tab.badge}</span> : null}
          </button>
        ); })}
      </div>
      <div className="flex-1 overflow-y-auto p-4">
        <LiveProgressCard loading={loading} code={liveCode} />
        <div className="mb-2 flex items-center justify-between">
          <label className="text-xs font-medium text-slate-500">{hasGenerated ? 'Edit Current Creation' : (isGame ? t.sidebar.describeGame : t.sidebar.describeApp)}</label>
          {hasGenerated && <button onClick={onNewGame} className="flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] text-slate-600 transition-colors hover:border-slate-300"><FilePlus size={11} /> New</button>}
        </div>
        <div className="rounded-xl bg-gradient-to-r from-indigo-100 via-violet-100 to-cyan-100 p-[1.5px] shadow-sm">
          <textarea value={prompt} onChange={e => onPromptChange(e.target.value)} rows={5} placeholder={hasGenerated ? 'Describe changes...' : (isGame ? t.sidebar.gamePlaceholder : t.sidebar.appPlaceholder)} className="w-full resize-none rounded-[calc(0.75rem-1.5px)] border-0 bg-white p-3 text-xs text-slate-900 placeholder-slate-400 focus:outline-none" />
        </div>
        <button onClick={handleGenerate} disabled={!prompt.trim() || loading} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-3 text-xs font-semibold text-white shadow-md shadow-indigo-500/25 transition-all hover:shadow-lg hover:shadow-indigo-500/30 disabled:opacity-40 disabled:shadow-none">{loading ? <><Loader2 size={14} className="animate-spin" />{t.sidebar.generating}</> : <><Sparkles size={14} />{hasGenerated ? 'Apply Edit' : t.sidebar.generate} ({costPerGeneration})</>}</button>
        {saveStatus === 'saving' && <div className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500"><Loader size={11} className="animate-spin" />{t.sidebar.savingProject}</div>}
        {saveStatus === 'saved' && <div className="mt-2 flex items-center gap-1.5 text-[11px] text-emerald-600"><Check size={11} />{t.sidebar.projectSaved}</div>}
        {saveStatus === 'error' && <div className="mt-2 flex items-center gap-1.5 text-[11px] text-red-500"><AlertCircle size={11} />{t.sidebar.saveFailed}</div>}
        {!hasGenerated && <div className="mt-5 space-y-1.5">{examples.map((ex, i) => <button key={i} onClick={() => onPromptChange(ex)} className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-left text-[11px] text-slate-500 transition-colors hover:border-indigo-200 hover:bg-indigo-50/50 hover:text-slate-700">{ex}</button>)}</div>}
      </div>
      <div className="flex items-center justify-between border-t border-[#E2E8F0] px-4 py-3">
        <div className="relative" ref={langRef}>
          <button onClick={() => setLangOpen(!langOpen)} className="flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-[11px] text-slate-600 transition-colors hover:border-slate-300"><Globe size={12} /><span>{currentLang?.flag}</span><span>{currentLang?.name}</span></button>
          {langOpen && <div className="absolute bottom-full left-0 z-50 mb-1 w-40 rounded-xl border border-[#E2E8F0] bg-white p-1 shadow-lg">{LANGUAGES.map(l => <button key={l.code} onClick={() => { setLanguage(l.code); setLangOpen(false); }} className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${language === l.code ? 'bg-cyan-500/10 text-cyan-700' : 'text-slate-500 hover:bg-slate-50'}`}><span>{l.flag}</span><span>{l.name}</span></button>)}</div>}
        </div>
        <button onClick={onOpenSettings} className="flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-[11px] text-slate-600 transition-colors hover:border-slate-300"><Settings size={12} /><span>{t.sidebar.settings}</span></button>
      </div>
    </div>
  );
}
