import { useState, useRef, useMemo } from 'react';
import {
  Tv,
  Pencil,
  Upload,
  Trash2,
  Play,
  ThumbsUp,
  ThumbsDown,
  MessageSquare,
  Share2,
  Send,
  X,
  RotateCcw,
  Gamepad2,
  Layers,
  Search,
  Check,
  Sparkles,
  Rocket,
  ChevronDown,
  ChevronUp,
  User,
  Plus,
} from 'lucide-react';
import {
  AVATAR_PRESETS,
  countProjectComments,
  resizeAvatarImage,
  type ChannelAnalyticsTotals,
} from '@/hooks/useCreatorChannel';
import { EditPublishedGameModal } from '@/components/EditPublishedGameModal';
import { PublishModal } from '@/components/PublishModal';
import { useLanguage } from '@/i18n/LanguageContext';
import type {
  ChannelProfile,
  CreationType,
  ProjectVote,
  PublishedProject,
  SavedProject,
} from '@/types';

interface ChannelViewProps {
  channelProfile: ChannelProfile;
  publishedProjects: PublishedProject[];
  projectVotes: Record<string, ProjectVote>;
  analytics: ChannelAnalyticsTotals;
  savedProjects?: SavedProject[];
  onUpdateProfile: (updates: Partial<ChannelProfile>) => void;
  onPlayProject: (projectId: string) => void;
  onRateProject: (projectId: string, vote: ProjectVote) => void;
  onShareProject: (projectId: string) => void;
  onAddComment: (projectId: string, text: string, author?: string) => void;
  onUpdatePublished?: (
    projectId: string,
    updates: { title?: string; desc?: string; coverImage?: string | null }
  ) => void;
  onDeletePublished?: (projectId: string) => void;
  onQuickPublishSaved?: (input: {
    title: string;
    creator?: string;
    desc: string;
    code: string;
    creationType: CreationType;
    coverImage?: string;
  }) => void;
  onGoToCreate?: () => void;
  scrollable?: boolean;
}

function formatMetric(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}k`;
  return n.toLocaleString();
}

function formatRelativeTime(ts: number): string {
  const diffMs = Math.max(0, Date.now() - ts);
  const diffMin = Math.floor(diffMs / 60_000);
  const diffHr = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHr / 24);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHr < 24) return `${diffHr}h ago`;
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'IC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function ChannelAvatar({
  profile,
  size = 'lg',
}: {
  profile: Pick<ChannelProfile, 'name' | 'avatarDataUrl' | 'avatarPresetId'>;
  size?: 'sm' | 'lg';
}) {
  const preset =
    AVATAR_PRESETS.find(p => p.id === profile.avatarPresetId) ?? AVATAR_PRESETS[0];
  const dims = size === 'lg' ? 'h-16 w-16 sm:h-20 sm:w-20 text-xl' : 'h-9 w-9 text-xs';

  if (profile.avatarDataUrl) {
    return (
      <img
        src={profile.avatarDataUrl}
        alt={profile.name}
        className={`${dims} shrink-0 rounded-2xl border border-slate-200 object-cover shadow-xs`}
      />
    );
  }

  return (
    <div
      className={`${dims} flex shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${preset.gradient} font-extrabold tracking-tight ${preset.accent} shadow-sm ring-1 ring-black/5`}
    >
      {getInitials(profile.name)}
    </div>
  );
}

interface ChannelPlayerModalProps {
  project: PublishedProject;
  vote?: ProjectVote;
  channelName: string;
  onClose: () => void;
  onRate: (vote: ProjectVote) => void;
  onShare: () => void;
  onAddComment: (text: string, author?: string) => void;
}

function ChannelPlayerModal({
  project,
  vote,
  channelName,
  onClose,
  onRate,
  onShare,
  onAddComment,
}: ChannelPlayerModalProps) {
  const { t } = useLanguage();
  const [commentText, setCommentText] = useState('');
  const [replayNonce, setReplayNonce] = useState(0);
  const [copiedShare, setCopiedShare] = useState(false);
  const isGame = project.creationType === 'game';

  const handleSubmitComment = () => {
    const trimmed = commentText.trim();
    if (!trimmed) return;
    onAddComment(trimmed, channelName);
    setCommentText('');
  };

  const handleShareClick = () => {
    onShare();
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-5">
      <div className="flex h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-white px-5 py-3.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200/80">
            {isGame ? <Gamepad2 size={18} /> : <Layers size={18} />}
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-sm font-bold text-slate-900 sm:text-base">
              {project.title}
            </h3>
            <p className="truncate text-xs text-slate-500">
              {t.arcade.byPrefix} {project.creator} •{' '}
              <span className="tabular-nums">{formatMetric(project.views)} {t.arcade.playsSuffix}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onRate('like')}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold tabular-nums shadow-2xs transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.98] ${
                vote === 'like'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                  : 'border-sky-200/90 bg-sky-50/80 text-sky-700 hover:border-sky-300 hover:bg-sky-100 hover:text-sky-900'
              }`}
            >
              <ThumbsUp size={13} />
              <span>{formatMetric(project.likes || 0)}</span>
            </button>

            <button
              type="button"
              onClick={() => onRate('dislike')}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold tabular-nums shadow-2xs transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.98] ${
                vote === 'dislike'
                  ? 'border-rose-300 bg-rose-50 text-rose-700'
                  : 'border-sky-200/90 bg-sky-50/80 text-sky-700 hover:border-rose-200 hover:bg-rose-50/80 hover:text-rose-700'
              }`}
            >
              <ThumbsDown size={13} />
              <span>{formatMetric(project.dislikes || 0)}</span>
            </button>

            <button
              type="button"
              onClick={handleShareClick}
              className="inline-flex items-center gap-1.5 rounded-full border border-sky-200/90 bg-sky-50/80 px-3 py-1.5 text-xs font-semibold tabular-nums text-sky-700 shadow-2xs transition-all duration-150 hover:-translate-y-0.5 hover:border-sky-300 hover:bg-sky-100 hover:text-sky-900 active:scale-[0.98]"
            >
              {copiedShare ? <Check size={13} className="text-emerald-600" /> : <Share2 size={13} />}
              <span>{copiedShare ? t.channel.copied : formatMetric(project.shares || 0)}</span>
            </button>

            <button
              type="button"
              onClick={() => setReplayNonce(n => n + 1)}
              title={t.arcade.restart}
              className="inline-flex items-center gap-1.5 rounded-full border border-sky-200/90 bg-sky-50/80 px-3 py-1.5 text-xs font-semibold text-sky-700 shadow-2xs transition-all duration-150 hover:-translate-y-0.5 hover:border-sky-300 hover:bg-sky-100 hover:text-sky-900 active:scale-[0.98]"
            >
              <RotateCcw size={13} />
              <span className="hidden sm:inline">{t.arcade.restart}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close player"
              className="ms-1 flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Playable Viewport + Comments */}
        <div className="flex flex-1 flex-col overflow-hidden lg:flex-row">
          <div className="relative flex-1 bg-slate-950">
            <iframe
              key={`${project.id}-${replayNonce}`}
              title={project.title}
              className="h-full w-full border-0 bg-white"
              sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-forms allow-popups allow-modals allow-presentation"
              srcDoc={project.code}
            />
          </div>

          <aside className="flex h-56 flex-col border-t border-slate-200 bg-white lg:h-auto lg:w-[320px] lg:border-s lg:border-t-0">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600">
                <MessageSquare size={14} className="text-indigo-600" />
                <span>{t.arcade.comments}</span>
              </div>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold tabular-nums text-slate-600">
                {countProjectComments(project.comments)}
              </span>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
              {project.comments.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <MessageSquare size={24} className="mb-2 text-slate-300" />
                  <p className="text-xs font-medium text-slate-500">{t.arcade.noComments}</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {t.arcade.beFirst}
                  </p>
                </div>
              ) : (
                project.comments.map(c => (
                  <div key={c.id} className="rounded-xl border border-slate-100 bg-slate-50/70 p-2.5">
                    <div className="flex gap-2.5">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-indigo-700">
                        <User size={12} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-semibold text-slate-900">
                            {c.author}
                            {c.editedAt && (
                              <span className="ms-1 text-[10px] font-normal text-slate-400">
                                {t.channel.editedTag}
                              </span>
                            )}
                          </span>
                          <span className="shrink-0 text-[10px] tabular-nums text-slate-400">
                            {formatRelativeTime(c.createdAt)}
                          </span>
                        </div>
                        <p className="mt-0.5 break-words text-xs leading-relaxed text-slate-600">
                          {c.text}
                        </p>
                      </div>
                    </div>
                    {c.replies && c.replies.length > 0 && (
                      <div className="mt-2 space-y-1.5 border-t border-slate-200/70 pt-2 ps-4">
                        {c.replies.map(r => (
                          <div key={r.id} className="rounded-lg bg-white px-2.5 py-1.5 text-[11px]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-slate-800">
                                {r.author}
                                {r.editedAt && (
                                  <span className="ms-1 text-[10px] font-normal text-slate-400">
                                    {t.channel.editedTag}
                                  </span>
                                )}
                              </span>
                              <span className="text-[10px] tabular-nums text-slate-400">
                                {formatRelativeTime(r.createdAt)}
                              </span>
                            </div>
                            <p className="mt-0.5 break-words text-slate-600">{r.text}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="border-t border-slate-100 p-3">
              <div className="flex items-center gap-2">
                <input
                  value={commentText}
                  onChange={e => setCommentText(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') handleSubmitComment();
                  }}
                  placeholder={t.channel.addCommentPlaceholder}
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs text-slate-900 placeholder-slate-400 outline-none transition-colors focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-500/15"
                />
                <button
                  type="button"
                  onClick={handleSubmitComment}
                  disabled={!commentText.trim()}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white transition-colors hover:bg-indigo-700 disabled:opacity-40"
                >
                  <Send size={13} />
                </button>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

export function ChannelView({
  channelProfile,
  publishedProjects,
  projectVotes,
  analytics,
  savedProjects = [],
  onUpdateProfile,
  onPlayProject,
  onRateProject,
  onShareProject,
  onAddComment,
  onUpdatePublished,
  onDeletePublished,
  onQuickPublishSaved,
  onGoToCreate,
  scrollable = true,
}: ChannelViewProps) {
  const { t } = useLanguage();
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [draftName, setDraftName] = useState(channelProfile.name);
  const [draftBio, setDraftBio] = useState(channelProfile.bio);
  const [draftAvatarDataUrl, setDraftAvatarDataUrl] = useState<string | undefined>(
    channelProfile.avatarDataUrl
  );
  const [draftPresetId, setDraftPresetId] = useState(channelProfile.avatarPresetId);
  const [photoError, setPhotoError] = useState('');
  const [photoProcessing, setPhotoProcessing] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [openCommentsById, setOpenCommentsById] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editingGameId, setEditingGameId] = useState<string | null>(null);
  const [activePlayerId, setActivePlayerId] = useState<string | null>(null);
  const [showSavedPicker, setShowSavedPicker] = useState(false);
  const [pendingQuickPublish, setPendingQuickPublish] = useState<SavedProject | null>(null);

  const avatarInputRef = useRef<HTMLInputElement>(null);

  const openProfileEditor = () => {
    setDraftName(channelProfile.name);
    setDraftBio(channelProfile.bio);
    setDraftAvatarDataUrl(channelProfile.avatarDataUrl);
    setDraftPresetId(channelProfile.avatarPresetId);
    setPhotoError('');
    setIsEditingProfile(true);
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setPhotoError('Please choose a valid PNG, JPG, or WebP image.');
      return;
    }
    setPhotoError('');
    setPhotoProcessing(true);
    try {
      const resized = await resizeAvatarImage(file);
      setDraftAvatarDataUrl(resized);
    } catch {
      setPhotoError('Could not load that image. Try another photo.');
    } finally {
      setPhotoProcessing(false);
    }
  };

  const handleSaveProfile = () => {
    onUpdateProfile({
      name: draftName.trim() || 'Indie Creator',
      bio: draftBio.trim(),
      avatarDataUrl: draftAvatarDataUrl,
      avatarPresetId: draftPresetId,
    });
    setIsEditingProfile(false);
  };

  const filteredPublished = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return publishedProjects;
    return publishedProjects.filter(
      p =>
        p.title.toLowerCase().includes(q) ||
        p.desc.toLowerCase().includes(q) ||
        p.creator.toLowerCase().includes(q)
    );
  }, [publishedProjects, searchQuery]);

  const unPublishedSaved = useMemo(() => {
    const publishedTitles = new Set(
      publishedProjects.map(p => `${p.title.toLowerCase()}::${p.code.length}`)
    );
    return savedProjects.filter(
      sp => sp.code && !publishedTitles.has(`${sp.title.toLowerCase()}::${sp.code.length}`)
    );
  }, [savedProjects, publishedProjects]);

  const activePlayerProject = activePlayerId
    ? publishedProjects.find(p => p.id === activePlayerId) ?? null
    : null;

  const editingGameProject = editingGameId
    ? publishedProjects.find(p => p.id === editingGameId) ?? null
    : null;

  const handleLaunchGame = (project: PublishedProject) => {
    onPlayProject(project.id);
    setActivePlayerId(project.id);
  };

  const handleShareGame = async (project: PublishedProject) => {
    onShareProject(project.id);
    const shareText = `Play "${project.title}" by ${project.creator} on ${channelProfile.name}'s Endlock Channel — ${window.location.href}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText);
      }
    } catch {
      // Clipboard may be restricted in sandboxed iframe; share counter still updates
    }
    setCopiedId(project.id);
    setTimeout(() => {
      setCopiedId(prev => (prev === project.id ? null : prev));
    }, 2000);
  };

  const toggleCommentsDrawer = (projectId: string) => {
    setOpenCommentsById(prev => ({ ...prev, [projectId]: !prev[projectId] }));
  };

  const handlePostCardComment = (projectId: string) => {
    const text = (commentDrafts[projectId] || '').trim();
    if (!text) return;
    onAddComment(projectId, text, channelProfile.name);
    setCommentDrafts(prev => ({ ...prev, [projectId]: '' }));
    setOpenCommentsById(prev => ({ ...prev, [projectId]: true }));
  };

  const statCards = [
    {
      label: t.channel.totalPlays,
      value: analytics.totalPlays,
      icon: Play,
      iconClass: 'bg-cyan-50 text-cyan-600 ring-cyan-200/80',
    },
    {
      label: t.channel.totalLikes,
      value: analytics.totalLikes,
      icon: ThumbsUp,
      iconClass: 'bg-emerald-50 text-emerald-600 ring-emerald-200/80',
    },
    {
      label: t.channel.totalDislikes,
      value: analytics.totalDislikes,
      icon: ThumbsDown,
      iconClass: 'bg-rose-50 text-rose-600 ring-rose-200/80',
    },
    {
      label: t.channel.totalComments,
      value: analytics.totalComments,
      icon: MessageSquare,
      iconClass: 'bg-violet-50 text-violet-600 ring-violet-200/80',
    },
    {
      label: t.channel.shares,
      value: analytics.totalShares,
      icon: Share2,
      iconClass: 'bg-indigo-50 text-indigo-600 ring-indigo-200/80',
    },
  ];

  return (
    <div className={`flex flex-col bg-[#F8FAFC] ${scrollable ? 'h-full overflow-y-auto' : 'flex-1'}`}>
      <div className="mx-auto w-full max-w-6xl space-y-6 px-5 py-6 sm:px-7">
        {/* 1. Channel Header & Editable Profile */}
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-4">
              <ChannelAvatar profile={channelProfile} size="lg" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate text-xl font-extrabold tracking-tight text-slate-900">
                    {channelProfile.name}
                  </h2>
                  <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200/80 bg-indigo-50/80 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                    <Tv size={11} />
                    {t.channel.creatorChannel}
                  </span>
                </div>
                <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600">
                  {channelProfile.bio || t.channel.noBioYet}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs font-medium text-slate-500">
                  <span className="tabular-nums">
                    <strong className="font-bold text-slate-800">{analytics.totalPublished}</strong>{' '}
                    {t.channel.publishedLabel}
                  </span>
                  <span className="tabular-nums">
                    <strong className="font-bold text-slate-800">{formatMetric(analytics.totalPlays)}</strong>{' '}
                    {t.channel.totalPlaysLabel}
                  </span>
                </div>
              </div>
            </div>

            {!isEditingProfile && (
              <button
                type="button"
                onClick={openProfileEditor}
                className="inline-flex shrink-0 items-center gap-1.5 self-start whitespace-nowrap rounded-full border border-sky-200/90 bg-sky-50/80 px-4 py-2 text-xs font-semibold text-sky-700 shadow-2xs transition-all duration-150 hover:-translate-y-0.5 hover:border-sky-300 hover:bg-sky-100 hover:text-sky-900 active:scale-[0.98]"
              >
                <Pencil size={13} />
                {t.channel.editChannel}
              </button>
            )}
          </div>

          {isEditingProfile && (
            <div className="mt-5 border-t border-slate-200/80 pt-5">
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="space-y-3 lg:col-span-5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                    {t.channel.profilePhotoLabel}
                  </label>
                  <div className="flex items-center gap-3.5">
                    <ChannelAvatar
                      profile={{
                        name: draftName || channelProfile.name,
                        avatarDataUrl: draftAvatarDataUrl,
                        avatarPresetId: draftPresetId,
                      }}
                      size="lg"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => avatarInputRef.current?.click()}
                        disabled={photoProcessing}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-50"
                      >
                        <Upload size={13} />
                        {photoProcessing ? '...' : t.channel.uploadPhoto}
                      </button>
                      {draftAvatarDataUrl && (
                        <button
                          type="button"
                          onClick={() => setDraftAvatarDataUrl(undefined)}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                        >
                          <Trash2 size={12} />
                          {t.publish.removeCover}
                        </button>
                      )}
                      <input
                        ref={avatarInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleAvatarUpload}
                        className="hidden"
                      />
                    </div>
                  </div>
                  {photoError && (
                    <p className="text-xs font-medium text-rose-600">{photoError}</p>
                  )}

                  <div>
                    <p className="mb-2 text-[11px] font-medium text-slate-500">
                      Or pick an avatar style:
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {AVATAR_PRESETS.map(preset => {
                        const selected = !draftAvatarDataUrl && draftPresetId === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              setDraftAvatarDataUrl(undefined);
                              setDraftPresetId(preset.id);
                            }}
                            title={preset.label}
                            className={`flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br ${preset.gradient} text-[11px] font-bold text-white transition-all ${
                              selected
                                ? 'ring-2 ring-indigo-600 ring-offset-2'
                                : 'opacity-80 hover:opacity-100'
                            }`}
                          >
                            {getInitials(draftName || channelProfile.name)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="space-y-3.5 lg:col-span-7">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                      {t.channel.channelNameLabel}
                    </label>
                    <input
                      value={draftName}
                      onChange={e => setDraftName(e.target.value)}
                      maxLength={48}
                      placeholder={t.publish.creatorPlaceholder}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none transition-colors focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-500/15"
                    />
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                        {t.channel.shortBioLabel}
                      </label>
                      <span className="text-[11px] tabular-nums text-slate-400">
                        {draftBio.length}/200
                      </span>
                    </div>
                    <textarea
                      value={draftBio}
                      onChange={e => setDraftBio(e.target.value)}
                      maxLength={200}
                      rows={3}
                      placeholder={t.channel.noBioYet}
                      className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-500/15"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setIsEditingProfile(false)}
                      className="rounded-full border border-sky-200/90 bg-sky-50/75 px-4 py-2 text-xs font-semibold text-sky-700 shadow-2xs transition-all hover:border-sky-300 hover:bg-sky-100 active:scale-[0.98]"
                    >
                      {t.channel.cancel}
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveProfile}
                      className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-indigo-500/25 transition-all duration-150 hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.98]"
                    >
                      <Check size={13} />
                      {t.channel.saveChannel}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* 2. Creator Analytics Dashboard */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {t.channel.channelAnalytics}
            </h3>
            <span className="text-xs tabular-nums text-slate-500">
              {t.channel.acrossLabel} {analytics.totalPublished} {t.channel.releasesLabel}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {statCards.map(card => {
              const Icon = card.icon;
              return (
                <div
                  key={card.label}
                  className="flex items-center justify-between rounded-xl border border-slate-200/90 bg-white px-4 py-3.5 shadow-2xs"
                >
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      {card.label}
                    </p>
                    <p className="mt-1 font-mono text-2xl font-bold tracking-tight tabular-nums text-slate-900">
                      {formatMetric(card.value)}
                    </p>
                  </div>
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ${card.iconClass}`}
                  >
                    <Icon size={16} />
                  </div>
                </div>
              );
            })}
          </div>

          {publishedProjects.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-2xs">
              <div className="flex items-center justify-between border-b border-slate-200/80 bg-slate-50/70 px-4 py-2.5">
                <span className="text-xs font-bold text-slate-700">
                  {t.channel.performanceBreakdown}
                </span>
                <span className="text-[11px] tabular-nums text-slate-500">
                  {publishedProjects.length}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] border-collapse text-start text-xs">
                  <thead>
                    <tr className="border-b border-slate-200/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="px-4 py-2.5 text-start">{t.channel.gameReleaseCol}</th>
                      <th className="px-3 py-2.5 text-end">{t.channel.playsCol}</th>
                      <th className="px-3 py-2.5 text-end">{t.channel.likesCol}</th>
                      <th className="px-3 py-2.5 text-end">{t.channel.dislikesCol}</th>
                      <th className="px-3 py-2.5 text-end">{t.channel.commentsCol}</th>
                      <th className="px-3 py-2.5 text-end">{t.channel.sharesCol}</th>
                      <th className="px-4 py-2.5 text-end">{t.channel.launchCol}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {publishedProjects.map(item => (
                      <tr
                        key={item.id}
                        className="h-10 transition-colors hover:bg-slate-50/80"
                      >
                        <td className="px-4 py-2 font-semibold text-slate-900">
                          <div className="flex items-center gap-2">
                            {item.creationType === 'game' ? (
                              <Gamepad2 size={14} className="shrink-0 text-indigo-600" />
                            ) : (
                              <Layers size={14} className="shrink-0 text-emerald-600" />
                            )}
                            <span className="max-w-[220px] truncate">{item.title}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2 text-end font-mono font-medium tabular-nums text-slate-700">
                          {formatMetric(item.views || 0)}
                        </td>
                        <td className="px-3 py-2 text-end font-mono font-medium tabular-nums text-emerald-700">
                          {formatMetric(item.likes || 0)}
                        </td>
                        <td className="px-3 py-2 text-end font-mono font-medium tabular-nums text-rose-700">
                          {formatMetric(item.dislikes || 0)}
                        </td>
                        <td className="px-3 py-2 text-end font-mono font-medium tabular-nums text-slate-700">
                          {formatMetric(countProjectComments(item.comments))}
                        </td>
                        <td className="px-3 py-2 text-end font-mono font-medium tabular-nums text-indigo-700">
                          {formatMetric(item.shares || 0)}
                        </td>
                        <td className="px-4 py-2 text-end">
                          <button
                            type="button"
                            onClick={() => handleLaunchGame(item)}
                            className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/80 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 transition-colors hover:bg-indigo-600 hover:text-white"
                          >
                            <Play size={10} />
                            {t.channel.playBtn}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>

        {/* 3. Published Games Showcase Grid */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold tracking-tight text-slate-900">
                {t.channel.showcaseTitle}
              </h3>
              <p className="text-xs text-slate-500">
                {t.channel.showcaseSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {publishedProjects.length > 0 && (
                <div className="relative">
                  <Search
                    size={13}
                    className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder={t.channel.filterPlaceholder}
                    className="w-52 rounded-xl border border-slate-200 bg-white py-2 ps-8 pe-3 text-xs text-slate-900 placeholder-slate-400 outline-none transition-colors focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15"
                  />
                </div>
              )}

              {onQuickPublishSaved && unPublishedSaved.length > 0 && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowSavedPicker(v => !v)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-emerald-500/20 transition-all duration-150 hover:-translate-y-0.5 hover:brightness-105 hover:shadow-lg active:scale-[0.98]"
                  >
                    <Rocket size={13} />
                    {t.channel.publishSavedBtn}
                  </button>

                  {showSavedPicker && (
                    <div className="absolute end-0 top-full z-30 mt-2 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
                      <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5">
                        <span className="text-xs font-bold text-slate-800">
                          {t.channel.publishSavedBtn}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowSavedPicker(false)}
                          className="text-slate-400 hover:text-slate-600"
                        >
                          <X size={14} />
                        </button>
                      </div>
                      <div className="max-h-60 divide-y divide-slate-100 overflow-y-auto">
                        {unPublishedSaved.map(sp => (
                          <button
                            key={sp.id}
                            type="button"
                            onClick={() => {
                              setShowSavedPicker(false);
                              setPendingQuickPublish(sp);
                            }}
                            className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-start transition-colors hover:bg-indigo-50/70"
                          >
                            {sp.creation_type === 'game' ? (
                              <Gamepad2 size={14} className="shrink-0 text-indigo-600" />
                            ) : (
                              <Layers size={14} className="shrink-0 text-emerald-600" />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-semibold text-slate-900">
                                {sp.title}
                              </p>
                              <p className="truncate text-[11px] text-slate-400">
                                {sp.creation_type === 'game' ? t.arcade.gameTag : t.arcade.appTag}
                              </p>
                            </div>
                            <Plus size={14} className="shrink-0 text-indigo-600" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {publishedProjects.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200/80">
                <Tv size={22} />
              </div>
              <h4 className="text-base font-bold text-slate-900">
                {t.channel.noPublishedTitle}
              </h4>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">
                {t.channel.noPublishedDesc}
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                {onQuickPublishSaved && unPublishedSaved.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowSavedPicker(true)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-md shadow-emerald-500/25 transition-all duration-150 hover:-translate-y-0.5 hover:brightness-105 active:scale-[0.98]"
                  >
                    <Rocket size={14} />
                    {t.channel.publishSavedBtn} ({unPublishedSaved.length})
                  </button>
                )}
                {onGoToCreate && (
                  <button
                    type="button"
                    onClick={onGoToCreate}
                    className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-md shadow-indigo-500/25 transition-all duration-150 hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.98]"
                  >
                    <Sparkles size={14} />
                    {t.channel.buildNewGame}
                  </button>
                )}
              </div>
            </div>
          ) : filteredPublished.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center">
              <p className="text-sm font-semibold text-slate-700">
                {t.arcade.noMatches} &ldquo;{searchQuery}&rdquo;
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="mt-2 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
              >
                {t.arcade.resetFilters}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {filteredPublished.map(item => {
                const vote = projectVotes[item.id];
                const commentsOpen = Boolean(openCommentsById[item.id]);
                const isGame = item.creationType === 'game';
                const isConfirmingDelete = confirmDeleteId === item.id;
                const isCopied = copiedId === item.id;

                return (
                  <article
                    key={item.id}
                    className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs transition-shadow hover:shadow-md"
                  >
                    {/* Cover / Preview Banner */}
                    <div
                      className={`group relative flex h-44 items-center justify-center overflow-hidden border-b border-slate-100 bg-gradient-to-br ${
                        item.gradient || 'from-indigo-500/20 via-violet-500/15 to-cyan-500/20'
                      }`}
                    >
                      {item.coverImage ? (
                        <>
                          <img
                            src={item.coverImage}
                            alt={item.title}
                            className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/60 via-slate-950/15 to-slate-950/25" />
                        </>
                      ) : (
                        <div className="flex flex-col items-center gap-2 text-center">
                          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/90 text-indigo-600 shadow-sm ring-1 ring-slate-200/70 transition-transform duration-200 group-hover:scale-105">
                            {isGame ? <Gamepad2 size={24} /> : <Layers size={24} />}
                          </div>
                          <span className="rounded-md bg-white/85 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 backdrop-blur-xs">
                            {isGame ? t.arcade.gameTag : t.arcade.appTag}
                          </span>
                        </div>
                      )}

                      <div className="absolute start-3 top-3 flex items-center gap-1.5">
                        <span className="rounded-md border border-white/80 bg-white/90 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-slate-600 backdrop-blur-xs">
                          {formatRelativeTime(item.createdAt)}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleLaunchGame(item)}
                        className="absolute inset-0 flex items-center justify-center bg-slate-900/0 opacity-0 transition-all duration-200 group-hover:bg-slate-900/25 group-hover:opacity-100"
                        aria-label={`Play ${item.title}`}
                      >
                        <span className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-lg">
                          <Play size={13} className="fill-current" />
                          {t.arcade.playNow}
                        </span>
                      </button>
                    </div>

                    {/* Body */}
                    <div className="flex flex-1 flex-col p-4 sm:p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <h4 className="truncate text-base font-bold text-slate-900">
                            {item.title}
                          </h4>
                          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">
                            {item.desc}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleLaunchGame(item)}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-indigo-500/25 transition-all duration-150 hover:-translate-y-0.5 hover:brightness-110 hover:shadow-lg active:scale-[0.98]"
                        >
                          <Play size={12} className="fill-current" />
                          {t.channel.playBtn}
                        </button>
                      </div>

                      {/* Creator Manage Bar: Edit Game & Delete */}
                      {(onUpdatePublished || onDeletePublished) && (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          {onUpdatePublished && (
                            <button
                              type="button"
                              onClick={() => setEditingGameId(item.id)}
                              className="inline-flex items-center gap-1.5 rounded-full border border-sky-200/90 bg-sky-50/75 px-3 py-1 text-[11px] font-semibold text-sky-700 shadow-2xs transition-all duration-150 hover:-translate-y-0.5 hover:border-sky-300 hover:bg-sky-100 hover:text-sky-900 active:scale-[0.98]"
                            >
                              <Pencil size={11} />
                              <span>{t.channel.editGame}</span>
                            </button>
                          )}

                          {onDeletePublished && (
                            isConfirmingDelete ? (
                              <div className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50/90 px-2.5 py-1">
                                <span className="text-[11px] font-semibold text-rose-700">
                                  {t.channel.deleteConfirm}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeletePublished(item.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-semibold text-white transition-all hover:bg-rose-700 active:scale-[0.98]"
                                >
                                  {t.channel.confirm}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="rounded-full border border-sky-200 bg-white px-2.5 py-0.5 text-[10px] font-semibold text-sky-700 transition-all hover:bg-sky-50 active:scale-[0.98]"
                                >
                                  {t.channel.cancel}
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.id)}
                                className="inline-flex items-center gap-1.5 rounded-full border border-sky-200/90 bg-sky-50/75 px-3 py-1 text-[11px] font-semibold text-slate-600 shadow-2xs transition-all duration-150 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 active:scale-[0.98]"
                              >
                                <Trash2 size={11} />
                                <span>{t.channel.deleteBtn}</span>
                              </button>
                            )
                          )}
                        </div>
                      )}

                      {/* Telemetry & Actions Row */}
                      <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3.5">
                        <span className="mr-1 inline-flex items-center gap-1 rounded-full bg-slate-50 px-2.5 py-1 text-xs font-semibold tabular-nums text-slate-600">
                          <Play size={12} className="text-sky-600" />
                          {formatMetric(item.views || 0)}
                        </span>

                        <button
                          type="button"
                          onClick={() => onRateProject(item.id, 'like')}
                          aria-label={`Like ${item.title}`}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums shadow-2xs transition-all active:scale-[0.96] ${
                            vote === 'like'
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                              : 'border-sky-200/90 bg-sky-50/80 text-sky-700 hover:border-sky-300 hover:bg-sky-100'
                          }`}
                        >
                          <ThumbsUp size={12} />
                          <span>{formatMetric(item.likes || 0)}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onRateProject(item.id, 'dislike')}
                          aria-label={`Dislike ${item.title}`}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums shadow-2xs transition-all active:scale-[0.96] ${
                            vote === 'dislike'
                              ? 'border-rose-300 bg-rose-50 text-rose-700'
                              : 'border-sky-200/90 bg-sky-50/80 text-sky-700 hover:border-rose-200 hover:bg-rose-50/80 hover:text-rose-700'
                          }`}
                        >
                          <ThumbsDown size={12} />
                          <span>{formatMetric(item.dislikes || 0)}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleShareGame(item)}
                          aria-label={`Share ${item.title}`}
                          className="inline-flex items-center gap-1 rounded-full border border-sky-200/90 bg-sky-50/80 px-2.5 py-1 text-xs font-semibold tabular-nums text-sky-700 shadow-2xs transition-all hover:border-sky-300 hover:bg-sky-100 hover:text-sky-900 active:scale-[0.96]"
                        >
                          {isCopied ? (
                            <>
                              <Check size={12} className="text-emerald-600" />
                              <span className="text-emerald-700">{t.channel.copied}</span>
                            </>
                          ) : (
                            <>
                              <Share2 size={12} />
                              <span>{formatMetric(item.shares || 0)}</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleCommentsDrawer(item.id)}
                          aria-expanded={commentsOpen}
                          className={`ms-auto inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums shadow-2xs transition-all active:scale-[0.96] ${
                            commentsOpen
                              ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                              : 'border-sky-200/90 bg-sky-50/80 text-sky-700 hover:border-sky-300 hover:bg-sky-100'
                          }`}
                        >
                          <MessageSquare size={12} />
                          <span>{countProjectComments(item.comments)}</span>
                          {commentsOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                        </button>
                      </div>

                      {/* Expandable Comments Drawer */}
                      {commentsOpen && (
                        <div className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
                          <div className="mb-2 flex items-center justify-between">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              {t.channel.playerComments} ({countProjectComments(item.comments)})
                            </span>
                          </div>

                          {item.comments.length === 0 ? (
                            <p className="py-2 text-xs text-slate-500">
                              {t.channel.noComments}
                            </p>
                          ) : (
                            <div className="mb-2.5 max-h-40 space-y-2 overflow-y-auto pe-1">
                              {item.comments.map(c => (
                                <div
                                  key={c.id}
                                  className="rounded-lg border border-slate-200/70 bg-white px-2.5 py-2"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-semibold text-slate-900">
                                      {c.author}
                                      {c.editedAt && (
                                        <span className="ms-1 text-[10px] font-normal text-slate-400">
                                          {t.channel.editedTag}
                                        </span>
                                      )}
                                    </span>
                                    <span className="text-[10px] tabular-nums text-slate-400">
                                      {formatRelativeTime(c.createdAt)}
                                    </span>
                                  </div>
                                  <p className="mt-0.5 break-words text-xs text-slate-600">
                                    {c.text}
                                  </p>
                                  {c.replies && c.replies.length > 0 && (
                                    <div className="mt-2 space-y-1.5 border-t border-slate-100 pt-1.5 ps-3">
                                      {c.replies.map(r => (
                                        <div key={r.id} className="text-[11px]">
                                          <div className="flex items-center justify-between gap-2">
                                            <span className="font-semibold text-slate-800">
                                              {r.author}
                                              {r.editedAt && (
                                                <span className="ms-1 text-[10px] font-normal text-slate-400">
                                                  {t.channel.editedTag}
                                                </span>
                                              )}
                                            </span>
                                            <span className="text-[10px] tabular-nums text-slate-400">
                                              {formatRelativeTime(r.createdAt)}
                                            </span>
                                          </div>
                                          <p className="break-words text-slate-600">{r.text}</p>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}

                          <div className="flex items-center gap-2">
                            <input
                              value={commentDrafts[item.id] || ''}
                              onChange={e =>
                                setCommentDrafts(prev => ({
                                  ...prev,
                                  [item.id]: e.target.value,
                                }))
                              }
                              onKeyDown={e => {
                                if (e.key === 'Enter') handlePostCardComment(item.id);
                              }}
                              placeholder={t.channel.addCommentPlaceholder}
                              className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15"
                            />
                            <button
                              type="button"
                              onClick={() => handlePostCardComment(item.id)}
                              disabled={!(commentDrafts[item.id] || '').trim()}
                              className="inline-flex h-7 items-center gap-1 rounded-lg bg-indigo-600 px-2.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-40"
                            >
                              <Send size={11} />
                              {t.channel.postBtn}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* In-App Playable Modal */}
      {activePlayerProject && (
        <ChannelPlayerModal
          project={activePlayerProject}
          vote={projectVotes[activePlayerProject.id]}
          channelName={channelProfile.name}
          onClose={() => setActivePlayerId(null)}
          onRate={vote => onRateProject(activePlayerProject.id, vote)}
          onShare={() => handleShareGame(activePlayerProject)}
          onAddComment={(text, author) =>
            onAddComment(activePlayerProject.id, text, author)
          }
        />
      )}

      {/* Edit Published Game Modal */}
      <EditPublishedGameModal
        project={editingGameProject}
        onClose={() => setEditingGameId(null)}
        onSave={(projectId, updates) => onUpdatePublished?.(projectId, updates)}
      />

      {/* Rich Publish Modal for Saved Projects */}
      {pendingQuickPublish && onQuickPublishSaved && (
        <PublishModal
          open={Boolean(pendingQuickPublish)}
          onClose={() => setPendingQuickPublish(null)}
          creationType={pendingQuickPublish.creation_type}
          defaultCreator={channelProfile.name}
          defaultTitle={pendingQuickPublish.title}
          defaultDesc={pendingQuickPublish.prompt}
          previewCode={pendingQuickPublish.code}
          onPublish={input => {
            onQuickPublishSaved({
              title: input.title,
              creator: input.creator,
              desc: input.desc,
              code: pendingQuickPublish.code,
              creationType: pendingQuickPublish.creation_type,
              coverImage: input.coverImage,
            });
            setPendingQuickPublish(null);
          }}
        />
      )}
    </div>
  );
}
