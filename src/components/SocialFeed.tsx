import { useState, useRef } from 'react';
import { Gamepad2, Layers, TrendingUp, Heart, Eye, Download, X, Send, MessageCircle, User, ThumbsUp, ThumbsDown, Share2, Check } from 'lucide-react';
import type { CreationType, ProjectVote, PublishedProject } from '@/types';
import { useLanguage } from '@/i18n/LanguageContext';

interface SocialFeedProps {
  creationType: CreationType;
  publishedProjects: PublishedProject[];
  projectVotes?: Record<string, ProjectVote>;
  onAddComment: (projectId: string, text: string) => void;
  onPlayProject?: (projectId: string) => void;
  onRateProject?: (projectId: string, vote: ProjectVote) => void;
  onShareProject?: (projectId: string) => void;
}

interface FeedItem {
  title: string;
  author: string;
  desc: string;
  kind: 'app' | 'game';
  likes: number;
  views: number;
  downloads: number;
  gradient: string;
  iconBg: string;
}

const FEATURED_SHOWCASE: FeedItem[] = [
  {
    title: 'PulseCRM Studio',
    author: 'alex_ships',
    desc: 'Pipeline dashboard with drag-and-drop deals, revenue charts, and CSV export',
    kind: 'app',
    likes: 1420,
    views: 9800,
    downloads: 520,
    gradient: 'from-indigo-50 via-violet-50 to-cyan-50',
    iconBg: 'text-indigo-600',
  },
  {
    title: 'Neon Drift 3D',
    author: 'studio_vortex',
    desc: 'Three.js synthwave racer with drift physics, lap timer, and spatial audio',
    kind: 'game',
    likes: 1240,
    views: 8900,
    downloads: 340,
    gradient: 'from-cyan-50 via-sky-50 to-indigo-50',
    iconBg: 'text-cyan-600',
  },
  {
    title: 'HabitFlow Tracker',
    author: 'productive_joe',
    desc: 'Daily habit & streak planner with interactive weekly progress charts',
    kind: 'app',
    likes: 980,
    views: 6700,
    downloads: 410,
    gradient: 'from-emerald-50 via-teal-50 to-cyan-50',
    iconBg: 'text-emerald-600',
  },
  {
    title: 'SplitBill Pro',
    author: 'finance_dev',
    desc: 'Instant group expense splitter with tax/tip rounding and receipt breakdown',
    kind: 'app',
    likes: 760,
    views: 4900,
    downloads: 290,
    gradient: 'from-violet-50 via-purple-50 to-pink-50',
    iconBg: 'text-violet-600',
  },
  {
    title: 'Gravity Flip',
    author: 'mechanic_dev',
    desc: 'Physics platformer where you reverse gravity on the fly with combo rings',
    kind: 'game',
    likes: 890,
    views: 5200,
    downloads: 210,
    gradient: 'from-amber-50 via-orange-50 to-rose-50',
    iconBg: 'text-orange-600',
  },
  {
    title: 'FocusNotes MD',
    author: 'note_taker',
    desc: 'Minimalist markdown workspace with live preview, tags, and instant search',
    kind: 'app',
    likes: 860,
    views: 5100,
    downloads: 340,
    gradient: 'from-sky-50 via-blue-50 to-indigo-50',
    iconBg: 'text-blue-600',
  },
];

function formatNum(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

interface ProjectModalProps {
  project: PublishedProject;
  vote?: ProjectVote;
  onClose: () => void;
  onAddComment: (text: string) => void;
  onRate?: (vote: ProjectVote) => void;
  onShare?: () => void;
}

function ProjectModal({ project, vote, onClose, onAddComment, onRate, onShare }: ProjectModalProps) {
  const { t } = useLanguage();
  const [commentText, setCommentText] = useState('');
  const [copiedShare, setCopiedShare] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const isGame = project.creationType === 'game';

  const handlePost = () => {
    if (!commentText.trim()) return;
    onAddComment(commentText.trim());
    setCommentText('');
  };

  const handleShare = () => {
    onShare?.();
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-sm">
      <div className="relative flex h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-white px-5 py-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 ring-1 ring-indigo-200/80">
            {isGame ? <Gamepad2 size={18} className="text-indigo-600" /> : <Layers size={18} className="text-indigo-600" />}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-bold text-slate-900">{project.title}</h2>
            <p className="text-xs text-slate-500">{t.feed.by} {project.creator}</p>
          </div>
          <div className="flex items-center gap-2 text-xs tabular-nums text-slate-500">
            <span className="flex items-center gap-1 px-1.5"><Eye size={12} /> {formatNum(project.views)}</span>
            {onRate ? (
              <>
                <button
                  type="button"
                  onClick={() => onRate('like')}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold transition-colors ${
                    vote === 'like'
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <ThumbsUp size={12} />
                  {formatNum(project.likes)}
                </button>
                <button
                  type="button"
                  onClick={() => onRate('dislike')}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold transition-colors ${
                    vote === 'dislike'
                      ? 'border-rose-300 bg-rose-50 text-rose-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <ThumbsDown size={12} />
                  {formatNum(project.dislikes || 0)}
                </button>
              </>
            ) : (
              <span className="flex items-center gap-1"><Heart size={12} className="text-rose-500" /> {formatNum(project.likes)}</span>
            )}
            {onShare && (
              <button
                type="button"
                onClick={handleShare}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-600 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
              >
                {copiedShare ? <Check size={12} className="text-emerald-600" /> : <Share2 size={12} />}
                {copiedShare ? 'Copied' : formatNum(project.shares || 0)}
              </button>
            )}
          </div>
          <button
            onClick={onClose}
            className="ml-2 flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={18} />
          </button>
        </div>

        {/* Player + comments split */}
        <div className="flex flex-1 flex-col overflow-hidden lg:flex-row">
          {/* Player */}
          <div className="flex-1 overflow-hidden bg-[#f8fafc]">
            <iframe
              ref={iframeRef}
              title={project.title}
              className="h-full w-full border-0"
              sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-forms allow-popups allow-modals allow-presentation"
              srcDoc={project.code}
            />
          </div>

          {/* Comments sidebar */}
          <div className="flex h-48 flex-col border-t border-slate-200 bg-white lg:h-auto lg:w-[320px] lg:border-l lg:border-t-0">
            <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3">
              <MessageCircle size={15} className="text-slate-400" />
              <span className="text-sm font-semibold text-slate-900">{t.feed.comments}</span>
              <span className="ml-auto text-xs font-medium tabular-nums text-slate-500">{project.comments.length}</span>
            </div>

            {/* Comment list */}
            <div className="flex-1 overflow-y-auto px-4 py-3">
              {project.comments.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                  <MessageCircle size={26} className="text-slate-300" />
                  <p className="text-xs text-slate-500">{t.feed.noComments}<br />{t.feed.beFirst}</p>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {project.comments.map(c => (
                    <div key={c.id} className="flex gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                        <User size={14} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-900">{c.author}</p>
                        <p className="mt-0.5 break-words text-xs leading-relaxed text-slate-600">{c.text}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Comment input */}
            <div className="border-t border-slate-100 p-3">
              <div className="flex items-center gap-2">
                <input
                  value={commentText}
                  onChange={e => setCommentText(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handlePost()}
                  placeholder={t.feed.writeComment}
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition-colors focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-500/15"
                />
                <button
                  onClick={handlePost}
                  disabled={!commentText.trim()}
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-xs transition-all hover:brightness-105 disabled:opacity-40"
                >
                  <Send size={16} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SocialFeed({
  creationType,
  publishedProjects,
  projectVotes = {},
  onAddComment,
  onPlayProject,
  onRateProject,
  onShareProject,
}: SocialFeedProps) {
  const { t } = useLanguage();
  const isGame = creationType === 'game';
  const [selectedProject, setSelectedProject] = useState<PublishedProject | null>(null);

  const currentSelected = selectedProject
    ? publishedProjects.find(p => p.id === selectedProject.id) || null
    : null;

  const handleOpenProject = (item: PublishedProject) => {
    onPlayProject?.(item.id);
    setSelectedProject(item);
  };

  const handleAddComment = (text: string) => {
    if (!currentSelected) return;
    onAddComment(currentSelected.id, text);
  };

  const handleShare = async (project: PublishedProject) => {
    onShareProject?.(project.id);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(
          `Play "${project.title}" by ${project.creator} on Endlock AI — ${window.location.href}`
        );
      }
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="flex h-full flex-col bg-[#F8FAFC]">
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-slate-200/80 bg-white/95 px-5 py-4 backdrop-blur-sm">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 ring-1 ring-indigo-200/80">
          <Layers size={18} className="text-indigo-600" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-bold text-slate-900">
            {isGame ? t.feed.arcadeFeed : t.feed.appStoreFeed}
          </h2>
          <p className="truncate text-xs text-slate-500">
            {isGame ? t.feed.trendingGames : t.feed.popularApps}
          </p>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
          <TrendingUp size={12} className="text-emerald-600" />
          {t.feed.trending}
        </div>
      </div>

      {/* Feed grid */}
      <div className="flex-1 overflow-y-auto p-5">
        {/* User-published projects first */}
        {publishedProjects.length > 0 && (
          <div className="mb-6">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
              {isGame ? t.feed.yourPublishedGames : t.feed.yourPublishedApps}
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {publishedProjects.map(item => (
                <div
                  key={item.id}
                  onClick={() => handleOpenProject(item)}
                  className="group cursor-pointer rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md hover:shadow-indigo-500/10"
                >
                  <div className="relative mb-4 flex h-28 items-center justify-center overflow-hidden rounded-xl border border-slate-100 bg-gradient-to-br from-indigo-50 via-violet-50 to-cyan-50">
                    <Layers size={34} className="relative text-indigo-500 transition-transform group-hover:scale-110" />
                    <span className="absolute right-2.5 top-2.5 rounded-full bg-indigo-600 px-2.5 py-0.5 text-[10px] font-semibold text-white shadow-xs">
                      {t.feed.new}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                  <p className="mt-0.5 text-xs text-slate-500">{t.feed.by} {item.creator}</p>
                  <div className="mt-4 flex items-center gap-4 text-xs tabular-nums text-slate-500">
                    <span className="flex items-center gap-1"><ThumbsUp size={12} className="text-emerald-600" /> {formatNum(item.likes)}</span>
                    <span className="flex items-center gap-1"><ThumbsDown size={12} className="text-rose-500" /> {formatNum(item.dislikes || 0)}</span>
                    <span className="flex items-center gap-1"><Eye size={12} /> {formatNum(item.views)}</span>
                    <span className="flex items-center gap-1"><MessageCircle size={12} /> {item.comments.length}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Static community showcase featuring both Apps & Games */}
        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
          {isGame ? t.feed.communityGames : t.feed.communityApps}
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {FEATURED_SHOWCASE.map(item => (
            <div
              key={item.title}
              className="group rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md hover:shadow-indigo-500/10"
            >
              <div className={`relative mb-4 flex h-28 items-center justify-center overflow-hidden rounded-xl border border-slate-100 bg-gradient-to-br ${item.gradient}`}>
                {item.kind === 'game' ? (
                  <Gamepad2 size={34} className={`relative ${item.iconBg} transition-transform group-hover:scale-110`} />
                ) : (
                  <Layers size={34} className={`relative ${item.iconBg} transition-transform group-hover:scale-110`} />
                )}
                <span className="absolute right-2.5 top-2.5 rounded-full border border-white/80 bg-white/85 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600 backdrop-blur-xs">
                  {item.kind === 'game' ? 'Game' : 'Web App'}
                </span>
              </div>
              <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
              <p className="mt-0.5 text-xs text-slate-500">{t.feed.by} {item.author}</p>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">{item.desc}</p>
              <div className="mt-4 flex items-center gap-4 text-xs tabular-nums text-slate-500">
                <span className="flex items-center gap-1"><Heart size={12} className="text-rose-500" /> {formatNum(item.likes)}</span>
                <span className="flex items-center gap-1"><Eye size={12} /> {formatNum(item.views)}</span>
                <span className="flex items-center gap-1"><Download size={12} /> {formatNum(item.downloads)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Project player modal */}
      {currentSelected && (
        <ProjectModal
          project={currentSelected}
          vote={projectVotes[currentSelected.id]}
          onClose={() => setSelectedProject(null)}
          onAddComment={handleAddComment}
          onRate={onRateProject ? vote => onRateProject(currentSelected.id, vote) : undefined}
          onShare={onShareProject ? () => void handleShare(currentSelected) : undefined}
        />
      )}
    </div>
  );
}
