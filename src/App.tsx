import { useState, useCallback, useEffect, useRef } from 'react';
import { AlertCircle, X, RotateCcw, Play, Maximize, Minimize, Code2, Monitor, Copy, Check, Undo2, FileCode2, FolderOpen, Mail, Sparkles, Infinity as InfinityIcon, KeyRound } from 'lucide-react';
import { LandingPage } from '@/components/LandingPage';
import { DashboardSidebar, type SidebarMode } from '@/components/DashboardSidebar';
import { PreviewFrame } from '@/components/PreviewFrame';
import { PlanTab } from '@/components/PlanTab';
import { SocialFeed } from '@/components/SocialFeed';
import { ProjectsTab } from '@/components/ProjectsTab';
import { ChannelView } from '@/components/ChannelView';
import { PlayArcadeView } from '@/components/PlayArcadeView';
import { SettingsModal } from '@/components/SettingsModal';
import { PublishModal } from '@/components/PublishModal';
import { WelcomeModal } from '@/components/WelcomeModal';
import { EmailUnlockModal } from '@/components/EmailUnlockModal';
import { ByokApiKeyModal } from '@/components/ByokApiKeyModal';
import { AdRewardModal, BannerAdSlot } from '@/components/AdRewardModal';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { useLanguage } from '@/i18n/LanguageContext';
import { useProjects } from '@/hooks/useProjects';
import { useCreatorChannel } from '@/hooks/useCreatorChannel';
import {
  generateCode,
  generatePlan,
  getByokProviderLabel,
  getStoredByokConfig,
  getStoredUserEmail,
  isCreditOrQuotaError,
  isValidUserEmail,
  subscribeQuotaUpdates,
  type BuildActivityInput,
  type ByokConfig,
} from '@/services/aiService';
import {
  calculatePromptCost,
  checkAndApplyDailyCreditReset,
  deductBuildCredits,
  formatCredits,
  getStoredBuildCredits,
  subscribeBuildCreditUpdates,
} from '@/utils/buildCredits';
import {
  bundleVirtualFiles,
  sanitizeHtmlPreview,
  sanitizeVirtualFiles,
  sortVirtualPaths,
} from '@/utils/virtualBundler';
import type {
  BuildActivityEntry,
  BuildChecklistStep,
  BuildStepId,
  ChatMessage,
  CreationType,
  PlanMessage,
  PromptAttachment,
  SavedProject,
  TabId,
  VirtualFiles,
} from '@/types';

const BUILD_STEP_DEFINITIONS: { id: BuildStepId; label: string }[] = [
  { id: 'inspect', label: 'Inspecting request & routing engine' },
  { id: 'design', label: 'Designing component structure' },
  { id: 'write', label: 'Writing App.tsx' },
  { id: 'verify', label: 'Verifying React imports & live bundle' },
  { id: 'done', label: 'Done' },
];

const BUILD_STEP_ORDER: Record<BuildStepId, number> = {
  inspect: 0,
  design: 1,
  write: 2,
  verify: 3,
  done: 4,
};

function createInitialBuildSteps(now = Date.now()): BuildChecklistStep[] {
  return BUILD_STEP_DEFINITIONS.map((def, idx) => ({
    id: def.id,
    label: def.label,
    status: idx === 0 ? 'in_progress' : 'pending',
    ...(idx === 0 ? { startedAt: now } : {}),
  }));
}

const CREATION_KEY = 'endlock_creation_type';

function genId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export default function App() {
  const { showWelcome, language, t } = useLanguage();
  const {
    projects,
    loading: projectsLoading,
    error: projectsError,
    saveProject,
    updateProjectMessages,
    updateProjectPlanMessages,
    deleteProject,
    renameProject,
  } = useProjects();

  const {
    channelProfile,
    publishedProjects,
    projectVotes,
    commentLikes,
    analytics: channelAnalytics,
    updateChannelProfile,
    publishProject,
    updatePublishedProject,
    recordPlay,
    rateProject,
    recordShare,
    addComment: addPublishedComment,
    addCommentReply: addPublishedCommentReply,
    toggleCommentLike,
    editComment: editPublishedComment,
    deleteComment: deletePublishedComment,
    deletePublishedProject,
  } = useCreatorChannel();

  const [creationType, setCreationType] = useState<CreationType | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>('build');
  const [sidebarMode, setSidebarMode] = useState<SidebarMode>('build');
  const [showSettings, setShowSettings] = useState(false);
  const [showPublish, setShowPublish] = useState(false);
  const [loading, setLoading] = useState(false);
  const [planLoading, setPlanLoading] = useState(false);
  const [gameCode, setGameCode] = useState('');
  const [virtualFiles, setVirtualFiles] = useState<VirtualFiles>({});
  const [selectedFilePath, setSelectedFilePath] = useState<string>('');
  const [hasGenerated, setHasGenerated] = useState(false);
  const [error, setError] = useState('');
  const [transitioning, setTransitioning] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [lastPrompt, setLastPrompt] = useState('');
  const [currentProjectId, setCurrentProjectId] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [workspaceView, setWorkspaceView] = useState<'preview' | 'code'>('preview');
  const [reloadKey, setReloadKey] = useState(0);
  const [copiedCode, setCopiedCode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [streamingCode, setStreamingCode] = useState('');
  const [aiStatus, setAiStatus] = useState('');
  const [userEmail, setUserEmail] = useState<string>(() => getStoredUserEmail());
  const [buildCredits, setBuildCredits] = useState<number>(() => getStoredBuildCredits());
  const [byokConfig, setByokConfig] = useState<ByokConfig | null>(() => getStoredByokConfig());
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [showByokModal, setShowByokModal] = useState(false);
  const [showAdRewardModal, setShowAdRewardModal] = useState(false);
  const [rateLimitReached, setRateLimitReached] = useState(false);
  const [isTokenErrorBanner, setIsTokenErrorBanner] = useState(false);
  const [requiredRewardCost, setRequiredRewardCost] = useState<number | null>(null);
  const [hasPendingBuild, setHasPendingBuild] = useState(false);
  const [rewardToast, setRewardToast] = useState<string | null>(null);
  const rewardToastTimerRef = useRef<number | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [planMessages, setPlanMessages] = useState<PlanMessage[]>([]);
  const [activeActivities, setActiveActivities] = useState<BuildActivityEntry[]>([]);
  const [activeBuildSteps, setActiveBuildSteps] = useState<BuildChecklistStep[]>([]);
  const activeActivitiesRef = useRef<BuildActivityEntry[]>([]);
  const activeBuildStepsRef = useRef<BuildChecklistStep[]>([]);
  const buildStartedAtRef = useRef<number>(0);
  const chatMessagesRef = useRef<ChatMessage[]>([]);
  const planMessagesRef = useRef<PlanMessage[]>([]);
  const currentProjectIdRef = useRef<string | null>(null);
  currentProjectIdRef.current = currentProjectId;
  const workspaceRef = useRef<HTMLDivElement>(null);
  const generationAbortRef = useRef<AbortController | null>(null);
  const generationSeqRef = useRef(0);
  const planAbortRef = useRef<AbortController | null>(null);
  const planSeqRef = useRef(0);
  const lastPlanPromptRef = useRef('');
  const pendingBuildRef = useRef<{ prompt: string; attachments?: PromptAttachment[] } | null>(null);
  const pendingLandingBuildRef = useRef<{ prompt: string; attachments?: PromptAttachment[] } | null>(null);
  const pendingPlanRef = useRef<string | null>(null);
  // Version history: every successful edit pushes the previous snapshot here
  const [codeHistory, setCodeHistory] = useState<string[]>([]);
  const [filesHistory, setFilesHistory] = useState<VirtualFiles[]>([]);
  // Last prompts sent for follow-up edit context
  const recentPromptsRef = useRef<string[]>([]);

  const isTokenErrorBannerRef = useRef(false);
  isTokenErrorBannerRef.current = isTokenErrorBanner;

  const showSuccessRewardToast = useCallback(
    (addedAmount: number) => {
      const msg = t.credits.rewardToast.replace('{amount}', formatCredits(addedAmount));
      setRewardToast(msg);
      if (rewardToastTimerRef.current !== null) {
        window.clearTimeout(rewardToastTimerRef.current);
      }
      rewardToastTimerRef.current = window.setTimeout(() => {
        setRewardToast(null);
        rewardToastTimerRef.current = null;
      }, 4200);
    },
    [t]
  );

  useEffect(() => {
    const refreshFromStore = () => {
      checkAndApplyDailyCreditReset();
      const savedEmail = getStoredUserEmail();
      const nextByok = getStoredByokConfig();
      setUserEmail(savedEmail);
      setByokConfig(nextByok);
      setBuildCredits(getStoredBuildCredits());
      if (nextByok) {
        setRateLimitReached(false);
        if (isTokenErrorBannerRef.current) {
          setIsTokenErrorBanner(false);
          setError('');
        }
      }
    };
    refreshFromStore();
    const unsubQuota = subscribeQuotaUpdates(refreshFromStore);
    const unsubCredits = subscribeBuildCreditUpdates(() => {
      setBuildCredits(getStoredBuildCredits());
    });
    const handleVisibilityOrFocus = () => {
      checkAndApplyDailyCreditReset();
      setBuildCredits(getStoredBuildCredits());
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    const dailyCheckInterval = window.setInterval(handleVisibilityOrFocus, 60 * 1000);
    return () => {
      unsubQuota();
      unsubCredits();
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.clearInterval(dailyCheckInterval);
    };
  }, []);

  const updateChat = useCallback((updater: ChatMessage[] | ((prev: ChatMessage[]) => ChatMessage[])) => {
    setChatMessages(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      chatMessagesRef.current = next;
      return next;
    });
  }, []);

  const updatePlan = useCallback((updater: PlanMessage[] | ((prev: PlanMessage[]) => PlanMessage[])) => {
    setPlanMessages(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      planMessagesRef.current = next;
      return next;
    });
  }, []);

  const clearActivities = useCallback(() => {
    activeActivitiesRef.current = [];
    setActiveActivities([]);
  }, []);

  const clearBuildSteps = useCallback(() => {
    activeBuildStepsRef.current = [];
    buildStartedAtRef.current = 0;
    setActiveBuildSteps([]);
  }, []);

  const resetBuildSteps = useCallback(() => {
    const now = Date.now();
    buildStartedAtRef.current = now;
    const initial = createInitialBuildSteps(now);
    activeBuildStepsRef.current = initial;
    setActiveBuildSteps(initial);
  }, []);

  const advanceBuildStep = useCallback((phase: BuildStepId, detail?: string) => {
    const now = Date.now();
    const base =
      activeBuildStepsRef.current.length > 0
        ? activeBuildStepsRef.current
        : createInitialBuildSteps(buildStartedAtRef.current || now);
    const targetIdx = BUILD_STEP_ORDER[phase];
    const currentActiveIdx = base.findIndex(s => s.status === 'in_progress');
    const highestDoneIdx = base.reduce(
      (max, s, i) => (s.status === 'done' ? Math.max(max, i) : max),
      -1
    );
    const currentCursor = Math.max(currentActiveIdx, highestDoneIdx);

    // Allow refining detail on same phase, or advancing forward; prevent regressing from verify/done back to design/write
    if (targetIdx < currentCursor && !(phase === 'design' && currentCursor <= 1)) {
      return;
    }

    const next = base.map((step, idx) => {
      if (phase === 'done' || idx < targetIdx) {
        return {
          ...step,
          status: 'done' as const,
          startedAt: step.startedAt ?? now,
          completedAt: step.completedAt ?? now,
          ...(idx === targetIdx && detail ? { detail } : {}),
        };
      }
      if (idx === targetIdx) {
        return {
          ...step,
          status: 'in_progress' as const,
          startedAt: step.startedAt ?? now,
          completedAt: undefined,
          ...(detail ? { detail } : {}),
        };
      }
      return step;
    });

    activeBuildStepsRef.current = next;
    setActiveBuildSteps(next);
  }, []);

  const markActiveBuildStepsInterrupted = useCallback((): BuildChecklistStep[] | undefined => {
    if (activeBuildStepsRef.current.length === 0) return undefined;
    const now = Date.now();
    const finalized = activeBuildStepsRef.current.map(step =>
      step.status === 'in_progress'
        ? { ...step, status: 'error' as const, completedAt: now }
        : step
    );
    activeBuildStepsRef.current = finalized;
    setActiveBuildSteps(finalized);
    return finalized;
  }, []);

  const pushActivity = useCallback((input: BuildActivityInput) => {
    const prev = activeActivitiesRef.current;
    if (
      input.kind === 'file' &&
      input.filePath &&
      prev.some(item => item.kind === 'file' && item.filePath === input.filePath)
    ) {
      return;
    }
    const last = prev[prev.length - 1];
    if (last && last.kind === input.kind && last.text === input.text) {
      return;
    }
    const entry: BuildActivityEntry = {
      id: genId(),
      kind: input.kind,
      text: input.text,
      ...(input.filePath ? { filePath: input.filePath } : {}),
      ...(input.detail ? { detail: input.detail } : {}),
      timestamp: Date.now(),
    };
    const next = [...prev, entry];
    activeActivitiesRef.current = next;
    setActiveActivities(next);
  }, []);

  const cancelActivePlan = useCallback(() => {
    planSeqRef.current++;
    if (planAbortRef.current) {
      planAbortRef.current.abort();
      planAbortRef.current = null;
    }
    setPlanLoading(false);
  }, []);

  const handleSelectCreation = (type: CreationType) => {
    cancelActivePlan();
    setTransitioning(true);
    setTimeout(() => {
      setCreationType(type);
      localStorage.setItem(CREATION_KEY, type);
      setCurrentProjectId(null);
      currentProjectIdRef.current = null;
      setGameCode('');
      setVirtualFiles({});
      setSelectedFilePath('');
      setHasGenerated(false);
      setError('');
      setCodeHistory([]);
      setFilesHistory([]);
      updateChat([]);
      updatePlan([]);
      lastPlanPromptRef.current = '';
      recentPromptsRef.current = [];
      setSidebarMode('build');
      setActiveTab('build');
      setTransitioning(false);
    }, 300);
  };

  // Homepage prompt box: build a game straight from the typed description (and optional attachments)
  const handleBuildFromLanding = (landingPrompt: string, attachments?: PromptAttachment[]) => {
    const hasByok = Boolean(getStoredByokConfig());
    if (!hasByok && isValidUserEmail(getStoredUserEmail())) {
      const estimate = calculatePromptCost(landingPrompt, { mode: 'build', hasByokKey: false });
      if (getStoredBuildCredits() < estimate.cost) {
        pendingLandingBuildRef.current = { prompt: landingPrompt, attachments };
        pendingBuildRef.current = null;
        setHasPendingBuild(true);
        setRateLimitReached(false);
        setRequiredRewardCost(estimate.cost);
        setShowAdRewardModal(true);
        return;
      }
    }
    setPrompt(landingPrompt);
    handleSelectCreation('game');
    // Give the state a tick to settle, then generate
    setTimeout(() => handleGenerateRef.current(landingPrompt, attachments), 350);
  };

  // Homepage '+ New Project': open a fresh blank studio session
  const handleNewProjectFromLanding = () => {
    cancelActivePlan();
    setTransitioning(true);
    setTimeout(() => {
      setCreationType('game');
      localStorage.setItem(CREATION_KEY, 'game');
      setGameCode('');
      setVirtualFiles({});
      setSelectedFilePath('');
      setHasGenerated(false);
      setError('');
      setPrompt('');
      setLastPrompt('');
      setCurrentProjectId(null);
      currentProjectIdRef.current = null;
      setSaveStatus('idle');
      setCodeHistory([]);
      setFilesHistory([]);
      setStreamingCode('');
      setAiStatus('');
      clearActivities();
      clearBuildSteps();
      updateChat([]);
      updatePlan([]);
      lastPlanPromptRef.current = '';
      recentPromptsRef.current = [];
      setSidebarMode('build');
      setActiveTab('build');
      setWorkspaceView('preview');
      setTransitioning(false);
    }, 300);
  };

  // Homepage 'Import .html': open an exported HTML file straight into the editor and auto-save
  const handleImportHtmlFromLanding = (title: string, htmlCode: string) => {
    cancelActivePlan();
    const cleanHtml = sanitizeHtmlPreview(htmlCode);
    const initialFiles: VirtualFiles = { 'index.html': cleanHtml };
    const initialMsgs: ChatMessage[] = [
      {
        id: genId(),
        role: 'assistant',
        text: `Imported "${title}" into the live preview on the right! Try playing it or tell me what features, visuals, or tweaks you'd like to add next.`,
        createdAt: Date.now(),
      },
    ];
    setTransitioning(true);
    setTimeout(async () => {
      setCreationType('game');
      localStorage.setItem(CREATION_KEY, 'game');
      setGameCode(cleanHtml);
      setVirtualFiles(initialFiles);
      setSelectedFilePath('index.html');
      setHasGenerated(true);
      setError('');
      setPrompt('');
      setLastPrompt(title);
      setCodeHistory([]);
      setFilesHistory([]);
      setStreamingCode('');
      setAiStatus('');
      updateChat(initialMsgs);
      updatePlan([]);
      lastPlanPromptRef.current = '';
      recentPromptsRef.current = [title];
      setSidebarMode('build');
      setActiveTab('build');
      setWorkspaceView('preview');
      setReloadKey(k => k + 1);
      setTransitioning(false);

      setSaveStatus('saving');
      const saved = await saveProject({
        prompt: title,
        title,
        code: cleanHtml,
        files: initialFiles,
        creationType: 'game',
        messages: initialMsgs,
        buildMessages: initialMsgs,
        planMessages: [],
      });
      if (saved) {
        setCurrentProjectId(saved.id);
        currentProjectIdRef.current = saved.id;
        setSaveStatus('saved');
      } else {
        setSaveStatus('error');
      }
    }, 300);
  };

  const handleBackToLanding = () => {
    generationSeqRef.current++;
    if (generationAbortRef.current) {
      generationAbortRef.current.abort();
      generationAbortRef.current = null;
    }
    cancelActivePlan();
    setLoading(false);
    setTransitioning(true);
    setTimeout(() => {
      setCreationType(null);
      localStorage.removeItem(CREATION_KEY);
      setGameCode('');
      setVirtualFiles({});
      setSelectedFilePath('');
      setHasGenerated(false);
      setError('');
      setSidebarMode('build');
      setActiveTab('build');
      setPrompt('');
      setLastPrompt('');
      setCurrentProjectId(null);
      currentProjectIdRef.current = null;
      setSaveStatus('idle');
      setCodeHistory([]);
      setFilesHistory([]);
      setStreamingCode('');
      setAiStatus('');
      clearActivities();
      clearBuildSteps();
      updateChat([]);
      updatePlan([]);
      lastPlanPromptRef.current = '';
      recentPromptsRef.current = [];
      setTransitioning(false);
    }, 300);
  };

  const runGeneration = useCallback(
    async (genPrompt: string, attachments?: PromptAttachment[]) => {
      if (!creationType || generationAbortRef.current) return;

      const hasByok = Boolean(getStoredByokConfig());

      if (!hasByok && !isValidUserEmail(getStoredUserEmail())) {
        pendingBuildRef.current = { prompt: genPrompt, attachments };
        pendingLandingBuildRef.current = null;
        setHasPendingBuild(true);
        setShowEmailModal(true);
        return;
      }

      const promptCost = calculatePromptCost(genPrompt, {
        mode: 'build',
        hasByokKey: hasByok,
      });

      if (!hasByok && getStoredBuildCredits() < promptCost.cost) {
        pendingBuildRef.current = { prompt: genPrompt, attachments };
        pendingLandingBuildRef.current = null;
        setHasPendingBuild(true);
        setRateLimitReached(false);
        setRequiredRewardCost(promptCost.cost);
        setShowAdRewardModal(true);
        return;
      }

      const controller = new AbortController();
      generationAbortRef.current = controller;
      const seq = ++generationSeqRef.current;

      const previousCode = gameCode;
      const previousFiles = virtualFiles;
      setLoading(true);
      setError('');
      setIsTokenErrorBanner(false);
      setRateLimitReached(false);
      setStreamingCode('');
      setAiStatus('');
      clearActivities();
      resetBuildSteps();
      setPrompt('');
      setLastPrompt(genPrompt);
      setActiveTab('build');

      const userMsg: ChatMessage = {
        id: genId(),
        role: 'user',
        text: genPrompt,
        createdAt: Date.now(),
        ...(attachments && attachments.length > 0 ? { attachments } : {}),
      };
      const msgsAfterUser = [...chatMessagesRef.current, userMsg];
      updateChat(msgsAfterUser);

      try {
        if (controller.signal.aborted || seq !== generationSeqRef.current) {
          return;
        }

        const result = await generateCode(
          genPrompt,
          creationType,
          previousCode || undefined,
          [...recentPromptsRef.current],
          {
            onStatus: msg => {
              if (!controller.signal.aborted && seq === generationSeqRef.current) {
                setAiStatus(msg);
              }
            },
            onActivity: activity => {
              if (!controller.signal.aborted && seq === generationSeqRef.current) {
                pushActivity(activity);
              }
            },
            onStepPhase: (phase, detail) => {
              if (!controller.signal.aborted && seq === generationSeqRef.current) {
                advanceBuildStep(phase, detail);
              }
            },
            onStreamChunk: chunk => {
              if (!controller.signal.aborted && seq === generationSeqRef.current) {
                setStreamingCode(chunk);
              }
            },
            signal: controller.signal,
          },
          Object.keys(previousFiles).length > 0 ? previousFiles : undefined,
          attachments
        );

        if (controller.signal.aborted || seq !== generationSeqRef.current || result.cancelled) {
          return;
        }

        recentPromptsRef.current = [...recentPromptsRef.current.slice(-1), genPrompt];

        const capturedActivities =
          activeActivitiesRef.current.length > 0 ? [...activeActivitiesRef.current] : undefined;
        const totalDurationMs =
          buildStartedAtRef.current > 0 ? Math.max(1, Date.now() - buildStartedAtRef.current) : undefined;

        if (result.error) {
          const capturedErrorSteps = markActiveBuildStepsInterrupted();
          const isDailyTokenLimit = !hasByok && isCreditOrQuotaError(result.error);
          const friendlyError = isDailyTokenLimit
            ? t.credits.dailyTokensFinishedBody
            : result.error;
          setError(friendlyError);
          setIsTokenErrorBanner(isDailyTokenLimit);
          if (isDailyTokenLimit) {
            setRequiredRewardCost(null);
            setRateLimitReached(true);
            setShowAdRewardModal(true);
          }
          const errMsg: ChatMessage = {
            id: genId(),
            role: 'assistant',
            text: friendlyError || 'Something went wrong. Please try again.',
            createdAt: Date.now(),
            isError: true,
            ...(capturedActivities ? { activities: capturedActivities } : {}),
            ...(capturedErrorSteps ? { buildSteps: capturedErrorSteps } : {}),
            ...(typeof totalDurationMs === 'number' ? { buildDurationMs: totalDurationMs } : {}),
          };
          updateChat([...msgsAfterUser, errMsg]);
        } else {
          advanceBuildStep('done');
          const capturedSteps =
            activeBuildStepsRef.current.length > 0 ? [...activeBuildStepsRef.current] : undefined;
          const hasChangedCode = result.codeChanged !== false;
          const nextFiles: VirtualFiles | null = hasChangedCode
            ? result.files && Object.keys(result.files).length > 0
              ? result.files
              : { 'index.html': result.code }
            : null;
          const generatedFileList = nextFiles ? sortVirtualPaths(Object.keys(nextFiles)) : undefined;

          const shouldAddAssistantMsg = Boolean(
            result.reply || capturedActivities || generatedFileList || capturedSteps
          );
          const assistantMsg: ChatMessage | null = shouldAddAssistantMsg
            ? {
                id: genId(),
                role: 'assistant',
                text: result.reply || 'Build complete.',
                createdAt: Date.now(),
                ...(capturedActivities ? { activities: capturedActivities } : {}),
                ...(capturedSteps ? { buildSteps: capturedSteps } : {}),
                ...(typeof totalDurationMs === 'number' ? { buildDurationMs: totalDurationMs } : {}),
                ...(generatedFileList && generatedFileList.length > 0
                  ? { generatedFiles: generatedFileList }
                  : {}),
              }
            : null;

          const nextMessages = assistantMsg ? [...msgsAfterUser, assistantMsg] : msgsAfterUser;

          if (assistantMsg) {
            updateChat(nextMessages);
          }

          if (hasChangedCode && nextFiles) {
            const hasValidOutputCode =
              Boolean(result.code && result.code.trim()) ||
              Object.values(nextFiles).some(content => Boolean(content && content.trim()));
            if (hasValidOutputCode && !hasByok && promptCost.cost > 0) {
              deductBuildCredits(promptCost.cost);
            }
            if (previousCode) {
              setCodeHistory(prev => [...prev, previousCode]);
              setFilesHistory(prev => [...prev, previousFiles]);
            }
            setGameCode(result.code);
            setVirtualFiles(nextFiles);
            setSelectedFilePath(prev =>
              prev && nextFiles[prev]
                ? prev
                : nextFiles['App.tsx']
                ? 'App.tsx'
                : sortVirtualPaths(Object.keys(nextFiles))[0] || ''
            );
            setHasGenerated(true);
            // Auto-save multi-file codebase + bundled code + full chat to localStorage/DB
            setSaveStatus('saving');
            const saved = await saveProject({
              prompt: genPrompt,
              code: result.code,
              files: nextFiles,
              creationType,
              existingId: currentProjectId ?? undefined,
              messages: nextMessages,
              buildMessages: nextMessages,
              planMessages: planMessagesRef.current,
            });
            if (saved) {
              setCurrentProjectId(saved.id);
              currentProjectIdRef.current = saved.id;
              setSaveStatus('saved');
            } else {
              setSaveStatus('error');
            }
          } else if (currentProjectId) {
            updateProjectMessages(currentProjectId, nextMessages);
          }
        }
      } catch (err) {
        if (!controller.signal.aborted && seq === generationSeqRef.current) {
          const msg = err instanceof Error ? err.message : 'Something went wrong. Please try again.';
          const isDailyTokenLimit = !hasByok && isCreditOrQuotaError(msg);
          const friendlyError = isDailyTokenLimit
            ? t.credits.dailyTokensFinishedBody
            : msg;
          markActiveBuildStepsInterrupted();
          setError(friendlyError);
          setIsTokenErrorBanner(isDailyTokenLimit);
          if (isDailyTokenLimit) {
            setRequiredRewardCost(null);
            setRateLimitReached(true);
            setShowAdRewardModal(true);
          }
          updateChat([
            ...msgsAfterUser,
            {
              id: genId(),
              role: 'assistant',
              text: friendlyError,
              createdAt: Date.now(),
              isError: true,
            },
          ]);
        }
      } finally {
        if (generationAbortRef.current === controller) {
          generationAbortRef.current = null;
        }
        if (seq === generationSeqRef.current) {
          setAiStatus('');
          setStreamingCode('');
          clearActivities();
          clearBuildSteps();
          setLoading(false);
        }
      }
    },
    [
      creationType,
      saveProject,
      updateProjectMessages,
      updateChat,
      clearActivities,
      clearBuildSteps,
      resetBuildSteps,
      advanceBuildStep,
      markActiveBuildStepsInterrupted,
      pushActivity,
      currentProjectId,
      gameCode,
      virtualFiles,
      t,
    ]
  );

  const handleStopGeneration = useCallback(() => {
    if (!generationAbortRef.current && !loading) return;
    generationSeqRef.current++;
    if (generationAbortRef.current) {
      generationAbortRef.current.abort();
      generationAbortRef.current = null;
    }
    const capturedActivities =
      activeActivitiesRef.current.length > 0 ? [...activeActivitiesRef.current] : undefined;
    const capturedStoppedSteps = markActiveBuildStepsInterrupted();
    const totalDurationMs =
      buildStartedAtRef.current > 0 ? Math.max(1, Date.now() - buildStartedAtRef.current) : undefined;
    setAiStatus('');
    setStreamingCode('');
    clearActivities();
    clearBuildSteps();
    setLoading(false);
    const stopMsg: ChatMessage = {
      id: genId(),
      role: 'assistant',
      text: '⏹ Generation stopped.',
      createdAt: Date.now(),
      isError: true,
      ...(capturedActivities ? { activities: capturedActivities } : {}),
      ...(capturedStoppedSteps ? { buildSteps: capturedStoppedSteps } : {}),
      ...(typeof totalDurationMs === 'number' ? { buildDurationMs: totalDurationMs } : {}),
    };
    const nextMessages = [...chatMessagesRef.current, stopMsg];
    updateChat(nextMessages);
    if (currentProjectId) {
      updateProjectMessages(currentProjectId, nextMessages);
    }
  }, [
    loading,
    currentProjectId,
    updateChat,
    updateProjectMessages,
    clearActivities,
    clearBuildSteps,
    markActiveBuildStepsInterrupted,
  ]);

  const handleGenerate = useCallback(
    (genPrompt: string, attachments?: PromptAttachment[]) => {
      runGeneration(genPrompt, attachments);
    },
    [runGeneration]
  );

  // Ref so the landing-page handler can trigger generation after navigation
  const handleGenerateRef = useRef(handleGenerate);
  useEffect(() => { handleGenerateRef.current = handleGenerate; }, [handleGenerate]);

  const handleRetry = useCallback(() => {
    if (lastPrompt) {
      runGeneration(lastPrompt);
    }
  }, [lastPrompt, runGeneration]);

  const handleFilesRepaired = useCallback(
    async (repairedFiles: VirtualFiles, bundledCode: string) => {
      setVirtualFiles(repairedFiles);
      if (bundledCode) setGameCode(bundledCode);
      if (currentProjectId && creationType) {
        await saveProject({
          prompt: lastPrompt || prompt || 'Auto-repaired project',
          code: bundledCode,
          files: repairedFiles,
          creationType,
          existingId: currentProjectId,
          messages: chatMessagesRef.current,
        });
      }
    },
    [currentProjectId, creationType, lastPrompt, prompt, saveProject]
  );

  const handleAutoHealLog = useCallback(
    (event: { phase: 'detect' | 'fixed' | 'failed'; message: string; files?: string[] }) => {
      const activityEntry: BuildActivityEntry = {
        id: genId(),
        kind: event.phase === 'failed' ? 'error' : 'heal',
        text:
          event.phase === 'detect'
            ? `🔧 ${event.message}`
            : event.phase === 'fixed'
            ? `✅ ${event.message}`
            : `⚠️ ${event.message}`,
        timestamp: Date.now(),
      };
      const healMsg: ChatMessage = {
        id: genId(),
        role: 'assistant',
        text:
          event.phase === 'detect'
            ? 'Detected a preview error — running automatic self-heal patch...'
            : event.phase === 'fixed'
            ? 'Applied automatic self-heal patch and refreshed the live preview.'
            : event.message,
        createdAt: Date.now(),
        isError: event.phase === 'failed',
        activities: [activityEntry],
        ...(event.files && event.files.length > 0 ? { generatedFiles: event.files } : {}),
      };
      const nextMessages = [...chatMessagesRef.current, healMsg];
      updateChat(nextMessages);
      if (currentProjectId && event.phase !== 'detect') {
        updateProjectMessages(currentProjectId, nextMessages);
      }
    },
    [currentProjectId, updateChat, updateProjectMessages]
  );

  const handleSelectCodeFile = useCallback((filePath: string) => {
    setActiveTab('build');
    setWorkspaceView('code');
    setSelectedFilePath(filePath);
  }, []);

  const handlePublish = (input: {
    title: string;
    creator: string;
    desc: string;
    coverImage?: string;
  }) => {
    if (!creationType || !gameCode) return;

    publishProject({
      title: input.title,
      creator: input.creator,
      desc:
        input.desc ||
        (lastPrompt || prompt).slice(0, 180) ||
        'A custom AI-built app or game',
      code: gameCode,
      creationType,
      ...(input.coverImage ? { coverImage: input.coverImage } : {}),
    });
    setShowPublish(false);
    setActiveTab('channel');
  };

  const handleSendPlan = useCallback(
    async (planPrompt: string) => {
      const trimmed = planPrompt.trim();
      if (!trimmed || !creationType || planAbortRef.current) return;

      if (!getStoredByokConfig() && !isValidUserEmail(getStoredUserEmail())) {
        pendingPlanRef.current = trimmed;
        pendingBuildRef.current = null;
        setHasPendingBuild(false);
        setShowEmailModal(true);
        return;
      }

      const controller = new AbortController();
      planAbortRef.current = controller;
      const seq = ++planSeqRef.current;
      lastPlanPromptRef.current = trimmed;
      setPlanLoading(true);

      const userPlanMsg: PlanMessage = {
        id: genId(),
        role: 'user',
        text: trimmed,
        createdAt: Date.now(),
      };
      const priorHistory = planMessagesRef.current
        .filter(m => !m.isError)
        .map(m => ({ role: m.role, text: m.text }));
      const msgsAfterUser = [...planMessagesRef.current, userPlanMsg];
      updatePlan(msgsAfterUser);

      let targetProjectId = currentProjectIdRef.current;
      if (!targetProjectId) {
        const created = await saveProject({
          prompt: trimmed,
          code: gameCode || '',
          files: Object.keys(virtualFiles).length > 0 ? virtualFiles : {},
          creationType,
          messages: chatMessagesRef.current,
          buildMessages: chatMessagesRef.current,
          planMessages: msgsAfterUser,
        });
        if (created) {
          targetProjectId = created.id;
          setCurrentProjectId(created.id);
          currentProjectIdRef.current = created.id;
        }
      } else {
        updateProjectPlanMessages(targetProjectId, msgsAfterUser);
      }

      try {
        const result = await generatePlan(
          trimmed,
          creationType,
          { signal: controller.signal },
          priorHistory,
          Object.keys(virtualFiles).length > 0 ? virtualFiles : undefined,
          language
        );

        if (
          controller.signal.aborted ||
          seq !== planSeqRef.current ||
          (targetProjectId && currentProjectIdRef.current !== targetProjectId)
        ) {
          return;
        }

        const isPlanTokenLimit = Boolean(
          result.error && !getStoredByokConfig() && isCreditOrQuotaError(result.error)
        );
        const replyText = result.error
          ? isPlanTokenLimit
            ? t.credits.dailyTokensFinishedBody
            : result.error
          : result.text || 'No response generated.';

        if (isPlanTokenLimit) {
          setError(t.credits.dailyTokensFinishedBody);
          setIsTokenErrorBanner(true);
          setRequiredRewardCost(null);
          setRateLimitReached(true);
          setShowAdRewardModal(true);
        }

        const replyMsg: PlanMessage = result.error
          ? {
              id: genId(),
              role: 'assistant',
              text: replyText,
              createdAt: Date.now(),
              isError: true,
            }
          : {
              id: genId(),
              role: 'assistant',
              text: replyText,
              createdAt: Date.now(),
            };

        const finalPlanMsgs = [...msgsAfterUser, replyMsg];
        updatePlan(finalPlanMsgs);
        if (targetProjectId) {
          updateProjectPlanMessages(targetProjectId, finalPlanMsgs);
        }
      } finally {
        if (planAbortRef.current === controller) {
          planAbortRef.current = null;
        }
        if (seq === planSeqRef.current) {
          setPlanLoading(false);
        }
      }
    },
    [
      creationType,
      gameCode,
      virtualFiles,
      language,
      saveProject,
      updatePlan,
      updateProjectPlanMessages,
      t,
    ]
  );

  const handleStopPlan = useCallback(() => {
    cancelActivePlan();
  }, [cancelActivePlan]);

  const handleRetryPlan = useCallback(() => {
    const promptToRetry = lastPlanPromptRef.current;
    if (!promptToRetry || planAbortRef.current) return;
    const cleaned = planMessagesRef.current.filter(m => !m.isError);
    updatePlan(cleaned.slice(0, -1));
    if (currentProjectIdRef.current) {
      updateProjectPlanMessages(currentProjectIdRef.current, cleaned.slice(0, -1));
    }
    void handleSendPlan(promptToRetry);
  }, [handleSendPlan, updatePlan, updateProjectPlanMessages]);

  const handleSendPlanPromptToBuilder = useCallback(
    (promptText: string) => {
      const cleanPrompt = promptText.trim();
      if (!cleanPrompt) return;
      setSidebarMode('build');
      setActiveTab('build');
      void runGeneration(cleanPrompt);
    },
    [runGeneration]
  );

  const handleSidebarModeChange = useCallback((mode: SidebarMode) => {
    setSidebarMode(mode);
    setActiveTab('build');
  }, []);

  const handleLoadProject = useCallback((project: SavedProject) => {
    generationSeqRef.current++;
    if (generationAbortRef.current) {
      generationAbortRef.current.abort();
      generationAbortRef.current = null;
    }
    cancelActivePlan();
    setLoading(false);
    setAiStatus('');
    setStreamingCode('');
    clearActivities();
    clearBuildSteps();

    setCreationType(project.creation_type);
    localStorage.setItem(CREATION_KEY, project.creation_type);
    const rawFiles: VirtualFiles =
      project.files && Object.keys(project.files).length > 0
        ? project.files
        : project.code
        ? { 'index.html': project.code }
        : {};
    const loadedFiles = sanitizeVirtualFiles(rawFiles, project.creation_type);
    const cleanBundledCode =
      bundleVirtualFiles(loadedFiles, project.creation_type) ||
      (project.code ? sanitizeHtmlPreview(project.code) : '');
    setGameCode(cleanBundledCode);
    setVirtualFiles(loadedFiles);
    setSelectedFilePath(
      loadedFiles['App.tsx']
        ? 'App.tsx'
        : sortVirtualPaths(Object.keys(loadedFiles))[0] || ''
    );
    setHasGenerated(!!project.code);
    setPrompt('');
    setLastPrompt(project.prompt);
    setCurrentProjectId(project.id);
    currentProjectIdRef.current = project.id;
    setError('');
    setSaveStatus('idle');
    setCodeHistory([]);
    setFilesHistory([]);

    const savedBuildMessages = project.buildMessages ?? project.messages;
    const restoredChat: ChatMessage[] =
      savedBuildMessages && savedBuildMessages.length > 0
        ? savedBuildMessages
        : project.code
        ? [
            { id: genId(), role: 'user', text: project.prompt, createdAt: Date.now() - 1000 },
            {
              id: genId(),
              role: 'assistant',
              text: `Loaded "${project.title}" into the live preview on the right! Try playing or testing it, and let me know what you'd like to tweak or add next.`,
              createdAt: Date.now(),
            },
          ]
        : [];
    const restoredPlan: PlanMessage[] = Array.isArray(project.planMessages)
      ? project.planMessages
      : [];
    updateChat(restoredChat);
    updatePlan(restoredPlan);
    lastPlanPromptRef.current = '';
    recentPromptsRef.current = project.prompt ? [project.prompt] : [];
    setSidebarMode(!project.code && restoredPlan.length > 0 ? 'plan' : 'build');
    setActiveTab('build');
    setWorkspaceView('preview');
    setReloadKey(k => k + 1);
    setTransitioning(false);
  }, [updateChat, updatePlan, cancelActivePlan, clearActivities, clearBuildSteps]);

  const handleDeleteProject = useCallback(async (id: string) => {
    const success = await deleteProject(id);
    if (success && id === currentProjectId) {
      cancelActivePlan();
      setCurrentProjectId(null);
      currentProjectIdRef.current = null;
      setGameCode('');
      setVirtualFiles({});
      setSelectedFilePath('');
      setHasGenerated(false);
      setPrompt('');
      setLastPrompt('');
      setCodeHistory([]);
      setFilesHistory([]);
      updateChat([]);
      updatePlan([]);
      lastPlanPromptRef.current = '';
    }
  }, [deleteProject, currentProjectId, updateChat, updatePlan, cancelActivePlan]);

  const handleRenameProject = useCallback(async (id: string, title: string) => {
    await renameProject(id, title);
  }, [renameProject]);

  const handleCreateNew = useCallback(() => {
    generationSeqRef.current++;
    if (generationAbortRef.current) {
      generationAbortRef.current.abort();
      generationAbortRef.current = null;
    }
    cancelActivePlan();
    setLoading(false);
    setAiStatus('');
    setStreamingCode('');
    clearActivities();
    clearBuildSteps();
    setGameCode('');
    setVirtualFiles({});
    setSelectedFilePath('');
    setHasGenerated(false);
    setPrompt('');
    setLastPrompt('');
    setCurrentProjectId(null);
    currentProjectIdRef.current = null;
    setSaveStatus('idle');
    setCodeHistory([]);
    setFilesHistory([]);
    updateChat([]);
    updatePlan([]);
    lastPlanPromptRef.current = '';
    recentPromptsRef.current = [];
    setSidebarMode('build');
    setActiveTab('build');
  }, [updateChat, updatePlan, clearActivities, clearBuildSteps, cancelActivePlan]);

  // Clear save status indicator after a few seconds
  useEffect(() => {
    if (saveStatus === 'saved' || saveStatus === 'error') {
      const timer = setTimeout(() => setSaveStatus('idle'), 3000);
      return () => clearTimeout(timer);
    }
  }, [saveStatus]);

  const handleUndoEdit = () => {
    if (codeHistory.length === 0) return;
    const prevCode = codeHistory[codeHistory.length - 1];
    const prevFiles = filesHistory[filesHistory.length - 1] ?? { 'index.html': prevCode };
    setCodeHistory(prev => prev.slice(0, -1));
    setFilesHistory(prev => prev.slice(0, -1));
    setGameCode(prevCode);
    setVirtualFiles(prevFiles);
    setSelectedFilePath(prev =>
      prev && prevFiles[prev]
        ? prev
        : prevFiles['App.tsx']
        ? 'App.tsx'
        : sortVirtualPaths(Object.keys(prevFiles))[0] || ''
    );
    setReloadKey(k => k + 1);
    setError('');
    if (currentProjectId && creationType) {
      saveProject({
        prompt: lastPrompt || prompt || 'Restored version',
        code: prevCode,
        files: prevFiles,
        creationType,
        existingId: currentProjectId,
        messages: chatMessagesRef.current,
      });
    }
  };

  const handleRunPreview = () => {
    setWorkspaceView('preview');
    setActiveTab('build');
    setReloadKey(k => k + 1);
  };

  const displayFiles: VirtualFiles =
    Object.keys(virtualFiles).length > 0
      ? virtualFiles
      : gameCode
      ? { [creationType === 'game' ? 'game.html' : 'app.html']: gameCode }
      : {};
  const orderedFilePaths = sortVirtualPaths(Object.keys(displayFiles));
  const activeFileKey =
    selectedFilePath && displayFiles[selectedFilePath]
      ? selectedFilePath
      : displayFiles['App.tsx']
      ? 'App.tsx'
      : orderedFilePaths[0] || '';
  const activeFileContent = activeFileKey ? displayFiles[activeFileKey] : '';

  const handleCopyCode = async () => {
    const textToCopy = activeFileContent || gameCode;
    if (!textToCopy) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      // clipboard unavailable
    }
  };

  const handleToggleFullscreen = () => {
    const el = workspaceRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else if (el.requestFullscreen) {
      el.requestFullscreen();
    }
  };

  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  // Landing page
  if (!creationType) {
    return (
      <div className={`transition-opacity duration-300 ${transitioning ? 'opacity-0' : 'opacity-100'}`}>
        <LandingPage
          onBuild={handleBuildFromLanding}
          onNewProject={handleNewProjectFromLanding}
          onImportHtml={handleImportHtmlFromLanding}
          projects={projects}
          onLoadProject={handleLoadProject}
          onRenameProject={handleRenameProject}
          onDeleteProject={handleDeleteProject}
          channelProfile={channelProfile}
          publishedProjects={publishedProjects}
          projectVotes={projectVotes}
          commentLikes={commentLikes}
          channelAnalytics={channelAnalytics}
          onUpdateChannelProfile={updateChannelProfile}
          onPlayPublishedProject={recordPlay}
          onRatePublishedProject={rateProject}
          onSharePublishedProject={recordShare}
          onAddPublishedComment={addPublishedComment}
          onToggleCommentLike={toggleCommentLike}
          onAddPublishedCommentReply={addPublishedCommentReply}
          onEditPublishedComment={editPublishedComment}
          onDeletePublishedComment={deletePublishedComment}
          onUpdatePublishedProject={updatePublishedProject}
          onDeletePublishedProject={deletePublishedProject}
          onQuickPublishSaved={publishProject}
          onOpenApiKeys={() => setShowByokModal(true)}
          byokProviderLabel={byokConfig ? getByokProviderLabel(byokConfig.provider) : null}
          buildCredits={buildCredits}
          onOpenRewardModal={() => {
            setRequiredRewardCost(null);
            setRateLimitReached(false);
            setShowAdRewardModal(true);
          }}
        />
        <ByokApiKeyModal open={showByokModal} onClose={() => setShowByokModal(false)} />
        <AdRewardModal
          open={showAdRewardModal}
          currentCredits={buildCredits}
          requiredCost={requiredRewardCost}
          rateLimitReached={rateLimitReached}
          hasPendingBuild={Boolean(pendingLandingBuildRef.current || pendingBuildRef.current)}
          onOpenApiKeys={() => {
            setRateLimitReached(false);
            setShowByokModal(true);
          }}
          onClose={() => {
            setShowAdRewardModal(false);
            setRateLimitReached(false);
            setRequiredRewardCost(null);
            setHasPendingBuild(false);
            pendingLandingBuildRef.current = null;
            pendingBuildRef.current = null;
          }}
          onRewardGranted={(added, nextBalance) => {
            const pendingLanding = pendingLandingBuildRef.current;
            pendingLandingBuildRef.current = null;
            setRequiredRewardCost(null);
            setRateLimitReached(false);
            setHasPendingBuild(false);
            showSuccessRewardToast(added);
            if (pendingLanding) {
              const cost = calculatePromptCost(pendingLanding.prompt, {
                mode: 'build',
                hasByokKey: Boolean(getStoredByokConfig()),
              }).cost;
              if (nextBalance >= cost) {
                setTimeout(() => {
                  handleBuildFromLanding(pendingLanding.prompt, pendingLanding.attachments);
                }, 0);
              }
            }
          }}
        />
        <WelcomeModal open={showWelcome} />
        {rewardToast && (
          <div
            role="status"
            className="fixed bottom-5 end-5 z-[70] flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-white px-4 py-3 text-xs font-bold text-emerald-800 shadow-xl shadow-emerald-500/15"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-white">
              <Check size={13} />
            </span>
            <span>{rewardToast}</span>
          </div>
        )}
      </div>
    );
  }

  // Dashboard
  return (
    <div className={`transition-opacity duration-300 ${transitioning ? 'opacity-0' : 'opacity-100'}`}>
      <div className="flex h-screen w-screen overflow-hidden bg-[#F1F5F9] text-slate-900">
        {/* Chat panel — left 35% */}
        <aside className="h-screen w-[35%] shrink-0 border-r border-[#E2E8F0]">
          <DashboardSidebar
            creationType={creationType}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            sidebarMode={sidebarMode}
            onSidebarModeChange={handleSidebarModeChange}
            onGenerate={handleGenerate}
            onStopGeneration={handleStopGeneration}
            loading={loading}
            onOpenSettings={() => setShowSettings(true)}
            onBackToLanding={handleBackToLanding}
            prompt={prompt}
            onPromptChange={setPrompt}
            saveStatus={saveStatus}
            projectCount={projects.length}
            publishedCount={publishedProjects.length}
            hasGenerated={hasGenerated}
            onNewGame={handleCreateNew}
            liveCode={loading ? streamingCode : gameCode}
            statusMessage={aiStatus}
            chatMessages={chatMessages}
            planMessages={planMessages}
            planLoading={planLoading}
            onSendPlan={handleSendPlan}
            onStopPlan={handleStopPlan}
            onRetryPlan={handleRetryPlan}
            onSendPlanPromptToBuilder={handleSendPlanPromptToBuilder}
            activeActivities={activeActivities}
            activeBuildSteps={activeBuildSteps}
            onSelectCodeFile={handleSelectCodeFile}
            projectScopeKey={currentProjectId || 'new'}
            buildCredits={buildCredits}
            hasByokKey={Boolean(byokConfig)}
            onOpenRewardModal={() => {
              setRequiredRewardCost(null);
              setShowAdRewardModal(true);
            }}
          />
        </aside>

        {/* Workspace — right 65% */}
        <main ref={workspaceRef} className="flex h-screen w-[65%] flex-col overflow-hidden bg-[#F8FAFC]">
          {/* Workspace toolbar */}
          <div className="relative z-20 flex flex-wrap shrink-0 items-center gap-2 border-b border-slate-200/90 bg-white/95 px-3 py-2 backdrop-blur-sm">
            <div className="flex items-center gap-1 rounded-xl border border-slate-200/90 bg-slate-50/80 p-0.5">
              <button
                onClick={() => { setWorkspaceView('preview'); setActiveTab('build'); }}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-200 ${
                  workspaceView === 'preview' ? 'bg-white text-cyan-700 shadow-xs ring-1 ring-cyan-500/25' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Monitor size={13} />
                {t.toolbar.preview}
              </button>
              <button
                onClick={() => { setWorkspaceView('code'); setActiveTab('build'); }}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-200 ${
                  workspaceView === 'code' ? 'bg-white text-cyan-700 shadow-xs ring-1 ring-cyan-500/25' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Code2 size={13} />
                {t.toolbar.code}
                {orderedFilePaths.length > 1 && (
                  <span className="rounded-full bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-indigo-700">
                    {orderedFilePaths.length}
                  </span>
                )}
              </button>
            </div>

            {/* Free Builds Pill */}
            {byokConfig ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/80 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                <InfinityIcon size={12} className="text-emerald-600" />
                <span className="hidden sm:inline">{t.credits.byokFreeUnlimited}</span>
                <span className="sm:hidden">{t.credits.byokFreeShort}</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setRequiredRewardCost(null);
                  setShowAdRewardModal(true);
                }}
                title={t.credits.addMoreBtn.replace('{amount}', '3.0')}
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/85 px-2.5 py-1 text-[11px] font-bold tabular-nums text-emerald-800 transition-all hover:border-emerald-300 hover:bg-emerald-100/80"
              >
                <Sparkles size={12} className="text-emerald-600" />
                <span>
                  {formatCredits(buildCredits)} <span className="hidden sm:inline">{t.credits.freeBuildsLabel}</span>
                </span>
                <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[9.5px] font-bold text-white">
                  +3.0
                </span>
              </button>
            )}

            {/* Builder Email Pill */}
            <button
              type="button"
              onClick={() => setShowEmailModal(true)}
              title={
                userEmail
                  ? `${userEmail} (click to switch builder email)`
                  : 'Set your builder email for free default AI builds'
              }
              className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all xl:inline-flex ${
                userEmail
                  ? 'border-slate-200 bg-slate-50/80 text-slate-600 hover:border-indigo-300 hover:bg-indigo-50/60 hover:text-indigo-700'
                  : 'border-indigo-200 bg-indigo-50/80 text-indigo-700 hover:border-indigo-300 hover:bg-indigo-100/70'
              }`}
            >
              <Mail size={12} className={userEmail ? 'text-slate-500' : 'text-indigo-600'} />
              <span className="max-w-[130px] truncate">{userEmail || t.toolbar.unlockEmail}</span>
            </button>

            <div className="ms-auto flex items-center gap-1.5">
              <button
                onClick={handleRunPreview}
                disabled={!gameCode}
                title={t.toolbar.run}
                className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm shadow-emerald-500/25 transition-all duration-150 hover:-translate-y-0.5 hover:brightness-105 hover:shadow-md active:translate-y-0 active:scale-[0.98] disabled:opacity-40 disabled:hover:translate-y-0"
              >
                <Play size={12} />
                <span className="hidden lg:inline">{t.toolbar.run}</span>
              </button>
              <button
                onClick={handleRunPreview}
                disabled={!gameCode}
                title={t.toolbar.restart}
                className="flex items-center gap-1.5 rounded-full border border-sky-200/90 bg-sky-50/80 px-3 py-1.5 text-xs font-semibold text-sky-700 shadow-2xs transition-all duration-150 hover:-translate-y-0.5 hover:border-sky-300 hover:bg-sky-100 hover:text-sky-900 active:scale-[0.97] disabled:opacity-40 disabled:hover:translate-y-0"
              >
                <RotateCcw size={12} />
                <span className="hidden lg:inline">{t.toolbar.restart}</span>
              </button>
              <button
                onClick={handleUndoEdit}
                disabled={codeHistory.length === 0 || loading}
                title={t.toolbar.undoEdit}
                className="flex items-center gap-1.5 rounded-full border border-sky-200/90 bg-sky-50/80 px-3 py-1.5 text-xs font-semibold text-sky-700 shadow-2xs transition-all duration-150 hover:-translate-y-0.5 hover:border-sky-300 hover:bg-sky-100 hover:text-sky-900 active:scale-[0.97] disabled:opacity-40 disabled:hover:translate-y-0"
              >
                <Undo2 size={12} />
                <span className="hidden lg:inline">{t.toolbar.undoEdit}</span>
              </button>
              <button
                onClick={handleToggleFullscreen}
                title={isFullscreen ? t.toolbar.exitFullscreen : t.toolbar.fullscreen}
                className="flex items-center gap-1.5 rounded-full border border-sky-200/90 bg-sky-50/80 px-3 py-1.5 text-xs font-semibold text-sky-700 shadow-2xs transition-all duration-150 hover:-translate-y-0.5 hover:border-sky-300 hover:bg-sky-100 hover:text-sky-900 active:scale-[0.97]"
              >
                {isFullscreen ? <Minimize size={12} /> : <Maximize size={12} />}
                <span className="hidden lg:inline">{isFullscreen ? t.toolbar.exitFullscreen : t.toolbar.fullscreen}</span>
              </button>
              <LanguageSwitcher variant="header" />
              <button
                type="button"
                onClick={() => setShowByokModal(true)}
                title={
                  byokConfig
                    ? `Using your ${getByokProviderLabel(byokConfig.provider)} key (click to manage or clear)`
                    : 'Optional: Use your own free Gemini, Groq, or OpenRouter API key'
                }
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all ${
                  byokConfig
                    ? 'border-indigo-300 bg-indigo-50 text-indigo-700 hover:border-indigo-400 hover:bg-indigo-100/70'
                    : 'border-slate-200/90 bg-slate-50/90 text-slate-600 hover:border-indigo-300 hover:bg-indigo-50/60 hover:text-indigo-700'
                }`}
              >
                <span>🔑 API Keys (Optional)</span>
                {byokConfig && (
                  <span className="rounded-full bg-indigo-600 px-1.5 py-0.5 text-[9.5px] font-bold text-white">
                    {getByokProviderLabel(byokConfig.provider)}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Error banner with retry */}
          {error && (
            <div className="flex flex-wrap items-center gap-3 border-b border-red-200 bg-red-50 px-5 py-2.5">
              <AlertCircle size={17} className="shrink-0 text-red-600" />
              <p className="min-w-[200px] flex-1 text-xs font-medium text-red-700">{error}</p>
              {isTokenErrorBanner && (
                <button
                  type="button"
                  onClick={() => setShowByokModal(true)}
                  className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-all hover:brightness-110"
                >
                  <KeyRound size={12} />
                  <span>{t.credits.openKeysBtn}</span>
                </button>
              )}
              <button
                onClick={handleRetry}
                disabled={loading}
                className="flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-40"
              >
                <RotateCcw size={12} />
                Retry
              </button>
              <button
                onClick={() => {
                  setError('');
                  setIsTokenErrorBanner(false);
                }}
                className="text-red-500 transition-colors hover:text-red-700"
              >
                <X size={16} />
              </button>
            </div>
          )}

          {/* Tab content */}
          <div className="relative flex-1 overflow-hidden">
            {activeTab === 'build' && (
              <>
                <div className={workspaceView === 'preview' ? 'absolute inset-0' : 'hidden'}>
                  <PreviewFrame
                    key={reloadKey}
                    code={gameCode}
                    files={virtualFiles}
                    loading={loading}
                    hasGenerated={hasGenerated}
                    creationType={creationType}
                    onPublish={() => setShowPublish(true)}
                    onRetry={handleRetry}
                    hasError={!!error}
                    prompt={prompt || lastPrompt}
                    onFilesRepaired={handleFilesRepaired}
                    onAutoHealLog={handleAutoHealLog}
                  />
                </div>
                {workspaceView === 'code' && (
                  <div className="absolute inset-0 flex bg-white">
                    {/* Virtual Files Tree */}
                    <div className="flex w-56 shrink-0 flex-col border-r border-[#E2E8F0] bg-[#F8FAFC]">
                      <div className="flex items-center justify-between border-b border-[#E2E8F0] px-3 py-2.5">
                        <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          <FolderOpen size={12} className="text-indigo-600" />
                          {t.toolbar.files}
                        </span>
                        <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-500 ring-1 ring-[#E2E8F0]">
                          {orderedFilePaths.length}
                        </span>
                      </div>
                      <div className="flex-1 space-y-0.5 overflow-y-auto p-2">
                        {orderedFilePaths.length === 0 ? (
                          <p className="px-2 py-3 text-[11px] text-slate-400">No files generated yet</p>
                        ) : (
                          orderedFilePaths.map(filePath => {
                            const active = filePath === activeFileKey;
                            return (
                              <button
                                key={filePath}
                                onClick={() => setSelectedFilePath(filePath)}
                                className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-start text-xs transition-colors ${
                                  active
                                    ? 'bg-indigo-50 font-semibold text-indigo-700 ring-1 ring-indigo-200'
                                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                                }`}
                              >
                                <FileCode2
                                  size={13}
                                  className={`shrink-0 ${active ? 'text-indigo-600' : 'text-slate-400'}`}
                                />
                                <span className="truncate">{filePath}</span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>

                    {/* Selected File Viewer */}
                    <div className="flex min-w-0 flex-1 flex-col bg-white">
                      <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5">
                        <span className="truncate text-xs font-semibold text-slate-600">
                          {activeFileKey || 'No code generated yet'}
                        </span>
                        <button
                          onClick={handleCopyCode}
                          disabled={!activeFileContent}
                          className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold shadow-2xs transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.97] disabled:opacity-40 disabled:hover:translate-y-0 ${
                            copiedCode
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                              : 'border-sky-200/90 bg-sky-50/80 text-sky-700 hover:border-sky-300 hover:bg-sky-100 hover:text-sky-900'
                          }`}
                        >
                          {copiedCode ? <Check size={12} /> : <Copy size={12} />}
                          {copiedCode ? t.toolbar.copied : t.toolbar.copy}
                        </button>
                      </div>
                      <pre className="flex-1 overflow-auto bg-white p-4 text-[11px] leading-relaxed text-slate-700">
                        <code>
                          {activeFileContent ||
                            '// Describe any app, website, tool, or game in the chat panel to generate multi-file project code here'}
                        </code>
                      </pre>
                    </div>
                  </div>
                )}
              </>
            )}
            {activeTab === 'plan' && (
              <PlanTab
                creationType={creationType}
                planMessages={planMessages}
                onPlanMessagesChange={nextPlan => {
                  updatePlan(nextPlan);
                  if (currentProjectIdRef.current) {
                    updateProjectPlanMessages(currentProjectIdRef.current, nextPlan);
                  }
                }}
                onSendToBuilder={handleSendPlanPromptToBuilder}
                builderBusy={loading}
                onRequireEmail={() => {
                  pendingBuildRef.current = null;
                  setHasPendingBuild(false);
                  setShowEmailModal(true);
                }}
              />
            )}
            {activeTab === 'feed' && (
              <SocialFeed
                creationType={creationType}
                publishedProjects={publishedProjects}
                projectVotes={projectVotes}
                onAddComment={addPublishedComment}
                onPlayProject={recordPlay}
                onRateProject={rateProject}
                onShareProject={recordShare}
              />
            )}
            {activeTab === 'channel' && (
              <ChannelView
                channelProfile={channelProfile}
                publishedProjects={publishedProjects}
                projectVotes={projectVotes}
                analytics={channelAnalytics}
                savedProjects={projects}
                onUpdateProfile={updateChannelProfile}
                onPlayProject={recordPlay}
                onRateProject={rateProject}
                onShareProject={recordShare}
                onAddComment={addPublishedComment}
                onUpdatePublished={updatePublishedProject}
                onDeletePublished={deletePublishedProject}
                onQuickPublishSaved={publishProject}
                onGoToCreate={handleCreateNew}
              />
            )}
            {activeTab === 'play' && (
              <PlayArcadeView
                publishedProjects={publishedProjects}
                projectVotes={projectVotes}
                commentLikes={commentLikes}
                defaultAuthor={channelProfile.name}
                onPlayProject={recordPlay}
                onRateProject={rateProject}
                onShareProject={recordShare}
                onAddComment={addPublishedComment}
                onToggleCommentLike={toggleCommentLike}
                onAddCommentReply={addPublishedCommentReply}
                onEditComment={editPublishedComment}
                onDeleteComment={deletePublishedComment}
                onUpdatePublished={updatePublishedProject}
                onDeletePublished={deletePublishedProject}
                onGoToCreate={handleCreateNew}
              />
            )}
            {activeTab === 'projects' && (
              <ProjectsTab
                creationType={creationType}
                projects={projects}
                activeProjectId={currentProjectId}
                loading={projectsLoading}
                error={projectsError}
                onLoadProject={handleLoadProject}
                onDeleteProject={handleDeleteProject}
                onRenameProject={handleRenameProject}
                onCreateNew={handleCreateNew}
              />
            )}
          </div>

          {/* Slim Non-Blocking Google-Ads-Ready Bottom Banner */}
          <BannerAdSlot />
        </main>
      </div>

      {/* Modals */}
      <EmailUnlockModal
        open={showEmailModal}
        hasPendingBuild={hasPendingBuild}
        onClose={() => {
          setShowEmailModal(false);
          setHasPendingBuild(false);
          pendingBuildRef.current = null;
          pendingPlanRef.current = null;
        }}
        onUnlocked={() => {
          setShowEmailModal(false);
          setHasPendingBuild(false);
          const pending = pendingBuildRef.current;
          const pendingPlan = pendingPlanRef.current;
          pendingBuildRef.current = null;
          pendingPlanRef.current = null;
          if (pending) {
            setTimeout(() => {
              void runGeneration(pending.prompt, pending.attachments);
            }, 0);
          } else if (pendingPlan) {
            setTimeout(() => {
              void handleSendPlan(pendingPlan);
            }, 0);
          }
        }}
      />
      <ByokApiKeyModal open={showByokModal} onClose={() => setShowByokModal(false)} />
      <AdRewardModal
        open={showAdRewardModal}
        currentCredits={buildCredits}
        requiredCost={requiredRewardCost}
        rateLimitReached={rateLimitReached}
        hasPendingBuild={Boolean(pendingBuildRef.current)}
        onOpenApiKeys={() => {
          setRateLimitReached(false);
          setShowByokModal(true);
        }}
        onClose={() => {
          setShowAdRewardModal(false);
          setRateLimitReached(false);
          setRequiredRewardCost(null);
          setHasPendingBuild(false);
          pendingBuildRef.current = null;
        }}
        onRewardGranted={(added, nextBalance) => {
          const pending = pendingBuildRef.current;
          pendingBuildRef.current = null;
          setRequiredRewardCost(null);
          setRateLimitReached(false);
          setHasPendingBuild(false);
          showSuccessRewardToast(added);
          if (pending) {
            const cost = calculatePromptCost(pending.prompt, {
              mode: 'build',
              hasByokKey: Boolean(getStoredByokConfig()),
            }).cost;
            if (nextBalance >= cost) {
              setTimeout(() => {
                void runGeneration(pending.prompt, pending.attachments);
              }, 0);
            }
          }
        }}
      />
      <SettingsModal
        open={showSettings}
        onClose={() => {
          setShowSettings(false);
        }}
        onOpenRewardModal={() => {
          setRequiredRewardCost(null);
          setShowAdRewardModal(true);
        }}
      />
      <PublishModal
        open={showPublish}
        onClose={() => setShowPublish(false)}
        onPublish={handlePublish}
        creationType={creationType}
        defaultCreator={channelProfile.name}
        defaultDesc={lastPrompt || prompt}
        previewCode={gameCode}
      />
      <WelcomeModal open={showWelcome} />
      {rewardToast && (
        <div
          role="status"
          className="fixed bottom-12 end-5 z-[70] flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-white px-4 py-3 text-xs font-bold text-emerald-800 shadow-xl shadow-emerald-500/15"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-white">
            <Check size={13} />
          </span>
          <span>{rewardToast}</span>
        </div>
      )}
    </div>
  );
}
