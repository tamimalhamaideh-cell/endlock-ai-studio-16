import { useState, useCallback, useEffect, useRef } from 'react';
import { AlertCircle, X, RotateCcw, Play, Maximize, Minimize, Code2, Monitor, Copy, Check, Undo2 } from 'lucide-react';
import { LandingPage } from '@/components/LandingPage';
import { DashboardSidebar } from '@/components/DashboardSidebar';
import { PreviewFrame } from '@/components/PreviewFrame';
import { PlanTab } from '@/components/PlanTab';
import { SocialFeed } from '@/components/SocialFeed';
import { ProjectsTab } from '@/components/ProjectsTab';
import { SettingsModal } from '@/components/SettingsModal';
import { PublishModal } from '@/components/PublishModal';
import { WelcomeModal } from '@/components/WelcomeModal';
import { OutOfCreditsModal } from '@/components/OutOfCreditsModal';
import { ExportSummerModal } from '@/components/ExportSummerModal';
import { useLanguage } from '@/i18n/LanguageContext';
import { useProjects } from '@/hooks/useProjects';
import { useCredits } from '@/hooks/useCredits';
import { generateCode } from '@/services/aiService';
import type { CreationType, TabId, PublishedProject, Comment, SavedProject } from '@/types';

const CREATION_KEY = 'endlock_creation_type';

const GRADIENTS = [
  'from-cyan-500/20 to-blue-500/20',
  'from-emerald-500/20 to-teal-500/20',
  'from-purple-500/20 to-pink-500/20',
  'from-orange-500/20 to-red-500/20',
  'from-yellow-500/20 to-orange-500/20',
  'from-indigo-500/20 to-blue-500/20',
];

function genId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export default function App() {
  const { showWelcome } = useLanguage();
  const {
    projects,
    loading: projectsLoading,
    error: projectsError,
    saveProject,
    deleteProject,
    renameProject,
  } = useProjects();

  const [creationType, setCreationType] = useState<CreationType | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>('build');
  const [showSettings, setShowSettings] = useState(false);
  const [showPublish, setShowPublish] = useState(false);
  const [loading, setLoading] = useState(false);
  const [gameCode, setGameCode] = useState('');
  const [hasGenerated, setHasGenerated] = useState(false);
  const [error, setError] = useState('');
  const [transitioning, setTransitioning] = useState(false);
  const [publishedProjects, setPublishedProjects] = useState<PublishedProject[]>([]);
  const [prompt, setPrompt] = useState('');
  const [lastPrompt, setLastPrompt] = useState('');
  const [currentProjectId, setCurrentProjectId] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [showOutOfCredits, setShowOutOfCredits] = useState(false);
  const [showSummerExport, setShowSummerExport] = useState(false);
  const [workspaceView, setWorkspaceView] = useState<'preview' | 'code'>('preview');
  const [reloadKey, setReloadKey] = useState(0);
  const [copiedCode, setCopiedCode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const workspaceRef = useRef<HTMLDivElement>(null);
  // Version history: every successful generation/edit pushes the previous code here
  const [codeHistory, setCodeHistory] = useState<string[]>([]);
  // Last prompts sent to Groq (edit requests include the 2 most recent)
  const recentPromptsRef = useRef<string[]>([]);

  const { credits, spendCredits, refillCredits, costPerGeneration, refillAmount } = useCredits();

  const handleSelectCreation = (type: CreationType) => {
    setTransitioning(true);
    setTimeout(() => {
      setCreationType(type);
      localStorage.setItem(CREATION_KEY, type);
      setActiveTab('build');
      setTransitioning(false);
    }, 300);
  };

  // Homepage prompt box: build a game straight from the typed description
  const handleBuildFromLanding = (landingPrompt: string) => {
    setPrompt(landingPrompt);
    handleSelectCreation('game');
    // Give the state a tick to settle, then generate
    setTimeout(() => handleGenerateRef.current(landingPrompt), 350);
  };

  const handleBackToLanding = () => {
    setTransitioning(true);
    setTimeout(() => {
      setCreationType(null);
      localStorage.removeItem(CREATION_KEY);
      setGameCode('');
      setHasGenerated(false);
      setError('');
      setActiveTab('build');
      setPrompt('');
      setLastPrompt('');
      setCurrentProjectId(null);
      setSaveStatus('idle');
      setTransitioning(false);
    }, 300);
  };

  const runGeneration = useCallback(
    async (genPrompt: string) => {
      if (!creationType) return;

      if (credits < costPerGeneration) {
        setShowOutOfCredits(true);
        return;
      }

      const spent = spendCredits(costPerGeneration);
      if (!spent) {
        setShowOutOfCredits(true);
        return;
      }

      setLoading(true);
      setError('');
      if (gameCode) setCodeHistory(prev => [...prev, gameCode]);
      if (!gameCode) setGameCode('');
      setPrompt(genPrompt);
      setLastPrompt(genPrompt);

      const result = await generateCode(genPrompt, creationType, gameCode || undefined, [...recentPromptsRef.current]);
      recentPromptsRef.current = [...recentPromptsRef.current.slice(-1), genPrompt];

      if (result.error) {
        setError(result.error);
        setGameCode('');
      } else {
        setGameCode(result.code);
        setHasGenerated(true);
        // Auto-save to database
        setSaveStatus('saving');
        const saved = await saveProject({
          prompt: genPrompt,
          code: result.code,
          creationType,
          existingId: currentProjectId ?? undefined,
        });
        if (saved) {
          setCurrentProjectId(saved.id);
          setSaveStatus('saved');
        } else {
          setSaveStatus('error');
        }
      }

      setLoading(false);
    },
    [creationType, saveProject, currentProjectId, credits, costPerGeneration, spendCredits, gameCode]
  );

  const handleGenerate = useCallback(
    (genPrompt: string) => {
      runGeneration(genPrompt);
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

  const handlePublish = (title: string, creator: string) => {
    if (!creationType || !gameCode) return;

    const project: PublishedProject = {
      id: genId(),
      title,
      creator,
      desc: prompt.slice(0, 100) || (creationType === 'game' ? 'A custom game' : 'A custom app'),
      code: gameCode,
      creationType,
      likes: 0,
      views: 1,
      comments: [],
      createdAt: Date.now(),
      gradient: GRADIENTS[Math.floor(Math.random() * GRADIENTS.length)],
      userCreated: true,
    };

    setPublishedProjects(prev => [project, ...prev]);
    setShowPublish(false);
    setActiveTab('feed');
  };

  const handleAddComment = (projectId: string, text: string) => {
    const comment: Comment = {
      id: genId(),
      author: 'You',
      text,
      createdAt: Date.now(),
    };
    setPublishedProjects(prev =>
      prev.map(p =>
        p.id === projectId ? { ...p, comments: [...p.comments, comment] } : p
      )
    );
  };

  const handleLoadProject = useCallback((project: SavedProject) => {
    setTransitioning(true);
    setTimeout(() => {
      setCreationType(project.creation_type);
      localStorage.setItem(CREATION_KEY, project.creation_type);
      setGameCode(project.code);
      setHasGenerated(true);
      setPrompt(project.prompt);
      setLastPrompt(project.prompt);
      setCurrentProjectId(project.id);
      setError('');
      setSaveStatus('idle');
      setActiveTab('build');
      setTransitioning(false);
    }, 300);
  }, []);

  const handleDeleteProject = useCallback(async (id: string) => {
    const success = await deleteProject(id);
    if (success && id === currentProjectId) {
      setCurrentProjectId(null);
      setGameCode('');
      setHasGenerated(false);
      setPrompt('');
      setLastPrompt('');
    }
  }, [deleteProject, currentProjectId]);

  const handleRenameProject = useCallback(async (id: string, title: string) => {
    await renameProject(id, title);
  }, [renameProject]);

  const handleCreateNew = useCallback(() => {
    setGameCode('');
    setHasGenerated(false);
    setPrompt('');
    setLastPrompt('');
    setCurrentProjectId(null);
    setSaveStatus('idle');
    setActiveTab('build');
  }, []);

  // Clear save status indicator after a few seconds
  useEffect(() => {
    if (saveStatus === 'saved' || saveStatus === 'error') {
      const timer = setTimeout(() => setSaveStatus('idle'), 3000);
      return () => clearTimeout(timer);
    }
  }, [saveStatus]);

  const handleUndoEdit = () => {
    setCodeHistory(prev => {
      if (prev.length === 0) return prev;
      const prevCode = prev[prev.length - 1];
      setGameCode(prevCode);
      setReloadKey(k => k + 1);
      setError('');
      return prev.slice(0, -1);
    });
  };

  const handleRunPreview = () => {
    setWorkspaceView('preview');
    setActiveTab('build');
    setReloadKey(k => k + 1);
  };

  const handleCopyCode = async () => {
    if (!gameCode) return;
    try {
      await navigator.clipboard.writeText(gameCode);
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
        <LandingPage onBuild={handleBuildFromLanding} />
        <WelcomeModal open={showWelcome} />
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
            onGenerate={handleGenerate}
            loading={loading}
            onOpenSettings={() => setShowSettings(true)}
            onBackToLanding={handleBackToLanding}
            prompt={prompt}
            onPromptChange={setPrompt}
            saveStatus={saveStatus}
            projectCount={projects.length}
            credits={credits}
            costPerGeneration={costPerGeneration}
            onOutOfCredits={() => setShowOutOfCredits(true)}
            hasGenerated={hasGenerated}
            onNewGame={handleCreateNew}
            liveCode={gameCode}
          />
        </aside>

        {/* Workspace — right 65% */}
        <main ref={workspaceRef} className="flex h-screen w-[65%] flex-col overflow-hidden bg-[#F8FAFC]">
          {/* Workspace toolbar */}
          <div className="flex shrink-0 items-center gap-2 border-b border-[#E2E8F0] bg-white px-3 py-2">
            <div className="flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-0.5">
              <button
                onClick={() => { setWorkspaceView('preview'); setActiveTab('build'); }}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  workspaceView === 'preview' ? 'bg-cyan-500/15 text-cyan-600 ring-1 ring-cyan-500/30' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Monitor size={13} />
                Preview
              </button>
              <button
                onClick={() => { setWorkspaceView('code'); setActiveTab('build'); }}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  workspaceView === 'code' ? 'bg-cyan-500/15 text-cyan-600 ring-1 ring-cyan-500/30' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Code2 size={13} />
                Code
              </button>
            </div>
            <div className="ml-auto flex items-center gap-1.5">
              <button
                onClick={handleRunPreview}
                disabled={!gameCode}
                title="Play"
                className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-all hover:shadow-md hover:shadow-indigo-500/25 disabled:opacity-40"
              >
                <Play size={12} />
                <span className="hidden lg:inline">Play</span>
              </button>
              <button
                onClick={handleRunPreview}
                disabled={!gameCode}
                title="Restart"
                className="flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900 disabled:opacity-40"
              >
                <RotateCcw size={12} />
                <span className="hidden lg:inline">Restart</span>
              </button>
              <button
                onClick={handleUndoEdit}
                disabled={codeHistory.length === 0 || loading}
                title="Undo Edit"
                className="flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900 disabled:opacity-40"
              >
                <Undo2 size={12} />
                <span className="hidden lg:inline">Undo Edit</span>
              </button>
              <button
                onClick={handleToggleFullscreen}
                title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                className="flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900"
              >
                {isFullscreen ? <Minimize size={12} /> : <Maximize size={12} />}
                <span className="hidden lg:inline">{isFullscreen ? 'Exit' : 'Fullscreen'}</span>
              </button>
            </div>
          </div>

          {/* Error banner with retry */}
          {error && (
            <div className="flex items-center gap-3 border-b border-red-500/20 bg-red-500/10 px-5 py-3">
              <AlertCircle size={18} className="shrink-0 text-red-400" />
              <p className="flex-1 text-sm text-red-300">{error}</p>
              <button
                onClick={handleRetry}
                disabled={loading}
                className="flex items-center gap-1.5 rounded-lg bg-red-500/20 px-3 py-1.5 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/30 disabled:opacity-40"
              >
                <RotateCcw size={12} />
                Retry
              </button>
              <button
                onClick={() => setError('')}
                className="text-red-400 transition-colors hover:text-red-200"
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
                    loading={loading}
                    hasGenerated={hasGenerated}
                    creationType={creationType}
                    onPublish={() => setShowPublish(true)}
                    onRetry={handleRetry}
                    hasError={!!error}
                    prompt={prompt}
                    onOpenSummerExport={() => setShowSummerExport(true)}
                  />
                </div>
                {workspaceView === 'code' && (
                  <div className="absolute inset-0 flex flex-col bg-white">
                    <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5">
                      <span className="text-xs font-medium text-slate-500">
                        {gameCode ? (creationType === 'game' ? 'game.html' : 'app.html') : 'No code generated yet'}
                      </span>
                      <button
                        onClick={handleCopyCode}
                        disabled={!gameCode}
                        className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-all hover:shadow-md hover:shadow-indigo-500/25 disabled:opacity-40"
                      >
                        {copiedCode ? <Check size={12} /> : <Copy size={12} />}
                        {copiedCode ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <pre className="flex-1 overflow-auto bg-white p-4 text-[11px] leading-relaxed text-slate-700">
                      <code>{gameCode || '// Describe your game in the chat panel and generate to see code here'}</code>
                    </pre>
                  </div>
                )}
              </>
            )}
            {activeTab === 'plan' && (
              <PlanTab creationType={creationType} />
            )}
            {activeTab === 'feed' && (
              <SocialFeed
                creationType={creationType}
                publishedProjects={publishedProjects}
                onAddComment={handleAddComment}
              />
            )}
            {activeTab === 'projects' && (
              <ProjectsTab
                creationType={creationType}
                projects={projects}
                loading={projectsLoading}
                error={projectsError}
                onLoadProject={handleLoadProject}
                onDeleteProject={handleDeleteProject}
                onRenameProject={handleRenameProject}
                onCreateNew={handleCreateNew}
              />
            )}
          </div>
        </main>
      </div>

      {/* Modals */}
      <SettingsModal
        open={showSettings}
        onClose={() => setShowSettings(false)}
      />
      <PublishModal
        open={showPublish}
        onClose={() => setShowPublish(false)}
        onPublish={handlePublish}
        creationType={creationType}
      />
      <OutOfCreditsModal
        open={showOutOfCredits}
        onClose={() => setShowOutOfCredits(false)}
        onWatchAd={refillCredits}
        refillAmount={refillAmount}
      />
      <WelcomeModal open={showWelcome} />
      <ExportSummerModal
        open={showSummerExport}
        onClose={() => setShowSummerExport(false)}
        creationType={creationType}
        prompt={prompt}
        code={gameCode}
      />
    </div>
  );
}
