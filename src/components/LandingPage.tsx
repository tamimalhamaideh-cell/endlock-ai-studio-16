import { useState, useRef, useEffect } from 'react';
import {
  ArrowRight,
  Sparkles,
  Plus,
  Upload,
  FolderOpen,
  Clock,
  Pencil,
  Trash2,
  Check,
  X,
  Gamepad2,
  Smartphone,
  Infinity as InfinityIcon,
  Mic,
  MicOff,
  FileCode2,
  Tv,
} from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageContext';
import { useVoiceInput } from '@/hooks/useVoiceInput';
import { PROMPT_ATTACHMENT_ACCEPT, readPromptFiles } from '@/utils/promptMedia';
import { ChannelView } from '@/components/ChannelView';
import { PlayArcadeView } from '@/components/PlayArcadeView';
import { BannerAdSlot } from '@/components/AdRewardModal';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { FEATURED_ARCADE_SAMPLES } from '@/data/arcadeSamples';
import {
  WELCOME_BUILD_CREDITS,
  calculatePromptCost,
  formatCredits,
} from '@/utils/buildCredits';
import type { ChannelAnalyticsTotals } from '@/hooks/useCreatorChannel';
import type {
  ChannelProfile,
  CreationType,
  ProjectVote,
  PromptAttachment,
  PublishedProject,
  SavedProject,
} from '@/types';

interface LandingPageProps {
  onBuild: (prompt: string, attachments?: PromptAttachment[]) => void;
  onNewProject: () => void;
  onImportHtml: (title: string, htmlCode: string) => void;
  projects: SavedProject[];
  onLoadProject: (project: SavedProject) => void;
  onRenameProject: (id: string, title: string) => void;
  onDeleteProject: (id: string) => void;
  channelProfile: ChannelProfile;
  publishedProjects: PublishedProject[];
  projectVotes: Record<string, ProjectVote>;
  commentLikes?: Record<string, boolean>;
  channelAnalytics: ChannelAnalyticsTotals;
  onUpdateChannelProfile: (updates: Partial<ChannelProfile>) => void;
  onPlayPublishedProject: (projectId: string) => void;
  onRatePublishedProject: (projectId: string, vote: ProjectVote) => void;
  onSharePublishedProject: (projectId: string) => void;
  onAddPublishedComment: (projectId: string, text: string, author?: string) => void;
  onToggleCommentLike?: (projectId: string, commentId: string, replyId?: string) => void;
  onAddPublishedCommentReply?: (
    projectId: string,
    commentId: string,
    text: string,
    author?: string
  ) => void;
  onEditPublishedComment?: (
    projectId: string,
    commentId: string,
    text: string,
    replyId?: string
  ) => void;
  onDeletePublishedComment?: (
    projectId: string,
    commentId: string,
    replyId?: string
  ) => void;
  onUpdatePublishedProject?: (
    projectId: string,
    updates: { title?: string; desc?: string; coverImage?: string | null }
  ) => void;
  onDeletePublishedProject: (projectId: string) => void;
  onQuickPublishSaved: (input: {
    title: string;
    creator?: string;
    desc: string;
    code: string;
    creationType: CreationType;
    coverImage?: string;
  }) => void;
  onOpenApiKeys?: () => void;
  byokProviderLabel?: string | null;
  buildCredits?: number;
  onOpenRewardModal?: () => void;
}

type HomeTab = 'new' | 'projects' | 'channel' | 'play';

function formatLastEdited(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Recently';
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHr = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHr / 24);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHr < 24) return `${diffHr}h ago`;
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatExactDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function extractHtmlTitle(html: string, fallbackName: string): string {
  const match = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  const extracted = match?.[1]?.trim();
  if (extracted) return extracted.slice(0, 60);
  return fallbackName.replace(/\.(html|htm)$/i, '').trim() || 'Imported Project';
}

export function LandingPage({
  onBuild,
  onNewProject,
  onImportHtml,
  projects,
  onLoadProject,
  onRenameProject,
  onDeleteProject,
  channelProfile,
  publishedProjects,
  projectVotes,
  commentLikes,
  channelAnalytics,
  onUpdateChannelProfile,
  onPlayPublishedProject,
  onRatePublishedProject,
  onSharePublishedProject,
  onAddPublishedComment,
  onToggleCommentLike,
  onAddPublishedCommentReply,
  onEditPublishedComment,
  onDeletePublishedComment,
  onUpdatePublishedProject,
  onDeletePublishedProject,
  onQuickPublishSaved,
  onOpenApiKeys,
  byokProviderLabel,
  buildCredits = WELCOME_BUILD_CREDITS,
  onOpenRewardModal,
}: LandingPageProps) {
  const [activeTab, setActiveTab] = useState<HomeTab>('new');
  const [prompt, setPrompt] = useState('');
  const [attachments, setAttachments] = useState<PromptAttachment[]>([]);
  const [attachError, setAttachError] = useState('');
  const [importError, setImportError] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const attachInputRef = useRef<HTMLInputElement>(null);
  const editInputRef = useRef<HTMLInputElement>(null);
  const { t } = useLanguage();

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
      setPrompt(prev => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken));
    },
  });

  useEffect(() => {
    if (editingId && editInputRef.current) {
      editInputRef.current.focus();
      editInputRef.current.select();
    }
  }, [editingId]);

  const sortedProjects = [...projects].sort(
    (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
  );

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError('');
    try {
      const content = await file.text();
      if (!content.trim() || !content.includes('<')) {
        setImportError('Please select a valid .html game or app file.');
        return;
      }
      const title = extractHtmlTitle(content, file.name);
      onImportHtml(title, content);
    } catch {
      setImportError('Could not read the selected .html file.');
    }
  };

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

  const canSubmit = Boolean(prompt.trim() || attachments.length > 0);
  const promptCost = calculatePromptCost(prompt, {
    mode: 'build',
    hasByokKey: Boolean(byokProviderLabel),
  });

  const handleSubmitBuild = () => {
    if (!canSubmit) return;
    if (isRecording) stopRecording();
    const finalPrompt =
      prompt.trim() || 'Build a complete app or game inspired by the attached reference file(s)';
    onBuild(finalPrompt, attachments.length > 0 ? attachments : undefined);
  };

  const handleStartRename = (project: SavedProject) => {
    setConfirmDeleteId(null);
    setEditingId(project.id);
    setEditTitle(project.title);
  };

  const handleConfirmRename = () => {
    if (editingId && editTitle.trim()) {
      onRenameProject(editingId, editTitle.trim());
    }
    setEditingId(null);
    setEditTitle('');
  };

  return (
    <div className="flex min-h-screen w-screen flex-col bg-[#F8FAFC] text-slate-900 md:h-screen md:flex-row md:overflow-hidden">
      {/* Left Navigation Sidebar */}
      <aside className="flex shrink-0 flex-col border-b border-slate-200/90 bg-white/95 backdrop-blur-md md:h-screen md:w-72 md:border-b-0 md:border-r">
        {/* Studio Brand + Free Badge */}
        <div className="border-b border-slate-200/80 px-5 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 via-violet-600 to-cyan-500 shadow-md shadow-indigo-500/25">
              <Sparkles size={19} className="text-white" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
                Endlock <span className="bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent">AI</span>
              </h1>
              <p className="text-[11px] font-medium text-slate-500">{t.landing.studioTagline}</p>
            </div>
            <LanguageSwitcher variant="header" className="ms-auto md:hidden" />
          </div>

          <div className="mt-3.5">
            {byokProviderLabel ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-500 via-teal-500 to-indigo-600 px-3 py-1 text-[11px] font-bold text-white shadow-sm shadow-indigo-500/15">
                <InfinityIcon size={12} />
                {t.credits.byokFreeUnlimited}
              </span>
            ) : (
              <button
                type="button"
                onClick={onOpenRewardModal}
                title={t.credits.getMoreTitle.replace('{amount}', '3.0')}
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-500 via-teal-500 to-indigo-600 px-3 py-1 text-[11px] font-bold tabular-nums text-white shadow-sm shadow-indigo-500/15 transition-all hover:brightness-105"
              >
                <Sparkles size={12} />
                {formatCredits(buildCredits)} {t.credits.freeBuildsLabel}
              </button>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="flex gap-2 p-3 md:flex-1 md:flex-col md:gap-1.5 md:p-4" aria-label="Homepage sections">
          <button
            onClick={() => setActiveTab('new')}
            className={`flex flex-1 items-center gap-2.5 rounded-xl px-3.5 py-3 text-left text-xs font-semibold transition-all duration-200 md:flex-none ${
              activeTab === 'new'
                ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/20'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <span className={`flex h-6 w-6 items-center justify-center rounded-lg ${activeTab === 'new' ? 'bg-white/20' : 'bg-indigo-50'}`}>
              <Plus size={14} className={activeTab === 'new' ? 'text-white' : 'text-indigo-600'} />
            </span>
            <span className="flex-1">{t.sidebar.tabNewProject}</span>
          </button>

          <button
            onClick={() => setActiveTab('projects')}
            className={`flex flex-1 items-center gap-2.5 rounded-xl px-3.5 py-3 text-start text-xs font-semibold transition-all duration-200 md:flex-none ${
              activeTab === 'projects'
                ? 'bg-cyan-50/90 text-cyan-900 ring-1 ring-cyan-500/35 shadow-xs'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-lg ${
                activeTab === 'projects' ? 'bg-cyan-500/15 text-cyan-700' : 'bg-slate-100 text-slate-500'
              }`}
            >
              <FolderOpen size={14} />
            </span>
            <span className="flex-1">{t.sidebar.tabProjects}</span>
            <span
              className={`inline-flex min-w-[22px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                activeTab === 'projects'
                  ? 'bg-cyan-600 text-white'
                  : 'bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200/70'
              }`}
            >
              {sortedProjects.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('channel')}
            className={`flex flex-1 items-center gap-2.5 rounded-xl px-3.5 py-3 text-start text-xs font-semibold transition-all duration-200 md:flex-none ${
              activeTab === 'channel'
                ? 'bg-indigo-50/90 text-indigo-900 ring-1 ring-indigo-500/35 shadow-xs'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-lg ${
                activeTab === 'channel' ? 'bg-indigo-500/15 text-indigo-700' : 'bg-slate-100 text-slate-500'
              }`}
            >
              <Tv size={14} />
            </span>
            <span className="flex-1">{t.sidebar.tabChannel}</span>
            <span
              className={`inline-flex min-w-[22px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                activeTab === 'channel'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200/70'
              }`}
            >
              {publishedProjects.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('play')}
            className={`flex flex-1 items-center gap-2.5 rounded-xl px-3.5 py-3 text-start text-xs font-semibold transition-all duration-200 md:flex-none ${
              activeTab === 'play'
                ? 'bg-violet-50/90 text-violet-900 ring-1 ring-violet-500/35 shadow-xs'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-lg ${
                activeTab === 'play' ? 'bg-violet-500/15 text-violet-700' : 'bg-slate-100 text-slate-500'
              }`}
            >
              <Gamepad2 size={14} />
            </span>
            <span className="flex-1">{t.sidebar.tabPlay}</span>
            <span
              className={`inline-flex min-w-[22px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                activeTab === 'play'
                  ? 'bg-violet-600 text-white'
                  : 'bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200/70'
              }`}
            >
              {publishedProjects.length > 0 ? publishedProjects.length : FEATURED_ARCADE_SAMPLES.length}
            </span>
          </button>
        </nav>

        {/* Sidebar Bottom Note */}
        <div className="hidden border-t border-slate-200/80 px-5 py-3.5 md:block">
          <p className="text-[11px] font-medium text-slate-400">
            {t.landing.zeroKeysNote}
          </p>
        </div>
      </aside>

      {/* Right Main Content Area */}
      <div className="relative flex flex-1 flex-col overflow-y-auto bg-gradient-to-br from-[#F8FAFC] via-white to-indigo-50/40">
        {/* Soft colorful background orbs */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -left-24 -top-24 h-[440px] w-[440px] rounded-full bg-indigo-300/25 blur-[120px]" />
          <div className="absolute -bottom-32 -right-32 h-[440px] w-[440px] rounded-full bg-violet-300/20 blur-[120px]" />
          <div className="absolute left-1/2 top-1/3 h-[280px] w-[380px] -translate-x-1/2 rounded-full bg-cyan-200/25 blur-[100px]" />
        </div>

        {/* Grid overlay */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.32]"
          style={{
            backgroundImage: `linear-gradient(#E2E8F0 1px, transparent 1px), linear-gradient(90deg, #E2E8F0 1px, transparent 1px)`,
            backgroundSize: '56px 56px',
            maskImage: 'radial-gradient(ellipse at center, black 35%, transparent 80%)',
            WebkitMaskImage: 'radial-gradient(ellipse at center, black 35%, transparent 80%)',
          }}
        />

        <div className="relative z-20 flex flex-wrap items-center justify-end gap-2 px-6 pt-4 sm:px-10">
          <LanguageSwitcher variant="header" className="hidden md:block" />
          {!byokProviderLabel && onOpenRewardModal && (
            <button
              type="button"
              onClick={onOpenRewardModal}
              title={t.credits.getMoreTitle.replace('{amount}', '3.0')}
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/90 px-3 py-1 text-[11px] font-bold tabular-nums text-emerald-800 shadow-2xs backdrop-blur-sm transition-all hover:border-emerald-300 hover:bg-emerald-100/80"
            >
              <Sparkles size={12} className="text-emerald-600" />
              <span>{formatCredits(buildCredits)} {t.credits.freeBuildsLabel}</span>
              <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[9.5px] font-bold text-white">
                +3.0
              </span>
            </button>
          )}
          {onOpenApiKeys && (
            <button
              type="button"
              onClick={onOpenApiKeys}
              title={
                byokProviderLabel
                  ? `Using your ${byokProviderLabel} key (click to manage or clear)`
                  : 'Optional: Use your own free Gemini, Groq, or OpenRouter API key'
              }
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold shadow-2xs backdrop-blur-sm transition-all ${
                byokProviderLabel
                  ? 'border-indigo-300 bg-indigo-50/90 text-indigo-700 hover:border-indigo-400 hover:bg-indigo-100/80'
                  : 'border-slate-200/90 bg-white/85 text-slate-600 hover:border-indigo-300 hover:bg-indigo-50/70 hover:text-indigo-700'
              }`}
            >
              <span>{t.sidebar.apiKeysOptional}</span>
              {byokProviderLabel && (
                <span className="rounded-full bg-indigo-600 px-1.5 py-0.5 text-[9.5px] font-bold text-white">
                  {byokProviderLabel}
                </span>
              )}
            </button>
          )}
        </div>

        <main
          className={`relative z-10 mx-auto flex w-full flex-1 flex-col ${
            activeTab === 'channel' || activeTab === 'play'
              ? 'max-w-6xl px-0 py-0'
              : 'max-w-5xl px-6 py-8 sm:px-10 sm:py-10'
          }`}
        >
          {activeTab === 'channel' ? (
            <ChannelView
              channelProfile={channelProfile}
              publishedProjects={publishedProjects}
              projectVotes={projectVotes}
              analytics={channelAnalytics}
              savedProjects={sortedProjects}
              onUpdateProfile={onUpdateChannelProfile}
              onPlayProject={onPlayPublishedProject}
              onRateProject={onRatePublishedProject}
              onShareProject={onSharePublishedProject}
              onAddComment={onAddPublishedComment}
              onUpdatePublished={onUpdatePublishedProject}
              onDeletePublished={onDeletePublishedProject}
              onQuickPublishSaved={onQuickPublishSaved}
              onGoToCreate={() => setActiveTab('new')}
              scrollable={false}
            />
          ) : activeTab === 'play' ? (
            <PlayArcadeView
              publishedProjects={publishedProjects}
              projectVotes={projectVotes}
              commentLikes={commentLikes}
              defaultAuthor={channelProfile.name}
              onPlayProject={onPlayPublishedProject}
              onRateProject={onRatePublishedProject}
              onShareProject={onSharePublishedProject}
              onAddComment={onAddPublishedComment}
              onToggleCommentLike={onToggleCommentLike}
              onAddCommentReply={onAddPublishedCommentReply}
              onEditComment={onEditPublishedComment}
              onDeleteComment={onDeletePublishedComment}
              onUpdatePublished={onUpdatePublishedProject}
              onDeletePublished={onDeletePublishedProject}
              onGoToCreate={() => setActiveTab('new')}
              scrollable={false}
            />
          ) : activeTab === 'new' ? (
            <div className="my-auto mx-auto w-full max-w-2xl">
              {/* Hero Title */}
              <div className="mb-8 text-center">
                <h2 className="mb-3 text-3xl font-extrabold tracking-tight text-slate-900 [text-wrap:balance] sm:text-[2.6rem] sm:leading-[1.12]">
                  {t.landing.headlinePre}{' '}
                  <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-cyan-500 bg-clip-text text-transparent">
                    {t.landing.headlineHighlight}
                  </span>
                </h2>
                <p className="mx-auto max-w-xl text-sm font-medium leading-relaxed text-slate-500 sm:text-[15px]">
                  {t.landing.subheading}
                </p>
              </div>

              {/* Elevated Universal Creator Card */}
              <div className="rounded-3xl bg-gradient-to-br from-indigo-400/45 via-violet-400/40 to-cyan-400/45 p-[1.5px] shadow-[0_24px_60px_-15px_rgba(79,70,229,0.16)] transition-shadow duration-300 hover:shadow-[0_28px_70px_-15px_rgba(79,70,229,0.22)]">
                <div className="rounded-[calc(1.5rem-1.5px)] bg-white/95 p-6 backdrop-blur-xl sm:p-8">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-50 to-violet-50 text-indigo-600 ring-1 ring-indigo-200/70">
                        <Sparkles size={18} />
                      </div>
                      <div>
                        <h3 className="text-base font-bold tracking-tight text-slate-900">
                          {t.landing.startNewProject}
                        </h3>
                        <p className="text-xs text-slate-500">
                          {t.landing.startNewProjectDesc}
                        </p>
                      </div>
                    </div>

                    <button
                      onClick={onNewProject}
                      className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm shadow-emerald-500/20 transition-all duration-150 hover:-translate-y-0.5 hover:brightness-105 hover:shadow-md active:translate-y-0 active:scale-[0.98]"
                    >
                      <Plus size={13} />
                      {t.landing.blankStudio}
                    </button>
                  </div>

                  <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-2 transition-colors focus-within:border-indigo-400 focus-within:bg-white focus-within:ring-4 focus-within:ring-indigo-500/10">
                    {/* Attachment chips */}
                    {attachments.length > 0 && (
                      <div className="mb-2 flex flex-wrap gap-2 px-2 pt-1">
                        {attachments.map(att => (
                          <div
                            key={att.id}
                            className="flex items-center gap-1.5 rounded-xl border border-indigo-200/80 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 shadow-xs"
                          >
                            {att.kind === 'image' && att.dataUrl ? (
                              <img
                                src={att.dataUrl}
                                alt={att.name}
                                className="h-5 w-5 rounded object-cover"
                              />
                            ) : (
                              <FileCode2 size={13} className="text-indigo-600" />
                            )}
                            <span className="max-w-[140px] truncate">{att.name}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveAttachment(att.id)}
                              title="Remove attachment"
                              className="ml-0.5 rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            >
                              <X size={11} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <textarea
                      value={prompt}
                      onChange={e => setPrompt(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter' && !e.shiftKey && canSubmit) {
                          e.preventDefault();
                          handleSubmitBuild();
                        }
                      }}
                      rows={5}
                      autoFocus
                      dir={voiceLang === 'ar-SA' && !prompt ? 'rtl' : 'auto'}
                      placeholder={t.sidebar.promptPlaceholderGame}
                      className="w-full resize-none rounded-xl border-0 bg-transparent px-3 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-none"
                    />

                    {/* Input toolbar: + Attach + Voice (EN/AR) */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0]/80 px-2 pt-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => attachInputRef.current?.click()}
                          title="Attach image (.png, .jpg, .webp) or code/text file (.html, .tsx, .ts, .js, .json, .txt, .md)"
                          className="flex items-center gap-1.5 rounded-full border border-sky-200/90 bg-sky-50/80 px-3 py-1.5 text-xs font-semibold text-sky-700 shadow-2xs transition-all hover:border-sky-300 hover:bg-sky-100 hover:text-sky-900 active:scale-[0.97]"
                        >
                          <Plus size={14} />
                          <span>{t.landing.attach}</span>
                        </button>
                        <input
                          ref={attachInputRef}
                          type="file"
                          multiple
                          accept={PROMPT_ATTACHMENT_ACCEPT}
                          onChange={handleAttachChange}
                          className="hidden"
                        />

                        {isRecording && (
                          <span className="flex items-center gap-1.5 text-[11px] font-medium text-red-600">
                            <span className="relative flex h-2 w-2">
                              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
                              <span className="relative inline-flex h-2 w-2 rounded-full bg-red-600" />
                            </span>
                            {interimText
                              ? interimText
                              : voiceLang === 'ar-SA'
                              ? 'Listening (العربية)...'
                              : 'Listening (EN)...'}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={toggleLanguage}
                          title="Switch voice recognition language (English / Arabic)"
                          className="rounded-full border border-sky-200/90 bg-sky-50/80 px-2.5 py-1.5 text-[11px] font-bold text-sky-700 shadow-2xs transition-all hover:border-sky-300 hover:bg-sky-100 hover:text-sky-900 active:scale-[0.97]"
                        >
                          {voiceLang === 'ar-SA' ? 'AR' : 'EN'}
                        </button>
                        <button
                          type="button"
                          onClick={toggleRecording}
                          title={isRecording ? 'Stop voice input' : 'Speak your app or game idea (EN / AR)'}
                          className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold shadow-2xs transition-all active:scale-[0.97] ${
                            isRecording
                              ? 'border-red-300 bg-red-50 text-red-600 shadow-xs'
                              : 'border-sky-200/90 bg-sky-50/80 text-sky-700 hover:border-sky-300 hover:bg-sky-100 hover:text-sky-900'
                          }`}
                        >
                          {isRecording ? <MicOff size={14} /> : <Mic size={14} />}
                          <span>{isRecording ? t.landing.stopVoice : t.landing.voice}</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {(attachError || voiceError) && (
                    <p className="mt-2 text-xs font-medium text-amber-600">
                      {attachError || voiceError}
                    </p>
                  )}

                  <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
                    <button
                      onClick={handleSubmitBuild}
                      disabled={!canSubmit}
                      className="group flex flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition-all duration-150 hover:-translate-y-0.5 hover:brightness-110 hover:shadow-xl hover:shadow-indigo-500/35 active:translate-y-0 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0 disabled:shadow-none"
                    >
                      <span>{t.landing.buildGame}</span>
                      <span
                        title={promptCost.tierHint}
                        className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold tabular-nums ${
                          promptCost.isFree
                            ? 'bg-emerald-400/25 text-emerald-50 ring-1 ring-emerald-300/40'
                            : promptCost.tier === 'heavy'
                            ? 'bg-amber-400/25 text-amber-50 ring-1 ring-amber-300/40'
                            : 'bg-white/20 text-white'
                        }`}
                      >
                        {promptCost.isFree
                          ? t.credits.freeByok
                          : `${t.credits.costPrefix} ${formatCredits(promptCost.cost)}`}
                      </span>
                      <ArrowRight size={16} className="transition-transform duration-200 group-hover:translate-x-1" />
                    </button>

                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="flex items-center justify-center gap-2 rounded-full border border-sky-200/90 bg-sky-50/80 px-5 py-3.5 text-sm font-semibold text-sky-700 shadow-2xs transition-all duration-150 hover:-translate-y-0.5 hover:border-sky-300 hover:bg-sky-100 hover:text-sky-900 active:translate-y-0 active:scale-[0.98]"
                    >
                      <Upload size={15} />
                      {t.landing.importHtml}
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".html,.htm,text/html"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </div>

                  {importError && (
                    <p className="mt-3 text-xs font-medium text-red-600">{importError}</p>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="w-full">
              {/* Your Projects Library Header */}
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-700 ring-1 ring-cyan-500/25">
                    <FolderOpen size={19} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-xl font-bold text-slate-900">{t.landing.yourProjectsTitle}</h2>
                      <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-bold tabular-nums text-indigo-700 ring-1 ring-indigo-200/70">
                        {sortedProjects.length}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      {t.landing.yourProjectsSubtitle}
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setActiveTab('new')}
                  className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-md shadow-indigo-500/25 transition-all duration-150 hover:-translate-y-0.5 hover:brightness-110 hover:shadow-lg active:translate-y-0 active:scale-[0.98]"
                >
                  <Plus size={14} />
                  {t.sidebar.tabNewProject}
                </button>
              </div>

              {/* Saved Project Cards Grid */}
              {sortedProjects.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 bg-white/90 px-6 py-16 text-center shadow-xs">
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                    <FolderOpen size={24} />
                  </div>
                  <p className="text-base font-semibold text-slate-700">{t.landing.noProjectsTitle}</p>
                  <p className="mt-1 max-w-md text-xs text-slate-500">
                    {t.landing.noProjectsDesc}
                  </p>
                  <button
                    onClick={() => setActiveTab('new')}
                    className="mt-5 flex items-center gap-1.5 rounded-full bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 px-5 py-2.5 text-xs font-semibold text-white shadow-md shadow-indigo-500/25 transition-all duration-150 hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.98]"
                  >
                    <Sparkles size={14} />
                    {t.landing.buildGame}
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {sortedProjects.map(project => {
                    const isGame = project.creation_type === 'game';
                    const isEditing = editingId === project.id;
                    const isConfirmingDelete = confirmDeleteId === project.id;

                    return (
                      <div
                        key={project.id}
                        className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300/80 hover:shadow-lg hover:shadow-indigo-500/10"
                      >
                        <div>
                          <div className="mb-4 flex items-start gap-3">
                            <div
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                                isGame ? 'bg-indigo-50 text-indigo-600' : 'bg-emerald-50 text-emerald-600'
                              }`}
                            >
                              {isGame ? <Gamepad2 size={17} /> : <Smartphone size={17} />}
                            </div>
                            <div className="min-w-0 flex-1">
                              {isEditing ? (
                                <div className="flex items-center gap-1">
                                  <input
                                    ref={editInputRef}
                                    value={editTitle}
                                    onChange={e => setEditTitle(e.target.value)}
                                    onKeyDown={e => {
                                      if (e.key === 'Enter') handleConfirmRename();
                                      if (e.key === 'Escape') {
                                        setEditingId(null);
                                        setEditTitle('');
                                      }
                                    }}
                                    className="w-full rounded-lg border border-indigo-300 bg-white px-2 py-1 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                                  />
                                  <button
                                    onClick={handleConfirmRename}
                                    title="Save name"
                                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-emerald-50 text-emerald-600 hover:bg-emerald-100"
                                  >
                                    <Check size={13} />
                                  </button>
                                  <button
                                    onClick={() => {
                                      setEditingId(null);
                                      setEditTitle('');
                                    }}
                                    title="Cancel"
                                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-500 hover:bg-slate-200"
                                  >
                                    <X size={13} />
                                  </button>
                                </div>
                              ) : (
                                <h3 className="truncate text-sm font-bold text-slate-900" title={project.title}>
                                  {project.title}
                                </h3>
                              )}
                              <div
                                className="mt-1 flex items-center gap-1 text-[11px] text-slate-400"
                                title={formatExactDate(project.updated_at)}
                              >
                                <Clock size={11} />
                                <span>{t.landing.lastEdited} {formatLastEdited(project.updated_at)}</span>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="space-y-2 border-t border-[#F1F5F9] pt-3.5">
                          {isConfirmingDelete ? (
                            <div className="flex items-center gap-2">
                              <span className="flex-1 text-[11px] font-medium text-red-600">{t.projects.deleteConfirm}</span>
                              <button
                                onClick={() => {
                                  onDeleteProject(project.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="rounded-full bg-rose-600 px-3 py-1.5 text-[11px] font-semibold text-white transition-all hover:bg-rose-700 active:scale-[0.98]"
                              >
                                {t.projects.confirm}
                              </button>
                              <button
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-full border border-sky-200/90 bg-sky-50/75 px-3 py-1.5 text-[11px] font-semibold text-sky-700 transition-all hover:border-sky-300 hover:bg-sky-100 active:scale-[0.98]"
                              >
                                {t.projects.cancel}
                              </button>
                            </div>
                          ) : (
                            <>
                              <button
                                onClick={() => onLoadProject(project)}
                                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 px-3.5 py-2.5 text-xs font-semibold text-white shadow-md shadow-indigo-500/25 transition-all duration-150 hover:-translate-y-0.5 hover:brightness-110 hover:shadow-lg hover:shadow-indigo-500/30 active:translate-y-0 active:scale-[0.98]"
                              >
                                {t.landing.continueBuilding}
                              </button>
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() => handleStartRename(project)}
                                  className="flex flex-1 items-center justify-center gap-1.5 rounded-full border border-sky-200/90 bg-sky-50/75 px-3 py-1.5 text-[11px] font-semibold text-sky-700 shadow-2xs transition-all hover:border-sky-300 hover:bg-sky-100 hover:text-sky-900 active:scale-[0.97]"
                                >
                                  <Pencil size={11} />
                                  {t.projects.rename}
                                </button>
                                <button
                                  onClick={() => {
                                    setEditingId(null);
                                    setConfirmDeleteId(project.id);
                                  }}
                                  className="flex flex-1 items-center justify-center gap-1.5 rounded-full border border-sky-200/90 bg-sky-50/75 px-3 py-1.5 text-[11px] font-semibold text-slate-600 shadow-2xs transition-all hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 active:scale-[0.97]"
                                >
                                  <Trash2 size={11} />
                                  {t.projects.delete}
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </main>

        {/* Slim Google-Ads-Ready Footer Banner */}
        <BannerAdSlot className="relative z-10 mt-auto" />
      </div>
    </div>
  );
}
