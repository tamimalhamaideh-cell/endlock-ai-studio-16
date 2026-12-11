import { useState, useMemo, useEffect } from 'react';
import {
  Gamepad2,
  Play,
  ThumbsUp,
  ThumbsDown,
  MessageSquare,
  Share2,
  Search,
  Send,
  X,
  RotateCcw,
  Sparkles,
  Smartphone,
  Check,
  Eye,
  Plus,
  Pencil,
  Trash2,
} from 'lucide-react';
import { PreviewFrame } from '@/components/PreviewFrame';
import { EditPublishedGameModal } from '@/components/EditPublishedGameModal';
import { FEATURED_ARCADE_SAMPLES } from '@/data/arcadeSamples';
import { countProjectComments } from '@/hooks/useCreatorChannel';
import { useLanguage } from '@/i18n/LanguageContext';
import type { Comment, CommentReply, ProjectVote, PublishedProject } from '@/types';

const SAMPLE_STATS_KEY = 'endlock_arcade_sample_stats';
const SAMPLE_VOTES_KEY = 'endlock_arcade_sample_votes';
const SAMPLE_COMMENT_LIKES_KEY = 'endlock_arcade_sample_comment_likes';
const OWNED_COMMENTS_KEY = 'endlock_arcade_owned_comments';

type SampleStatsMap = Record<
  string,
  Pick<PublishedProject, 'views' | 'likes' | 'dislikes' | 'shares' | 'comments'>
>;

type FilterMode = 'all' | 'game' | 'app' | 'featured';
type SortMode = 'newest' | 'plays' | 'likes';

interface PlayArcadeViewProps {
  publishedProjects: PublishedProject[];
  projectVotes: Record<string, ProjectVote>;
  commentLikes?: Record<string, boolean>;
  defaultAuthor?: string;
  onPlayProject: (projectId: string) => void;
  onRateProject: (projectId: string, vote: ProjectVote) => void;
  onShareProject: (projectId: string) => void;
  onAddComment: (projectId: string, text: string, author?: string) => void;
  onToggleCommentLike?: (projectId: string, commentId: string, replyId?: string) => void;
  onAddCommentReply?: (projectId: string, commentId: string, text: string, author?: string) => void;
  onEditComment?: (projectId: string, commentId: string, text: string, replyId?: string) => void;
  onDeleteComment?: (projectId: string, commentId: string, replyId?: string) => void;
  onUpdatePublished?: (
    projectId: string,
    updates: { title?: string; desc?: string; coverImage?: string | null }
  ) => void;
  onDeletePublished?: (projectId: string) => void;
  onGoToCreate?: () => void;
  scrollable?: boolean;
}

function loadSampleStats(): SampleStatsMap {
  try {
    const raw = localStorage.getItem(SAMPLE_STATS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed as SampleStatsMap;
    }
  } catch {
    // ignore storage errors
  }
  return {};
}

function loadSampleVotes(): Record<string, ProjectVote> {
  try {
    const raw = localStorage.getItem(SAMPLE_VOTES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed as Record<string, ProjectVote>;
    }
  } catch {
    // ignore storage errors
  }
  return {};
}

function loadBoolMap(key: string): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const clean: Record<string, boolean> = {};
      for (const [k, v] of Object.entries(parsed || {})) {
        if (v === true) clean[k] = true;
      }
      return clean;
    }
  } catch {
    // ignore storage errors
  }
  return {};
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

function isSampleGame(project: PublishedProject): boolean {
  return project.userCreated === false || project.id.startsWith('arcade-sample-');
}

export function PlayArcadeView({
  publishedProjects,
  projectVotes,
  commentLikes = {},
  defaultAuthor,
  onPlayProject,
  onRateProject,
  onShareProject,
  onAddComment,
  onToggleCommentLike,
  onAddCommentReply,
  onEditComment,
  onDeleteComment,
  onUpdatePublished,
  onDeletePublished,
  onGoToCreate,
  scrollable = true,
}: PlayArcadeViewProps) {
  const { t } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [activeGameId, setActiveGameId] = useState<string | null>(null);
  const [editingGameId, setEditingGameId] = useState<string | null>(null);
  const [confirmDeleteGameId, setConfirmDeleteGameId] = useState<string | null>(null);
  const [replayKey, setReplayKey] = useState(0);
  const [commentText, setCommentText] = useState('');
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [editingTarget, setEditingTarget] = useState<{
    commentId: string;
    replyId?: string;
    text: string;
  } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [sampleStats, setSampleStats] = useState<SampleStatsMap>(loadSampleStats);
  const [sampleVotes, setSampleVotes] = useState<Record<string, ProjectVote>>(loadSampleVotes);
  const [sampleCommentLikes, setSampleCommentLikes] = useState<Record<string, boolean>>(() =>
    loadBoolMap(SAMPLE_COMMENT_LIKES_KEY)
  );
  const [ownedIds, setOwnedIds] = useState<Record<string, boolean>>(() =>
    loadBoolMap(OWNED_COMMENTS_KEY)
  );

  useEffect(() => {
    try {
      localStorage.setItem(SAMPLE_STATS_KEY, JSON.stringify(sampleStats));
    } catch {
      // ignore storage quota errors
    }
  }, [sampleStats]);

  useEffect(() => {
    try {
      localStorage.setItem(SAMPLE_VOTES_KEY, JSON.stringify(sampleVotes));
    } catch {
      // ignore storage quota errors
    }
  }, [sampleVotes]);

  useEffect(() => {
    try {
      localStorage.setItem(SAMPLE_COMMENT_LIKES_KEY, JSON.stringify(sampleCommentLikes));
    } catch {
      // ignore storage quota errors
    }
  }, [sampleCommentLikes]);

  useEffect(() => {
    try {
      localStorage.setItem(OWNED_COMMENTS_KEY, JSON.stringify(ownedIds));
    } catch {
      // ignore storage quota errors
    }
  }, [ownedIds]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 2600);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    if (!activeGameId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editingTarget) {
          setEditingTarget(null);
          return;
        }
        if (replyingToId) {
          setReplyingToId(null);
          setReplyText('');
          return;
        }
        setActiveGameId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeGameId, editingTarget, replyingToId]);

  const hydratedSamples = useMemo<PublishedProject[]>(() => {
    return FEATURED_ARCADE_SAMPLES.map(sample => {
      const override = sampleStats[sample.id];
      if (!override) return sample;
      return {
        ...sample,
        views: override.views ?? sample.views,
        likes: override.likes ?? sample.likes,
        dislikes: override.dislikes ?? sample.dislikes,
        shares: override.shares ?? sample.shares,
        comments: Array.isArray(override.comments) ? override.comments : sample.comments,
      };
    });
  }, [sampleStats]);

  const hasCommunityGames = publishedProjects.length > 0;

  const baseCatalog = useMemo<PublishedProject[]>(() => {
    if (!hasCommunityGames) {
      return hydratedSamples;
    }
    if (filterMode === 'featured') {
      return hydratedSamples;
    }
    return publishedProjects;
  }, [hasCommunityGames, filterMode, hydratedSamples, publishedProjects]);

  const filteredCatalog = useMemo<PublishedProject[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = baseCatalog.filter(item => {
      if (filterMode === 'game' && item.creationType !== 'game') return false;
      if (filterMode === 'app' && item.creationType !== 'app') return false;
      if (q) {
        const matchTitle = item.title.toLowerCase().includes(q);
        const matchCreator = item.creator.toLowerCase().includes(q);
        const matchDesc = item.desc.toLowerCase().includes(q);
        if (!matchTitle && !matchCreator && !matchDesc) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortMode === 'plays') return b.views - a.views || b.createdAt - a.createdAt;
      if (sortMode === 'likes') return b.likes - a.likes || b.views - a.views;
      return b.createdAt - a.createdAt;
    });
  }, [baseCatalog, filterMode, searchQuery, sortMode]);

  const activeGame = useMemo(() => {
    if (!activeGameId) return null;
    return (
      publishedProjects.find(p => p.id === activeGameId) ||
      hydratedSamples.find(p => p.id === activeGameId) ||
      null
    );
  }, [activeGameId, publishedProjects, hydratedSamples]);

  const editingGameProject = useMemo(() => {
    if (!editingGameId) return null;
    return publishedProjects.find(p => p.id === editingGameId) || null;
  }, [editingGameId, publishedProjects]);

  const catalogTotals = useMemo(() => {
    return baseCatalog.reduce(
      (acc, item) => ({
        count: acc.count + 1,
        plays: acc.plays + (item.views || 0),
        likes: acc.likes + (item.likes || 0),
      }),
      { count: 0, plays: 0, likes: 0 }
    );
  }, [baseCatalog]);

  const getVote = (project: PublishedProject): ProjectVote | undefined => {
    return isSampleGame(project) ? sampleVotes[project.id] : projectVotes[project.id];
  };

  const getSampleCurStats = (project: PublishedProject) => {
    const base = FEATURED_ARCADE_SAMPLES.find(s => s.id === project.id) || project;
    return (
      sampleStats[project.id] ?? {
        views: base.views,
        likes: base.likes,
        dislikes: base.dislikes ?? 0,
        shares: base.shares ?? 0,
        comments: base.comments,
      }
    );
  };

  const handlePlay = (project: PublishedProject) => {
    if (isSampleGame(project)) {
      const cur = getSampleCurStats(project);
      setSampleStats(prev => ({
        ...prev,
        [project.id]: {
          ...cur,
          views: (cur.views ?? 0) + 1,
        },
      }));
    } else {
      onPlayProject(project.id);
    }
    setReplayKey(k => k + 1);
    setActiveGameId(project.id);
    setCommentText('');
    setReplyingToId(null);
    setReplyText('');
    setEditingTarget(null);
  };

  const handleRate = (project: PublishedProject, vote: ProjectVote) => {
    if (!isSampleGame(project)) {
      onRateProject(project.id, vote);
      return;
    }
    const currentVote = sampleVotes[project.id];
    const nextVotes = { ...sampleVotes };
    let likeDelta = 0;
    let dislikeDelta = 0;

    if (currentVote === vote) {
      delete nextVotes[project.id];
      if (vote === 'like') likeDelta = -1;
      else dislikeDelta = -1;
    } else {
      nextVotes[project.id] = vote;
      if (vote === 'like') {
        likeDelta = 1;
        if (currentVote === 'dislike') dislikeDelta = -1;
      } else {
        dislikeDelta = 1;
        if (currentVote === 'like') likeDelta = -1;
      }
    }

    setSampleVotes(nextVotes);
    const cur = getSampleCurStats(project);
    setSampleStats(prev => ({
      ...prev,
      [project.id]: {
        ...cur,
        likes: Math.max(0, (cur.likes ?? 0) + likeDelta),
        dislikes: Math.max(0, (cur.dislikes ?? 0) + dislikeDelta),
      },
    }));
  };

  const handleShare = async (project: PublishedProject) => {
    if (isSampleGame(project)) {
      const cur = getSampleCurStats(project);
      setSampleStats(prev => ({
        ...prev,
        [project.id]: {
          ...cur,
          shares: (cur.shares ?? 0) + 1,
        },
      }));
    } else {
      onShareProject(project.id);
    }

    const shareUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}#play-${encodeURIComponent(project.id)}`
        : `#play-${project.id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setToastMessage(`${t.arcade.linkCopiedToast} "${project.title}"`);
    } catch {
      setToastMessage(`${t.arcade.linkCopiedToast} "${project.title}"`);
    }
  };

  const handleSubmitComment = (project: PublishedProject) => {
    const trimmed = commentText.trim();
    if (!trimmed) return;
    const authorName = (defaultAuthor || '').trim() || 'Arcade Player';

    if (isSampleGame(project)) {
      const id = `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const newComment: Comment = {
        id,
        author: authorName,
        text: trimmed,
        createdAt: Date.now(),
        likes: 0,
        isOwner: true,
        replies: [],
      };
      setOwnedIds(prev => ({ ...prev, [id]: true }));
      const cur = getSampleCurStats(project);
      setSampleStats(prev => ({
        ...prev,
        [project.id]: {
          ...cur,
          comments: [...(cur.comments || []), newComment],
        },
      }));
    } else {
      onAddComment(project.id, trimmed, authorName);
    }
    setCommentText('');
  };

  const handleToggleCommentLike = (
    project: PublishedProject,
    commentId: string,
    replyId?: string
  ) => {
    if (!isSampleGame(project)) {
      onToggleCommentLike?.(project.id, commentId, replyId);
      return;
    }

    const likeKey = replyId ? `${commentId}:${replyId}` : commentId;
    const wasLiked = Boolean(sampleCommentLikes[likeKey]);
    const delta = wasLiked ? -1 : 1;

    setSampleCommentLikes(prev => {
      const next = { ...prev };
      if (wasLiked) delete next[likeKey];
      else next[likeKey] = true;
      return next;
    });

    const cur = getSampleCurStats(project);
    setSampleStats(prev => ({
      ...prev,
      [project.id]: {
        ...cur,
        comments: (cur.comments || []).map(c => {
          if (c.id !== commentId) return c;
          if (!replyId) {
            return { ...c, likes: Math.max(0, (c.likes || 0) + delta) };
          }
          return {
            ...c,
            replies: (c.replies || []).map(r =>
              r.id === replyId
                ? { ...r, likes: Math.max(0, (r.likes || 0) + delta) }
                : r
            ),
          };
        }),
      },
    }));
  };

  const handleSubmitReply = (project: PublishedProject, parentCommentId: string) => {
    const trimmed = replyText.trim();
    if (!trimmed) return;
    const authorName = (defaultAuthor || '').trim() || 'Arcade Player';

    if (isSampleGame(project)) {
      const id = `r-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const newReply: CommentReply = {
        id,
        author: authorName,
        text: trimmed,
        createdAt: Date.now(),
        likes: 0,
        isOwner: true,
      };
      setOwnedIds(prev => ({ ...prev, [id]: true }));
      const cur = getSampleCurStats(project);
      setSampleStats(prev => ({
        ...prev,
        [project.id]: {
          ...cur,
          comments: (cur.comments || []).map(c =>
            c.id === parentCommentId
              ? { ...c, replies: [...(c.replies || []), newReply] }
              : c
          ),
        },
      }));
    } else {
      onAddCommentReply?.(project.id, parentCommentId, trimmed, authorName);
    }

    setReplyingToId(null);
    setReplyText('');
  };

  const handleSaveEdit = (project: PublishedProject) => {
    if (!editingTarget) return;
    const trimmed = editingTarget.text.trim();
    if (!trimmed) return;

    if (isSampleGame(project)) {
      const now = Date.now();
      const cur = getSampleCurStats(project);
      setSampleStats(prev => ({
        ...prev,
        [project.id]: {
          ...cur,
          comments: (cur.comments || []).map(c => {
            if (c.id !== editingTarget.commentId) return c;
            if (!editingTarget.replyId) {
              return { ...c, text: trimmed, editedAt: now };
            }
            return {
              ...c,
              replies: (c.replies || []).map(r =>
                r.id === editingTarget.replyId
                  ? { ...r, text: trimmed, editedAt: now }
                  : r
              ),
            };
          }),
        },
      }));
    } else {
      onEditComment?.(
        project.id,
        editingTarget.commentId,
        trimmed,
        editingTarget.replyId
      );
    }

    setEditingTarget(null);
  };

  const handleDeleteCommentOrReply = (
    project: PublishedProject,
    commentId: string,
    replyId?: string
  ) => {
    if (
      editingTarget &&
      editingTarget.commentId === commentId &&
      editingTarget.replyId === replyId
    ) {
      setEditingTarget(null);
    }
    if (!replyId && replyingToId === commentId) {
      setReplyingToId(null);
      setReplyText('');
    }

    if (isSampleGame(project)) {
      const cur = getSampleCurStats(project);
      setSampleStats(prev => ({
        ...prev,
        [project.id]: {
          ...cur,
          comments: !replyId
            ? (cur.comments || []).filter(c => c.id !== commentId)
            : (cur.comments || []).map(c =>
                c.id === commentId
                  ? { ...c, replies: (c.replies || []).filter(r => r.id !== replyId) }
                  : c
              ),
        },
      }));
    } else {
      onDeleteComment?.(project.id, commentId, replyId);
    }
  };

  const isOwnCommentEntry = (
    project: PublishedProject,
    entry: { id: string; author: string; isOwner?: boolean }
  ): boolean => {
    if (entry.isOwner === true || ownedIds[entry.id] === true) return true;
    if (entry.isOwner === false) return false;
    if (!isSampleGame(project)) {
      const currentName = (defaultAuthor || '').trim();
      return (
        entry.author === currentName ||
        entry.author === 'Arcade Player' ||
        entry.author === 'You'
      );
    }
    return false;
  };

  const isCommentLiked = (
    project: PublishedProject,
    commentId: string,
    replyId?: string
  ): boolean => {
    const key = replyId ? `${commentId}:${replyId}` : commentId;
    return isSampleGame(project) ? Boolean(sampleCommentLikes[key]) : Boolean(commentLikes[key]);
  };

  return (
    <div
      className={`flex w-full flex-col bg-[#F8FAFC] ${
        scrollable ? 'h-full overflow-y-auto' : ''
      }`}
    >
      {/* Share Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 end-5 z-[60] flex items-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 py-2.5 text-xs font-semibold text-emerald-700 shadow-lg"
        >
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <Check size={12} />
          </span>
          <span>{toastMessage}</span>
        </div>
      )}

      <div className="mx-auto w-full max-w-6xl space-y-6 p-6 sm:p-8">
        {/* Arcade Header */}
        <section className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-cyan-500 text-white shadow-md shadow-indigo-500/20">
                <Gamepad2 size={22} />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
                    {t.arcade.title}
                  </h2>
                  <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200/80 bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-700">
                    <Sparkles size={11} />
                    {hasCommunityGames ? t.arcade.communityBadge : t.arcade.featuredBadge}
                  </span>
                </div>
                <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500 sm:text-sm">
                  {hasCommunityGames ? t.arcade.subtitleCommunity : t.arcade.subtitleEmpty}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-5 rounded-2xl border border-slate-200 bg-[#F8FAFC] px-4 py-2.5">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {t.arcade.titlesStat}
                  </div>
                  <div className="text-base font-extrabold tabular-nums text-slate-900">
                    {formatMetric(catalogTotals.count)}
                  </div>
                </div>
                <div className="h-7 w-px bg-slate-200" />
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {t.arcade.playsStat}
                  </div>
                  <div className="text-base font-extrabold tabular-nums text-slate-900">
                    {formatMetric(catalogTotals.plays)}
                  </div>
                </div>
                <div className="h-7 w-px bg-slate-200" />
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {t.arcade.likesStat}
                  </div>
                  <div className="text-base font-extrabold tabular-nums text-slate-900">
                    {formatMetric(catalogTotals.likes)}
                  </div>
                </div>
              </div>

              {onGoToCreate && (
                <button
                  type="button"
                  onClick={onGoToCreate}
                  className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-md shadow-indigo-500/25 transition-all duration-150 hover:-translate-y-0.5 hover:brightness-110 hover:shadow-lg hover:shadow-indigo-500/30 active:translate-y-0 active:scale-[0.98]"
                >
                  <Plus size={14} />
                  {t.arcade.createGame}
                </button>
              )}
            </div>
          </div>

          {/* Search, Filter & Sort Toolbar */}
          <div className="mt-5 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search
                size={14}
                className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder={t.arcade.searchPlaceholder}
                className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] py-2 ps-9 pe-8 text-xs text-slate-800 placeholder-slate-400 focus:border-indigo-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute end-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-[#F8FAFC] p-1">
                {(
                  [
                    { id: 'all', label: hasCommunityGames ? t.arcade.filterUploaded : t.arcade.filterAll },
                    { id: 'game', label: t.arcade.filterGames },
                    { id: 'app', label: t.arcade.filterApps },
                    ...(hasCommunityGames ? [{ id: 'featured' as const, label: t.arcade.filterFeatured }] : []),
                  ] as { id: FilterMode; label: string }[]
                ).map(item => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFilterMode(item.id)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      filterMode === item.id
                        ? 'bg-white text-indigo-700 shadow-2xs ring-1 ring-indigo-200/80'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <select
                value={sortMode}
                onChange={e => setSortMode(e.target.value as SortMode)}
                aria-label="Sort games"
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 focus:border-indigo-400 focus:outline-none"
              >
                <option value="newest">{t.arcade.sortNewest}</option>
                <option value="plays">{t.arcade.sortPlays}</option>
                <option value="likes">{t.arcade.sortLikes}</option>
              </select>
            </div>
          </div>
        </section>

        {/* Arcade Grid */}
        {filteredCatalog.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center shadow-2xs">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-500">
              <Gamepad2 size={24} />
            </div>
            <p className="text-sm font-bold text-slate-800">{t.arcade.noMatches}</p>
            <p className="mt-1 max-w-md text-xs text-slate-500">
              {t.arcade.noMatchesDesc}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {(searchQuery || filterMode !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setFilterMode('all');
                  }}
                  className="rounded-full border border-sky-200/90 bg-sky-50/75 px-4 py-2 text-xs font-semibold text-sky-700 shadow-2xs transition-all hover:border-sky-300 hover:bg-sky-100 active:scale-[0.98]"
                >
                  {t.arcade.resetFilters}
                </button>
              )}
              {hasCommunityGames && filterMode !== 'featured' && (
                <button
                  type="button"
                  onClick={() => setFilterMode('featured')}
                  className="rounded-full bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-indigo-500/20 transition-all hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.98]"
                >
                  {t.arcade.browseFeatured}
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredCatalog.map(project => {
              const vote = getVote(project);
              const isGameType = project.creationType === 'game';
              const isSample = isSampleGame(project);
              const totalComments = countProjectComments(project.comments);

              return (
                <article
                  key={project.id}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-lg hover:shadow-indigo-500/10"
                >
                  {/* Cover / Thumbnail */}
                  <button
                    type="button"
                    onClick={() => handlePlay(project)}
                    className={`relative flex h-44 w-full items-center justify-center overflow-hidden bg-gradient-to-br ${project.gradient} p-4 text-left transition-all`}
                  >
                    {project.coverImage ? (
                      <>
                        <img
                          src={project.coverImage}
                          alt={project.title}
                          className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/70 via-slate-950/20 to-slate-950/35" />
                      </>
                    ) : (
                      <div
                        className="pointer-events-none absolute inset-0 opacity-20"
                        style={{
                          backgroundImage:
                            'radial-gradient(circle at 2px 2px, rgba(255,255,255,0.65) 1px, transparent 0)',
                          backgroundSize: '18px 18px',
                        }}
                      />
                    )}
                    <div className="relative flex flex-col items-center gap-2">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 text-white ring-1 ring-white/30 backdrop-blur-xs transition-transform duration-200 group-hover:scale-110">
                        <Play size={22} className="ml-0.5 fill-current" />
                      </div>
                      <span className="text-[11px] font-bold tracking-wide text-white/95 drop-shadow-xs">
                        {t.arcade.clickToLaunch}
                      </span>
                    </div>

                    <div className="absolute start-3 top-3 flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-950/55 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
                        {isGameType ? <Gamepad2 size={10} /> : <Smartphone size={10} />}
                        {isGameType ? t.arcade.gameTag : t.arcade.appTag}
                      </span>
                      {isSample && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-400/90 px-2 py-0.5 text-[10px] font-bold text-slate-950">
                          {t.arcade.featuredTag}
                        </span>
                      )}
                    </div>

                    <span className="absolute end-3 top-3 inline-flex items-center gap-1 rounded-md bg-slate-950/55 px-2 py-0.5 text-[10px] font-bold tabular-nums text-white backdrop-blur-xs">
                      <Eye size={10} />
                      {formatMetric(project.views)}
                    </span>
                  </button>

                  {/* Card Info & Stats */}
                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex-1">
                      <h3
                        className="truncate text-sm font-bold text-slate-900"
                        title={project.title}
                      >
                        {project.title}
                      </h3>
                      <p className="mt-0.5 text-[11px] font-semibold text-indigo-600">
                        {t.arcade.byPrefix} {project.creator || 'Creator'}
                      </p>
                      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-500">
                        {project.desc || 'Interactive playable creation built with Endlock AI.'}
                      </p>
                    </div>

                    {/* Creator Edit / Delete Bar for Own Uploaded Games */}
                    {!isSample && (onUpdatePublished || onDeletePublished) && (
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {onUpdatePublished && (
                          <button
                            type="button"
                            onClick={() => setEditingGameId(project.id)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-sky-200/90 bg-sky-50/75 px-3 py-1 text-[11px] font-semibold text-sky-700 shadow-2xs transition-all duration-150 hover:-translate-y-0.5 hover:border-sky-300 hover:bg-sky-100 hover:text-sky-900 active:scale-[0.98]"
                          >
                            <Pencil size={11} />
                            <span>{t.arcade.editGame}</span>
                          </button>
                        )}
                        {onDeletePublished && (
                          confirmDeleteGameId === project.id ? (
                            <div className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50/90 px-2.5 py-1">
                              <span className="text-[11px] font-semibold text-rose-700">
                                {t.arcade.deleteBtn}?
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  onDeletePublished(project.id);
                                  setConfirmDeleteGameId(null);
                                  if (activeGameId === project.id) setActiveGameId(null);
                                }}
                                className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-semibold text-white transition-all hover:bg-rose-700 active:scale-[0.98]"
                              >
                                {t.arcade.confirm}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteGameId(null)}
                                className="rounded-full border border-sky-200 bg-white px-2.5 py-0.5 text-[10px] font-semibold text-sky-700 transition-all hover:bg-sky-50 active:scale-[0.98]"
                              >
                                {t.arcade.cancel}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteGameId(project.id)}
                              className="inline-flex items-center gap-1.5 rounded-full border border-sky-200/90 bg-sky-50/75 px-3 py-1 text-[11px] font-semibold text-slate-600 shadow-2xs transition-all duration-150 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 active:scale-[0.98]"
                            >
                              <Trash2 size={11} />
                              <span>{t.arcade.deleteBtn}</span>
                            </button>
                          )
                        )}
                      </div>
                    )}

                    {/* Counters Row */}
                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] font-semibold text-slate-500">
                      <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
                        <span className="inline-flex items-center gap-1 px-1 text-slate-500" title={t.arcade.playsStat}>
                          <Play size={11} className="text-sky-500" />
                          {formatMetric(project.views)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRate(project, 'like')}
                          title={t.arcade.like}
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 transition-all active:scale-[0.96] ${
                            vote === 'like'
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-700 shadow-2xs'
                              : 'border-sky-200/90 bg-sky-50/75 text-sky-700 hover:border-sky-300 hover:bg-sky-100'
                          }`}
                        >
                          <ThumbsUp size={11} />
                          {formatMetric(project.likes)}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRate(project, 'dislike')}
                          title={t.arcade.dislike}
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 transition-all active:scale-[0.96] ${
                            vote === 'dislike'
                              ? 'border-rose-300 bg-rose-50 text-rose-700 shadow-2xs'
                              : 'border-sky-200/90 bg-sky-50/75 text-sky-700 hover:border-rose-200 hover:bg-rose-50/70 hover:text-rose-700'
                          }`}
                        >
                          <ThumbsDown size={11} />
                          {formatMetric(project.dislikes ?? 0)}
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePlay(project)}
                          title={t.arcade.comments}
                          className="inline-flex items-center gap-1 rounded-full border border-sky-200/90 bg-sky-50/75 px-2 py-0.5 text-sky-700 transition-all hover:border-sky-300 hover:bg-sky-100 active:scale-[0.96]"
                        >
                          <MessageSquare size={11} />
                          {formatMetric(totalComments)}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleShare(project)}
                        title={t.arcade.share}
                        className="inline-flex items-center gap-1 rounded-full border border-sky-200/90 bg-sky-50/75 px-2 py-1 text-sky-700 transition-all hover:border-sky-300 hover:bg-sky-100 hover:text-sky-900 active:scale-[0.96]"
                      >
                        <Share2 size={11} />
                      </button>
                    </div>

                    {/* Primary CTA */}
                    <button
                      type="button"
                      onClick={() => handlePlay(project)}
                      className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-indigo-500/25 transition-all duration-150 hover:-translate-y-0.5 hover:brightness-110 hover:shadow-lg hover:shadow-indigo-500/30 active:translate-y-0 active:scale-[0.98]"
                    >
                      <span>{t.arcade.playNow}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Full Playable Arcade Modal */}
      {activeGame && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-2 backdrop-blur-xs sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Playing ${activeGame.title}`}
        >
          <div className="flex h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            {/* Modal Header + Engagement Actions */}
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${activeGame.gradient} text-white shadow-xs`}
                >
                  {activeGame.creationType === 'game' ? (
                    <Gamepad2 size={16} />
                  ) : (
                    <Smartphone size={16} />
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-extrabold text-slate-900 sm:text-base">
                    {activeGame.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-500">
                    <span className="font-semibold text-indigo-600">
                      {t.arcade.byPrefix} {activeGame.creator || 'Creator'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {formatMetric(activeGame.views)} {t.arcade.playsSuffix}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setReplayKey(k => k + 1)}
                  title={t.arcade.restart}
                  className="inline-flex items-center gap-1.5 rounded-full border border-sky-200/90 bg-sky-50/80 px-3 py-1.5 text-xs font-semibold text-sky-700 shadow-2xs transition-all duration-150 hover:-translate-y-0.5 hover:border-sky-300 hover:bg-sky-100 hover:text-sky-900 active:scale-[0.98]"
                >
                  <RotateCcw size={13} />
                  <span className="hidden sm:inline">{t.arcade.restart}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleRate(activeGame, 'like')}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold tabular-nums shadow-2xs transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.98] ${
                    getVote(activeGame) === 'like'
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                      : 'border-sky-200/90 bg-sky-50/80 text-sky-700 hover:border-sky-300 hover:bg-sky-100 hover:text-sky-900'
                  }`}
                >
                  <ThumbsUp size={13} />
                  <span>{t.arcade.like}</span>
                  <span>{formatMetric(activeGame.likes)}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleRate(activeGame, 'dislike')}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold tabular-nums shadow-2xs transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.98] ${
                    getVote(activeGame) === 'dislike'
                      ? 'border-rose-300 bg-rose-50 text-rose-700'
                      : 'border-sky-200/90 bg-sky-50/80 text-sky-700 hover:border-rose-200 hover:bg-rose-50/80 hover:text-rose-700'
                  }`}
                >
                  <ThumbsDown size={13} />
                  <span>{t.arcade.dislike}</span>
                  <span>{formatMetric(activeGame.dislikes ?? 0)}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleShare(activeGame)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-sky-200/90 bg-sky-50/80 px-3 py-1.5 text-xs font-semibold text-sky-700 shadow-2xs transition-all duration-150 hover:-translate-y-0.5 hover:border-sky-300 hover:bg-sky-100 hover:text-sky-900 active:scale-[0.98]"
                >
                  <Share2 size={13} />
                  <span>{t.arcade.share}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveGameId(null)}
                  aria-label="Close arcade player"
                  className="ms-1 flex h-8 w-8 items-center justify-center rounded-full border border-sky-200/90 bg-sky-50/75 text-sky-700 transition-all hover:border-sky-300 hover:bg-sky-100 hover:text-sky-900 active:scale-[0.96]"
                >
                  <X size={16} />
                </button>
              </div>
            </header>

            {/* Player Body: Live PreviewFrame Runner + Upgraded Comments Sidebar */}
            <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
              <div className="relative min-h-[340px] flex-1 bg-slate-900 lg:min-h-0">
                <PreviewFrame
                  key={`${activeGame.id}-${replayKey}`}
                  code={activeGame.code}
                  loading={false}
                  hasGenerated={false}
                  creationType={activeGame.creationType}
                  onPublish={() => {}}
                  onRetry={() => setReplayKey(k => k + 1)}
                  hasError={false}
                  prompt={activeGame.title}
                />
              </div>

              <aside className="flex h-72 shrink-0 flex-col border-t border-slate-200 bg-white lg:h-auto lg:w-[360px] lg:border-s lg:border-t-0">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                    <MessageSquare size={14} className="text-indigo-600" />
                    <span>{t.arcade.comments}</span>
                    <span className="tabular-nums text-slate-500">
                      ({countProjectComments(activeGame.comments)})
                    </span>
                  </div>
                  <span className="text-[11px] font-medium tabular-nums text-slate-400">
                    {formatMetric(activeGame.shares ?? 0)} {t.arcade.sharesSuffix}
                  </span>
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto p-4">
                  {activeGame.comments.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center py-8 text-center">
                      <MessageSquare size={22} className="mb-2 text-slate-300" />
                      <p className="text-xs font-semibold text-slate-600">{t.arcade.noComments}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {t.arcade.beFirst}
                      </p>
                    </div>
                  ) : (
                    activeGame.comments.map(c => {
                      const ownParent = isOwnCommentEntry(activeGame, c);
                      const parentLiked = isCommentLiked(activeGame, c.id);
                      const isEditingParent =
                        editingTarget?.commentId === c.id && !editingTarget.replyId;
                      const isReplying = replyingToId === c.id;
                      const replies = Array.isArray(c.replies) ? c.replies : [];

                      return (
                        <div
                          key={c.id}
                          className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-3 text-xs"
                        >
                          {/* Parent Header */}
                          <div className="mb-1 flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span className="truncate font-bold text-slate-900">
                                {c.author}
                              </span>
                              {c.editedAt && (
                                <span className="text-[10px] font-normal text-slate-400">
                                  {t.arcade.editedTag}
                                </span>
                              )}
                            </div>
                            <span className="shrink-0 text-[10px] tabular-nums text-slate-400">
                              {formatRelativeTime(c.createdAt)}
                            </span>
                          </div>

                          {/* Parent Body or Inline Edit */}
                          {isEditingParent ? (
                            <div className="mt-1.5 space-y-2">
                              <textarea
                                value={editingTarget.text}
                                onChange={e =>
                                  setEditingTarget(prev =>
                                    prev ? { ...prev, text: e.target.value } : null
                                  )
                                }
                                onKeyDown={e => {
                                  if (e.key === 'Enter' && !e.shiftKey) {
                                    e.preventDefault();
                                    handleSaveEdit(activeGame);
                                  } else if (e.key === 'Escape') {
                                    setEditingTarget(null);
                                  }
                                }}
                                rows={2}
                                maxLength={280}
                                autoFocus
                                className="w-full resize-none rounded-lg border border-indigo-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                              />
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setEditingTarget(null)}
                                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                                >
                                  {t.arcade.cancel}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSaveEdit(activeGame)}
                                  disabled={!editingTarget.text.trim()}
                                  className="rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
                                >
                                  {t.arcade.saveBtn}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <p className="whitespace-pre-wrap break-words leading-relaxed text-slate-700">
                              {c.text}
                            </p>
                          )}

                          {/* Parent Action Bar: Like, Reply, Edit, Delete */}
                          {!isEditingParent && (
                            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-500">
                              <button
                                type="button"
                                onClick={() => handleToggleCommentLike(activeGame, c.id)}
                                aria-pressed={parentLiked}
                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 tabular-nums transition-all active:scale-[0.96] ${
                                  parentLiked
                                    ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                                    : 'border-sky-200/90 bg-sky-50/80 text-sky-700 hover:border-sky-300 hover:bg-sky-100'
                                }`}
                              >
                                <ThumbsUp size={11} />
                                <span>{formatMetric(c.likes ?? 0)}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  if (isReplying) {
                                    setReplyingToId(null);
                                    setReplyText('');
                                  } else {
                                    setEditingTarget(null);
                                    setReplyingToId(c.id);
                                    setReplyText('');
                                  }
                                }}
                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 transition-all active:scale-[0.96] ${
                                  isReplying
                                    ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                                    : 'border-sky-200/90 bg-sky-50/80 text-sky-700 hover:border-sky-300 hover:bg-sky-100'
                                }`}
                              >
                                <MessageSquare size={11} />
                                <span>{t.arcade.replyBtn}</span>
                              </button>

                              {ownParent && (
                                <div className="ms-auto flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReplyingToId(null);
                                      setEditingTarget({
                                        commentId: c.id,
                                        text: c.text,
                                      });
                                    }}
                                    title={t.arcade.editBtn}
                                    className="inline-flex items-center gap-1 rounded-full border border-sky-200/90 bg-sky-50/75 px-2 py-0.5 text-sky-700 transition-all hover:border-sky-300 hover:bg-sky-100 active:scale-[0.96]"
                                  >
                                    <Pencil size={10} />
                                    <span>{t.arcade.editBtn}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleDeleteCommentOrReply(activeGame, c.id)
                                    }
                                    title={t.arcade.deleteBtn}
                                    className="inline-flex items-center gap-1 rounded-full border border-sky-200/90 bg-sky-50/75 px-2 py-0.5 text-slate-600 transition-all hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 active:scale-[0.96]"
                                  >
                                    <Trash2 size={10} />
                                    <span>{t.arcade.deleteBtn}</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Inline Reply Composer */}
                          {isReplying && (
                            <form
                              onSubmit={e => {
                                e.preventDefault();
                                handleSubmitReply(activeGame, c.id);
                              }}
                              className="mt-2.5 flex items-center gap-1.5 border-t border-slate-200/70 pt-2.5"
                            >
                              <input
                                type="text"
                                value={replyText}
                                onChange={e => setReplyText(e.target.value)}
                                placeholder={`${t.arcade.replyPlaceholder} ${c.author}...`}
                                maxLength={280}
                                autoFocus
                                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
                              />
                              <button
                                type="submit"
                                disabled={!replyText.trim()}
                                className="rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
                              >
                                {t.arcade.replyBtn}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyingToId(null);
                                  setReplyText('');
                                }}
                                aria-label={t.arcade.cancel}
                                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-100"
                              >
                                <X size={12} />
                              </button>
                            </form>
                          )}

                          {/* Nested Replies */}
                          {replies.length > 0 && (
                            <div className="mt-2.5 space-y-2 border-t border-slate-200/70 pt-2.5 ps-4">
                              {replies.map(r => {
                                const ownReply = isOwnCommentEntry(activeGame, r);
                                const replyLiked = isCommentLiked(activeGame, c.id, r.id);
                                const isEditingReply =
                                  editingTarget?.commentId === c.id &&
                                  editingTarget?.replyId === r.id;

                                return (
                                  <div
                                    key={r.id}
                                    className="rounded-lg border border-slate-200/70 bg-white p-2.5"
                                  >
                                    <div className="mb-1 flex items-center justify-between gap-2">
                                      <div className="flex min-w-0 items-center gap-1.5">
                                        <span className="truncate text-[11px] font-bold text-slate-800">
                                          {r.author}
                                        </span>
                                        {r.editedAt && (
                                          <span className="text-[10px] font-normal text-slate-400">
                                            {t.arcade.editedTag}
                                          </span>
                                        )}
                                      </div>
                                      <span className="shrink-0 text-[10px] tabular-nums text-slate-400">
                                        {formatRelativeTime(r.createdAt)}
                                      </span>
                                    </div>

                                    {isEditingReply ? (
                                      <div className="mt-1 space-y-1.5">
                                        <textarea
                                          value={editingTarget.text}
                                          onChange={e =>
                                            setEditingTarget(prev =>
                                              prev ? { ...prev, text: e.target.value } : null
                                            )
                                          }
                                          onKeyDown={e => {
                                            if (e.key === 'Enter' && !e.shiftKey) {
                                              e.preventDefault();
                                              handleSaveEdit(activeGame);
                                            } else if (e.key === 'Escape') {
                                              setEditingTarget(null);
                                            }
                                          }}
                                          rows={2}
                                          maxLength={280}
                                          autoFocus
                                          className="w-full resize-none rounded-lg border border-indigo-300 bg-white px-2 py-1 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                                        />
                                        <div className="flex items-center justify-end gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => setEditingTarget(null)}
                                            className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                                          >
                                            {t.arcade.cancel}
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleSaveEdit(activeGame)}
                                            disabled={!editingTarget.text.trim()}
                                            className="rounded-md bg-indigo-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
                                          >
                                            {t.arcade.saveBtn}
                                          </button>
                                        </div>
                                      </div>
                                    ) : (
                                      <p className="whitespace-pre-wrap break-words text-[11.5px] leading-relaxed text-slate-600">
                                        {r.text}
                                      </p>
                                    )}

                                    {!isEditingReply && (
                                      <div className="mt-1.5 flex items-center gap-2 text-[10.5px] font-semibold text-slate-500">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleToggleCommentLike(activeGame, c.id, r.id)
                                          }
                                          aria-pressed={replyLiked}
                                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 tabular-nums transition-all active:scale-[0.96] ${
                                            replyLiked
                                              ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                                              : 'border-sky-200/90 bg-sky-50/80 text-sky-700 hover:border-sky-300 hover:bg-sky-100'
                                          }`}
                                        >
                                          <ThumbsUp size={10} />
                                          <span>{formatMetric(r.likes ?? 0)}</span>
                                        </button>

                                        {ownReply && (
                                          <div className="ms-auto flex items-center gap-1">
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setReplyingToId(null);
                                                setEditingTarget({
                                                  commentId: c.id,
                                                  replyId: r.id,
                                                  text: r.text,
                                                });
                                              }}
                                              title={t.arcade.editBtn}
                                              className="inline-flex items-center gap-1 rounded-full border border-sky-200/90 bg-sky-50/75 px-2 py-0.5 text-sky-700 transition-all hover:border-sky-300 hover:bg-sky-100 active:scale-[0.96]"
                                            >
                                              <Pencil size={10} />
                                              <span>{t.arcade.editBtn}</span>
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleDeleteCommentOrReply(
                                                  activeGame,
                                                  c.id,
                                                  r.id
                                                )
                                              }
                                              title={t.arcade.deleteBtn}
                                              className="inline-flex items-center gap-1 rounded-full border border-sky-200/90 bg-sky-50/75 px-2 py-0.5 text-slate-600 transition-all hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 active:scale-[0.96]"
                                            >
                                              <Trash2 size={10} />
                                              <span>{t.arcade.deleteBtn}</span>
                                            </button>
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                <form
                  onSubmit={e => {
                    e.preventDefault();
                    handleSubmitComment(activeGame);
                  }}
                  className="border-t border-slate-100 bg-white p-3"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={commentText}
                      onChange={e => setCommentText(e.target.value)}
                      placeholder={t.arcade.writeCommentPlaceholder}
                      maxLength={280}
                      className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-xs text-slate-800 placeholder-slate-400 focus:border-indigo-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
                    />
                    <button
                      type="submit"
                      disabled={!commentText.trim()}
                      aria-label="Post comment"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-xs transition-all hover:brightness-105 disabled:opacity-40"
                    >
                      <Send size={13} />
                    </button>
                  </div>
                </form>
              </aside>
            </div>
          </div>
        </div>
      )}
      {/* Edit Published Game Modal */}
      <EditPublishedGameModal
        project={editingGameProject}
        onClose={() => setEditingGameId(null)}
        onSave={(projectId, updates) => onUpdatePublished?.(projectId, updates)}
      />
    </div>
  );
}
