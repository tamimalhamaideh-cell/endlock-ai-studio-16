import { FolderClock, Sparkles, Settings, Gamepad2, Smartphone, ArrowLeft, Check, AlertCircle, Loader, FilePlus, Infinity as InfinityIcon, Send, Square, Plus, X, Mic, MicOff, FileCode2, Zap, Wrench, FileText, Tv, RotateCcw } from 'lucide-react';
import type { CreationType, TabId, ChatMessage, PlanMessage, PromptAttachment, BuildActivityEntry, BuildChecklistStep } from '@/types';
import { useLanguage } from '@/i18n/LanguageContext';
import { useState, useRef, useEffect } from 'react';
import { useVoiceInput } from '@/hooks/useVoiceInput';
import { PROMPT_ATTACHMENT_ACCEPT, readPromptFiles } from '@/utils/promptMedia';
import { LiveProgressCard } from '@/components/LiveProgressCard';
import { PlanMessageBody } from '@/components/PlanPromptActions';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import {
  WELCOME_BUILD_CREDITS,
  calculatePromptCost,
  formatCredits,
} from '@/utils/buildCredits';

export type SidebarMode = 'plan' | 'build';

interface Props {
  creationType: CreationType;
  activeTab: TabId;
  onTabChange: (t: TabId) => void;
  sidebarMode: SidebarMode;
  onSidebarModeChange: (mode: SidebarMode) => void;
  onGenerate: (p: string, attachments?: PromptAttachment[]) => void;
  onStopGeneration?: () => void;
  loading: boolean;
  onOpenSettings: () => void;
  onBackToLanding: () => void;
  prompt: string;
  onPromptChange: (p: string) => void;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  projectCount: number;
  publishedCount?: number;
  hasGenerated: boolean;
  onNewGame: () => void;
  liveCode: string;
  statusMessage?: string;
  chatMessages: ChatMessage[];
  planMessages: PlanMessage[];
  planLoading: boolean;
  onSendPlan: (p: string) => void;
  onStopPlan?: () => void;
  onRetryPlan?: () => void;
  onSendPlanPromptToBuilder: (prompt: string) => void;
  activeActivities?: BuildActivityEntry[];
  activeBuildSteps?: BuildChecklistStep[];
  onSelectCodeFile?: (filePath: string) => void;
  projectScopeKey?: string;
  buildCredits?: number;
  hasByokKey?: boolean;
  onOpenRewardModal?: () => void;
}

function ActivityLogList({
  activities,
  generatedFiles,
  onSelectCodeFile,
  isLive = false,
}: {
  activities?: BuildActivityEntry[];
  generatedFiles?: string[];
  onSelectCodeFile?: (filePath: string) => void;
  isLive?: boolean;
}) {
  const nonFileActivities = (activities || []).filter(a => a.kind !== 'file');
  const activityFiles = (activities || [])
    .filter((a): a is BuildActivityEntry & { filePath: string } => a.kind === 'file' && Boolean(a.filePath));

  const seenPaths = new Set<string>();
  const fileBadges: { filePath: string; label: string }[] = [];
  for (const act of activityFiles) {
    if (!seenPaths.has(act.filePath)) {
      seenPaths.add(act.filePath);
      fileBadges.push({ filePath: act.filePath, label: act.text || act.filePath });
    }
  }
  if (generatedFiles && generatedFiles.length > 0) {
    for (const fp of generatedFiles) {
      if (!seenPaths.has(fp)) {
        seenPaths.add(fp);
        fileBadges.push({ filePath: fp, label: fp });
      }
    }
  }

  if (nonFileActivities.length === 0 && fileBadges.length === 0) return null;

  return (
    <div className="space-y-1.5">
      {nonFileActivities.length > 0 && (
        <ul className="space-y-1">
          {nonFileActivities.map((item, idx) => {
            const isLastLive = isLive && idx === nonFileActivities.length - 1;
            return (
              <li
                key={item.id}
                className={`flex items-start gap-1.5 rounded-lg px-2 py-1 text-[11px] leading-snug ${
                  item.kind === 'error'
                    ? 'border border-amber-200 bg-amber-50/90 text-amber-800'
                    : item.kind === 'model'
                    ? 'bg-indigo-50/80 font-medium text-indigo-700'
                    : item.kind === 'heal'
                    ? 'bg-emerald-50/80 text-emerald-700'
                    : 'bg-white/90 text-slate-600'
                }`}
              >
                {item.kind === 'error' ? (
                  <AlertCircle size={12} className="mt-0.5 shrink-0 text-amber-600" />
                ) : item.kind === 'model' ? (
                  <Zap size={12} className="mt-0.5 shrink-0 text-indigo-600" />
                ) : item.kind === 'heal' ? (
                  <Wrench size={12} className="mt-0.5 shrink-0 text-emerald-600" />
                ) : isLastLive ? (
                  <Loader size={12} className="mt-0.5 shrink-0 animate-spin text-indigo-500" />
                ) : (
                  <Check size={12} className="mt-0.5 shrink-0 text-emerald-500" />
                )}
                <span className="min-w-0 flex-1 break-words">{item.text}</span>
              </li>
            );
          })}
        </ul>
      )}

      {fileBadges.length > 0 && (
        <div className="flex flex-wrap gap-1 pt-0.5">
          {fileBadges.map(badge => (
            <button
              key={badge.filePath}
              type="button"
              onClick={() => onSelectCodeFile?.(badge.filePath)}
              title={`Open ${badge.filePath} in Code view`}
              className="inline-flex items-center gap-1 rounded-md border border-indigo-200/80 bg-white px-2 py-0.5 text-[10px] font-semibold text-indigo-700 shadow-2xs transition-colors hover:border-indigo-400 hover:bg-indigo-50"
            >
              <FileText size={10} className="shrink-0 text-indigo-500" />
              <span className="max-w-[170px] truncate">{badge.filePath}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function DashboardSidebar({
  creationType,
  activeTab,
  onTabChange,
  sidebarMode,
  onSidebarModeChange,
  onGenerate,
  onStopGeneration,
  loading,
  onOpenSettings,
  onBackToLanding,
  prompt,
  onPromptChange,
  saveStatus,
  projectCount,
  publishedCount = 0,
  hasGenerated,
  onNewGame,
  liveCode,
  statusMessage,
  chatMessages,
  planMessages,
  planLoading,
  onSendPlan,
  onStopPlan,
  onRetryPlan,
  onSendPlanPromptToBuilder,
  activeActivities,
  activeBuildSteps,
  onSelectCodeFile,
  projectScopeKey,
  buildCredits = WELCOME_BUILD_CREDITS,
  hasByokKey = false,
  onOpenRewardModal,
}: Props) {
  const { t } = useLanguage();
  const [planInput, setPlanInput] = useState('');
  const [attachments, setAttachments] = useState<PromptAttachment[]>([]);
  const [attachError, setAttachError] = useState('');
  const chatEndRef = useRef<HTMLDivElement>(null);
  const planEndRef = useRef<HTMLDivElement>(null);
  const attachInputRef = useRef<HTMLInputElement>(null);
  const promptRef = useRef(prompt);
  promptRef.current = prompt;
  const planInputRef = useRef(planInput);
  planInputRef.current = planInput;
  const sidebarModeRef = useRef(sidebarMode);
  sidebarModeRef.current = sidebarMode;
  const isGame = creationType === 'game';

  const {
    isRecording,
    voiceLang,
    interimText,
    voiceError,
    toggleRecording,
    toggleLanguage,
    stopRecording,
  } = useVoiceInput({
    onTranscript: (spoken) => {
      if (sidebarModeRef.current === 'plan') {
        const current = planInputRef.current;
        setPlanInput(current.trim() ? `${current.trim()} ${spoken}` : spoken);
      } else {
        const current = promptRef.current;
        onPromptChange(current.trim() ? `${current.trim()} ${spoken}` : spoken);
      }
    },
  });

  const buildStepsSignature = activeBuildSteps?.map(s => s.status).join(',') || '';
  useEffect(() => {
    if (sidebarMode === 'build') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [sidebarMode, chatMessages.length, loading, statusMessage, activeActivities?.length, buildStepsSignature]);

  useEffect(() => {
    if (sidebarMode === 'plan') {
      planEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [sidebarMode, planMessages.length, planLoading]);

  useEffect(() => {
    setPlanInput('');
  }, [projectScopeKey]);

  const handleAttachChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setAttachError('');
    const { attachments: parsed, error } = await readPromptFiles(files);
    e.target.value = '';
    if (error) setAttachError(error);
    if (parsed.length > 0) {
      setAttachments(prev => [...prev, ...parsed].slice(0, 6));
    }
  };

  const handleRemoveAttachment = (id: string) => {
    setAttachments(prev => prev.filter(a => a.id !== id));
  };

  const canSend = Boolean((prompt.trim() || attachments.length > 0) && !loading);
  const canSendPlan = Boolean(planInput.trim() && !planLoading);
  const buildCost = calculatePromptCost(prompt, { mode: 'build', hasByokKey });
  const planCost = calculatePromptCost(planInput, { mode: 'plan', hasByokKey });

  const handleGenerate = () => {
    if (loading || !canSend) return;
    if (isRecording) stopRecording();
    const finalPrompt =
      prompt.trim() ||
      (hasGenerated
        ? 'Apply changes using the attached reference file(s)'
        : 'Build a complete app or game inspired by the attached reference file(s)');
    const toSend = attachments.length > 0 ? [...attachments] : undefined;
    setAttachments([]);
    setAttachError('');
    onGenerate(finalPrompt, toSend);
  };

  const handleSubmitPlan = (overrideText?: string) => {
    if (planLoading) return;
    const text = (overrideText ?? planInput).trim();
    if (!text) return;
    if (isRecording) stopRecording();
    if (!overrideText) setPlanInput('');
    onSendPlan(text);
  };

  const starters = isGame
    ? [
        t.sidebar.quickStarter1,
        t.sidebar.quickStarter2,
        t.sidebar.quickStarter3,
      ]
    : [t.plan.starterApp1, t.plan.starterApp2, t.plan.starterApp3];

  const hasPlanError =
    planMessages.length > 0 && Boolean(planMessages[planMessages.length - 1]?.isError);

  const tabs: { id: TabId; label: string; icon: typeof FolderClock; badge?: number }[] = [
    { id: 'projects', label: t.sidebar.tabProjects, icon: FolderClock, badge: projectCount || undefined },
    { id: 'channel', label: t.sidebar.tabChannel, icon: Tv, badge: publishedCount || undefined },
    { id: 'play', label: t.sidebar.tabPlay, icon: Gamepad2, badge: publishedCount || undefined },
    { id: 'feed', label: isGame ? t.sidebar.tabArcadeFeed : t.sidebar.tabAppStoreFeed, icon: isGame ? Gamepad2 : Smartphone },
  ];

  return (
    <div className="flex h-full w-full flex-col bg-white">
      {/* Sidebar Header with Inside-Builder Plan <-> Build Toggle */}
      <div className="border-b border-slate-200/90 bg-white/95 px-4 py-3.5 backdrop-blur-sm">
        <div className="flex items-center gap-2.5">
          <button
            onClick={onBackToLanding}
            title={t.sidebar.backHome}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-sky-200/90 bg-sky-50/75 text-sky-700 shadow-2xs transition-all hover:border-sky-300 hover:bg-sky-100 hover:text-sky-900 active:scale-[0.96]"
          >
            <ArrowLeft size={15} />
          </button>
          <div className="flex-1">
            <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
              Endlock <span className="bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent">AI</span>
            </h1>
          </div>
          {hasByokKey ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-emerald-500 via-teal-500 to-indigo-600 px-2.5 py-1 text-[10px] font-bold text-white shadow-sm">
              <InfinityIcon size={11} />
              {t.credits.byokFreeShort}
            </span>
          ) : (
            <button
              type="button"
              onClick={onOpenRewardModal}
              title={t.credits.getMoreTitle.replace('{amount}', '3.0')}
              className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-emerald-500 via-teal-500 to-indigo-600 px-2.5 py-1 text-[10px] font-bold tabular-nums text-white shadow-sm transition-all hover:brightness-105"
            >
              <Sparkles size={11} />
              {formatCredits(buildCredits)} {t.credits.freeBuildsLabel}
            </button>
          )}
        </div>

        {/* Plan | Build Mode Switcher inside active project sidebar header */}
        <div
          className="mt-3 grid grid-cols-2 gap-1 rounded-xl border border-slate-200/90 bg-slate-100/80 p-1"
          role="tablist"
          aria-label="Builder mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={sidebarMode === 'plan'}
            onClick={() => onSidebarModeChange('plan')}
            className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
              sidebarMode === 'plan'
                ? 'bg-white text-amber-700 shadow-xs ring-1 ring-amber-400/40'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>{t.sidebar.tabPlanPill}</span>
            {planMessages.length > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                  sidebarMode === 'plan'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-slate-200/80 text-slate-600'
                }`}
              >
                {planMessages.length}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={sidebarMode === 'build'}
            onClick={() => onSidebarModeChange('build')}
            className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
              sidebarMode === 'build'
                ? 'bg-white text-indigo-700 shadow-xs ring-1 ring-indigo-400/40'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>{t.sidebar.tabBuildPill}</span>
            {chatMessages.length > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                  sidebarMode === 'build'
                    ? 'bg-indigo-100 text-indigo-800'
                    : 'bg-slate-200/80 text-slate-600'
                }`}
              >
                {chatMessages.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Workspace Navigation Tabs (Projects / Your Channel / Showcase) */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200/80 bg-slate-50/50 px-3 py-2">
        {tabs.map(tab => {
          const Icon = tab.icon;
          const act = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => onTabChange(tab.id)}
              className={`relative flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-all duration-200 ${
                act
                  ? 'bg-white text-cyan-700 shadow-xs ring-1 ring-cyan-500/30'
                  : 'text-slate-500 hover:bg-white/70 hover:text-slate-900'
              }`}
            >
              <Icon size={13} />
              <span>{tab.label}</span>
              {tab.badge ? (
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-600 px-1 text-[9px] font-bold tabular-nums text-white">
                  {tab.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Conversational Feed (Plan Mode OR Build Mode, strictly isolated per project) */}
      {sidebarMode === 'plan' ? (
        <>
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {planMessages.length === 0 && !planLoading && (
              <div className="space-y-3">
                <div className="rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50/70 via-white to-indigo-50/40 p-4 text-xs leading-relaxed text-slate-600 shadow-xs">
                  <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-amber-700">
                    <span>{t.sidebar.planWelcomeTitle}</span>
                  </div>
                  <p>
                    {hasGenerated
                      ? t.sidebar.planWelcomeExisting
                      : t.sidebar.planWelcomeNew}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <p className="px-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {t.sidebar.planQuickStarters}
                  </p>
                  {starters.map(starter => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => handleSubmitPlan(starter)}
                      className="block w-full rounded-xl border border-slate-200/90 bg-white px-3 py-2 text-start text-[11px] font-medium text-slate-700 transition-colors hover:border-amber-300 hover:bg-amber-50/40 hover:text-slate-900"
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {planMessages.map(msg =>
              msg.role === 'user' ? (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[88%] rounded-2xl rounded-br-md bg-gradient-to-r from-amber-500 to-orange-500 px-3.5 py-2.5 text-xs leading-relaxed text-white shadow-sm">
                    <div className="whitespace-pre-wrap">{msg.text}</div>
                  </div>
                </div>
              ) : (
                <div
                  key={msg.id}
                  className={`rounded-2xl rounded-bl-md border p-3.5 text-xs leading-relaxed ${
                    msg.isError
                      ? 'border-red-200 bg-red-50/80 text-red-700'
                      : 'border-[#E2E8F0] bg-[#F8FAFC] text-slate-700'
                  }`}
                >
                  <div
                    className={`mb-2 flex items-center gap-1.5 text-[11px] font-semibold ${
                      msg.isError ? 'text-red-600' : 'text-amber-700'
                    }`}
                  >
                    {msg.isError ? <AlertCircle size={12} /> : <Sparkles size={12} />}
                    {msg.isError ? 'Heads up' : 'Endlock Co-Builder • Plan'}
                  </div>
                  {msg.isError ? (
                    <div className="whitespace-pre-wrap">{msg.text}</div>
                  ) : (
                    <PlanMessageBody
                      messageText={msg.text}
                      onSendToBuilder={onSendPlanPromptToBuilder}
                      builderBusy={loading}
                    />
                  )}
                </div>
              )
            )}

            {planLoading && (
              <div className="flex items-center gap-2 rounded-2xl border border-amber-200/80 bg-amber-50/50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
                <Loader size={13} className="animate-spin text-amber-600" />
                <span>{t.sidebar.planThinking}</span>
              </div>
            )}

            {hasPlanError && !planLoading && onRetryPlan && (
              <div>
                <button
                  type="button"
                  onClick={onRetryPlan}
                  className="inline-flex items-center gap-1.5 rounded-full border border-sky-200/90 bg-sky-50/80 px-3.5 py-1.5 text-xs font-semibold text-sky-700 shadow-2xs transition-all hover:-translate-y-0.5 hover:border-sky-300 hover:bg-sky-100 active:scale-[0.98]"
                >
                  <RotateCcw size={12} />
                  {t.sidebar.retryPlan}
                </button>
              </div>
            )}
            <div ref={planEndRef} />
          </div>

          {/* Plan Composer */}
          <div className="shrink-0 border-t border-[#E2E8F0] bg-white p-3.5">
            <div className="rounded-xl bg-gradient-to-r from-amber-200/70 via-orange-200/60 to-indigo-200/70 p-[1.5px] shadow-sm">
              <div className="rounded-[calc(0.75rem-1.5px)] bg-white">
                <textarea
                  value={planInput}
                  onChange={e => setPlanInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      if (!planLoading) handleSubmitPlan();
                    }
                  }}
                  rows={3}
                  dir={voiceLang === 'ar-SA' && !planInput ? 'rtl' : 'auto'}
                  placeholder={t.sidebar.planPlaceholder}
                  className="w-full resize-none rounded-[calc(0.75rem-1.5px)] border-0 bg-transparent p-3 text-xs text-slate-900 placeholder-slate-400 focus:outline-none"
                />
              </div>
            </div>

            {(isRecording || voiceError) && (
              <div className="mt-1.5 flex items-center justify-between gap-2 px-0.5 text-[11px]">
                {isRecording ? (
                  <span className="flex items-center gap-1.5 font-medium text-red-600">
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-red-600" />
                    </span>
                    <span className="truncate">
                      {interimText
                        ? interimText
                        : voiceLang === 'ar-SA'
                        ? 'Listening (العربية)...'
                        : 'Listening (EN)...'}
                    </span>
                  </span>
                ) : (
                  <span className="font-medium text-amber-600">{voiceError}</span>
                )}
              </div>
            )}

            <div className="mt-2.5 flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleLanguage}
                disabled={planLoading}
                title="Switch voice recognition language (English / Arabic)"
                className="flex h-9 shrink-0 items-center justify-center rounded-full border border-sky-200/90 bg-sky-50/75 px-3 text-[10px] font-bold text-sky-700 shadow-2xs transition-all hover:border-sky-300 hover:bg-sky-100 hover:text-sky-900 active:scale-[0.96] disabled:opacity-40"
              >
                {voiceLang === 'ar-SA' ? 'AR' : 'EN'}
              </button>

              <button
                type="button"
                onClick={toggleRecording}
                disabled={planLoading}
                title={isRecording ? 'Stop voice input' : 'Speak plan idea (EN / AR)'}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border shadow-2xs transition-all active:scale-[0.96] disabled:opacity-40 ${
                  isRecording
                    ? 'border-red-300 bg-red-50 text-red-600 shadow-xs'
                    : 'border-sky-200/90 bg-sky-50/75 text-sky-700 hover:border-sky-300 hover:bg-sky-100 hover:text-sky-900'
                }`}
              >
                {isRecording ? <MicOff size={14} /> : <Mic size={14} />}
              </button>

              {planLoading ? (
                <button
                  type="button"
                  onClick={() => onStopPlan?.()}
                  className="flex h-9 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-900 px-4 text-xs font-semibold text-white shadow-sm transition-all hover:bg-slate-800 active:scale-[0.98]"
                >
                  <Square size={12} className="fill-current" />
                  {t.sidebar.stop}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleSubmitPlan()}
                  disabled={!canSendPlan}
                  title={planCost.tierHint}
                  className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 px-4 text-xs font-semibold text-white shadow-md shadow-indigo-500/25 transition-all duration-150 hover:-translate-y-0.5 hover:brightness-110 hover:shadow-lg active:translate-y-0 active:scale-[0.98] disabled:opacity-40 disabled:hover:translate-y-0 disabled:shadow-none"
                >
                  <Send size={13} />
                  <span>{t.sidebar.brainstorm}</span>
                  <span className="rounded-full bg-emerald-400/25 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-emerald-50 ring-1 ring-emerald-300/40">
                    {t.credits.freeZero}
                  </span>
                </button>
              )}
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {chatMessages.length === 0 && !loading && (
              <div className="rounded-2xl border border-slate-200/90 bg-gradient-to-br from-slate-50 to-indigo-50/40 p-4 text-xs leading-relaxed text-slate-600 shadow-xs">
                <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-indigo-600">
                  <Sparkles size={12} />
                  Endlock AI Co-Builder
                </div>
                <p>
                  {t.sidebar.buildWelcome}
                </p>
              </div>
            )}

            {chatMessages.map(msg =>
              msg.role === 'user' ? (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[88%] space-y-2 rounded-2xl rounded-br-md bg-gradient-to-r from-indigo-600 to-violet-600 px-3.5 py-2.5 text-xs leading-relaxed text-white shadow-sm">
                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {msg.attachments.map(att => (
                          <div
                            key={att.id}
                            className="flex items-center gap-1 rounded-lg bg-white/15 px-2 py-1 text-[10px] font-medium text-white"
                          >
                            {att.kind === 'image' && att.dataUrl ? (
                              <img
                                src={att.dataUrl}
                                alt={att.name}
                                className="h-4 w-4 rounded object-cover"
                              />
                            ) : (
                              <FileCode2 size={11} />
                            )}
                            <span className="max-w-[110px] truncate">{att.name}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="whitespace-pre-wrap">{msg.text}</div>
                  </div>
                </div>
              ) : (
                <div
                  key={msg.id}
                  className={`rounded-2xl rounded-bl-md border p-3.5 text-xs leading-relaxed ${
                    msg.isError
                      ? 'border-red-200 bg-red-50/80 text-red-700'
                      : 'border-[#E2E8F0] bg-[#F8FAFC] text-slate-700'
                  }`}
                >
                  <div
                    className={`mb-2 flex items-center gap-1.5 text-[11px] font-semibold ${
                      msg.isError ? 'text-red-600' : 'text-indigo-600'
                    }`}
                  >
                    {msg.isError ? <AlertCircle size={12} /> : <Sparkles size={12} />}
                    {msg.isError ? 'Heads up' : 'Endlock AI'}
                  </div>
                  {msg.buildSteps && msg.buildSteps.length > 0 ? (
                    <div className="mb-2.5">
                      <LiveProgressCard
                        steps={msg.buildSteps}
                        loading={false}
                        activities={msg.activities}
                        generatedFiles={msg.generatedFiles}
                        buildDurationMs={msg.buildDurationMs}
                        isError={msg.isError}
                        onSelectCodeFile={onSelectCodeFile}
                      />
                    </div>
                  ) : (
                    ((msg.activities && msg.activities.length > 0) ||
                      (msg.generatedFiles && msg.generatedFiles.length > 0)) && (
                      <div className="mb-2.5 border-b border-slate-200/70 pb-2.5">
                        <ActivityLogList
                          activities={msg.activities}
                          generatedFiles={msg.generatedFiles}
                          onSelectCodeFile={onSelectCodeFile}
                        />
                      </div>
                    )
                  )}
                  <div className="whitespace-pre-wrap">{msg.text}</div>
                </div>
              )
            )}

            {loading && (
              <LiveProgressCard
                steps={activeBuildSteps ?? []}
                loading
                code={liveCode}
                statusMessage={statusMessage}
                activities={activeActivities}
                onSelectCodeFile={onSelectCodeFile}
              />
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Bottom Chat Composer */}
          <div className="shrink-0 border-t border-[#E2E8F0] bg-white p-3.5">
            {(hasGenerated || saveStatus !== 'idle') && (
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[11px]">
                  {saveStatus === 'saving' && (
                    <span className="flex items-center gap-1 text-slate-500">
                      <Loader size={11} className="animate-spin" />
                      {t.sidebar.savingProject}
                    </span>
                  )}
                  {saveStatus === 'saved' && (
                    <span className="flex items-center gap-1 text-emerald-600">
                      <Check size={11} />
                      {t.sidebar.projectSaved}
                    </span>
                  )}
                  {saveStatus === 'error' && (
                    <span className="flex items-center gap-1 text-red-500">
                      <AlertCircle size={11} />
                      {t.sidebar.saveFailed}
                    </span>
                  )}
                </div>
                {hasGenerated && (
                  <button
                    onClick={onNewGame}
                    className="flex items-center gap-1 rounded-full border border-sky-200/90 bg-sky-50/80 px-2.5 py-1 text-[11px] font-semibold text-sky-700 transition-all hover:border-sky-300 hover:bg-sky-100 hover:text-sky-900 active:scale-[0.97]"
                  >
                    <FilePlus size={11} />
                    {t.sidebar.newBtn}
                  </button>
                )}
              </div>
            )}

            <div className="rounded-xl bg-gradient-to-r from-indigo-100 via-violet-100 to-cyan-100 p-[1.5px] shadow-sm">
              <div className="rounded-[calc(0.75rem-1.5px)] bg-white">
                {/* Attachment chips */}
                {attachments.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 border-b border-[#E2E8F0]/70 px-2.5 py-2">
                    {attachments.map(att => (
                      <div
                        key={att.id}
                        className="flex items-center gap-1.5 rounded-lg border border-indigo-200/80 bg-[#F8FAFC] px-2 py-1 text-[11px] font-medium text-slate-700"
                      >
                        {att.kind === 'image' && att.dataUrl ? (
                          <img
                            src={att.dataUrl}
                            alt={att.name}
                            className="h-4 w-4 rounded object-cover"
                          />
                        ) : (
                          <FileCode2 size={12} className="text-indigo-600" />
                        )}
                        <span className="max-w-[110px] truncate">{att.name}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveAttachment(att.id)}
                          title="Remove attachment"
                          className="rounded-full p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                        >
                          <X size={10} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <textarea
                  value={prompt}
                  onChange={e => onPromptChange(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      if (!loading) {
                        handleGenerate();
                      }
                    }
                  }}
                  rows={3}
                  dir={voiceLang === 'ar-SA' && !prompt ? 'rtl' : 'auto'}
                  placeholder={
                    hasGenerated
                      ? t.sidebar.editPlaceholder
                      : t.sidebar.promptPlaceholderGame
                  }
                  className="w-full resize-none rounded-[calc(0.75rem-1.5px)] border-0 bg-transparent p-3 text-xs text-slate-900 placeholder-slate-400 focus:outline-none"
                />
              </div>
            </div>

            {(isRecording || attachError || voiceError) && (
              <div className="mt-1.5 flex items-center justify-between gap-2 px-0.5 text-[11px]">
                {isRecording ? (
                  <span className="flex items-center gap-1.5 font-medium text-red-600">
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-red-600" />
                    </span>
                    <span className="truncate">
                      {interimText
                        ? interimText
                        : voiceLang === 'ar-SA'
                        ? 'Listening (العربية)...'
                        : 'Listening (EN)...'}
                    </span>
                  </span>
                ) : (
                  <span className="font-medium text-amber-600">{attachError || voiceError}</span>
                )}
              </div>
            )}

            <div className="mt-2.5 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => attachInputRef.current?.click()}
                disabled={loading}
                title="Attach image (.png, .jpg, .webp) or code/text file (.html, .tsx, .ts, .js, .json, .txt, .md)"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-sky-200/90 bg-sky-50/75 text-sky-700 shadow-2xs transition-all hover:border-sky-300 hover:bg-sky-100 hover:text-sky-900 active:scale-[0.96] disabled:opacity-40"
              >
                <Plus size={15} />
              </button>
              <input
                ref={attachInputRef}
                type="file"
                multiple
                accept={PROMPT_ATTACHMENT_ACCEPT}
                onChange={handleAttachChange}
                className="hidden"
              />

              <button
                type="button"
                onClick={toggleLanguage}
                disabled={loading}
                title="Switch voice recognition language (English / Arabic)"
                className="flex h-9 shrink-0 items-center justify-center rounded-full border border-sky-200/90 bg-sky-50/75 px-3 text-[10px] font-bold text-sky-700 shadow-2xs transition-all hover:border-sky-300 hover:bg-sky-100 hover:text-sky-900 active:scale-[0.96] disabled:opacity-40"
              >
                {voiceLang === 'ar-SA' ? 'AR' : 'EN'}
              </button>

              <button
                type="button"
                onClick={toggleRecording}
                disabled={loading}
                title={isRecording ? 'Stop voice input' : 'Speak prompt (EN / AR)'}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border shadow-2xs transition-all active:scale-[0.96] disabled:opacity-40 ${
                  isRecording
                    ? 'border-red-300 bg-red-50 text-red-600 shadow-xs'
                    : 'border-sky-200/90 bg-sky-50/75 text-sky-700 hover:border-sky-300 hover:bg-sky-100 hover:text-sky-900'
                }`}
              >
                {isRecording ? <MicOff size={14} /> : <Mic size={14} />}
              </button>

              {loading ? (
                <button
                  type="button"
                  onClick={() => onStopGeneration?.()}
                  title={t.sidebar.stop}
                  aria-label={t.sidebar.stop}
                  className="flex h-9 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-900 px-4 text-xs font-semibold text-white shadow-sm transition-all hover:bg-slate-800 active:scale-[0.98]"
                >
                  <Square size={12} className="fill-current" />
                  {t.sidebar.stop}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={!canSend}
                  title={buildCost.tierHint}
                  className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 px-3.5 text-xs font-semibold text-white shadow-md shadow-indigo-500/25 transition-all duration-150 hover:-translate-y-0.5 hover:brightness-110 hover:shadow-lg hover:shadow-indigo-500/35 active:translate-y-0 active:scale-[0.98] disabled:opacity-40 disabled:hover:translate-y-0 disabled:shadow-none"
                >
                  {hasGenerated ? (
                    <>
                      <Send size={13} />
                      <span>{t.sidebar.send}</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={14} />
                      <span>{t.sidebar.generate}</span>
                    </>
                  )}
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                      buildCost.isFree
                        ? 'bg-emerald-400/25 text-emerald-50 ring-1 ring-emerald-300/40'
                        : buildCost.tier === 'heavy'
                        ? 'bg-amber-400/25 text-amber-50 ring-1 ring-amber-300/40'
                        : 'bg-white/20 text-white'
                    }`}
                  >
                    {buildCost.isFree
                      ? t.credits.freeByok
                      : `${t.credits.costPrefix} ${formatCredits(buildCost.cost)}`}
                  </span>
                </button>
              )}
            </div>
          </div>
        </>
      )}

      {/* Footer */}
      <div className="flex items-center justify-between border-t border-[#E2E8F0] px-4 py-3">
        <LanguageSwitcher variant="sidebar" />
        <button
          onClick={onOpenSettings}
          className="flex items-center gap-1.5 rounded-full border border-sky-200/90 bg-sky-50/70 px-3 py-1.5 text-[11px] font-semibold text-sky-700 transition-all hover:border-sky-300 hover:bg-sky-100 active:scale-[0.97]"
        >
          <Settings size={12} />
          <span>{t.sidebar.settings}</span>
        </button>
      </div>
    </div>
  );
}
