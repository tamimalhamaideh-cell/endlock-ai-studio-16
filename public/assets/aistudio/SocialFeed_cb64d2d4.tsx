import { useState, useRef } from 'react';
import { Gamepad2, Smartphone, TrendingUp, Heart, Eye, Download, X, Send, MessageCircle, User } from 'lucide-react';
import type { CreationType, PublishedProject, Comment } from '@/types';
import { useLanguage } from '@/i18n/LanguageContext';

interface SocialFeedProps {
  creationType: CreationType;
  publishedProjects: PublishedProject[];
  onAddComment: (projectId: string, text: string) => void;
}

interface FeedItem {
  title: string;
  author: string;
  desc: string;
  likes: number;
  views: number;
  downloads: number;
  gradient: string;
}

const GAME_FEED: FeedItem[] = [
  { title: 'Neon Serpent', author: 'pixel_wizard', desc: 'A reimagined snake game with particle trails and glow effects', likes: 1240, views: 8900, downloads: 340, gradient: 'from-cyan-500/20 to-blue-500/20' },
  { title: 'Gravity Flip', author: 'mechanic_dev', desc: 'A physics platformer where you reverse gravity with a click', likes: 890, views: 5200, downloads: 210, gradient: 'from-purple-500/20 to-pink-500/20' },
  { title: 'Orb Defender', author: 'arcade_king', desc: 'Defend your orb from waves of geometric enemies', likes: 2100, views: 15000, downloads: 870, gradient: 'from-orange-500/20 to-red-500/20' },
  { title: 'Crystal Match', author: 'casual_coder', desc: 'A relaxing match-3 puzzle with cascading crystal effects', likes: 670, views: 3400, downloads: 180, gradient: 'from-emerald-500/20 to-teal-500/20' },
  { title: 'Speed Racer X', author: 'turbo_dev', desc: 'Top-down racing with drift mechanics and track editor', likes: 1560, views: 11000, downloads: 520, gradient: 'from-yellow-500/20 to-orange-500/20' },
  { title: 'Void Shooter', author: 'space_dev', desc: 'Twin-stick shooter with procedural enemy patterns', likes: 1890, views: 13200, downloads: 640, gradient: 'from-indigo-500/20 to-blue-500/20' },
];

const APP_FEED: FeedItem[] = [
  { title: 'HabitFlow', author: 'productive_joe', desc: 'A habit tracker with visual streaks and weekly analytics', likes: 980, views: 6700, downloads: 410, gradient: 'from-emerald-500/20 to-teal-500/20' },
  { title: 'TipSplit Pro', author: 'finance_dev', desc: 'A clean tip calculator with group splitting and rounding', likes: 540, views: 2800, downloads: 190, gradient: 'from-green-500/20 to-emerald-500/20' },
  { title: 'UnitConvert', author: 'tool_maker', desc: 'A universal unit converter with 14 categories and live search', likes: 720, views: 4500, downloads: 280, gradient: 'from-teal-500/20 to-cyan-500/20' },
  { title: 'ColorPicker X', author: 'design_dev', desc: 'A color palette tool with HEX, RGB, HSL and export options', likes: 1300, views: 9200, downloads: 560, gradient: 'from-lime-500/20 to-green-500/20' },
  { title: 'QuickNotes', author: 'note_taker', desc: 'A minimalist note app with markdown support and autosave', likes: 860, views: 5100, downloads: 340, gradient: 'from-emerald-500/20 to-green-500/20' },
  { title: 'BMI Pal', author: 'health_dev', desc: 'A BMI calculator with history tracking and visual charts', likes: 430, views: 2100, downloads: 120, gradient: 'from-teal-500/20 to-emerald-500/20' },
];

function formatNum(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

interface ProjectModalProps {
  project: PublishedProject;
  onClose: () => void;
  onAddComment: (text: string) => void;
}

function ProjectModal({ project, onClose, onAddComment }: ProjectModalProps) {
  const { t } = useLanguage();
  const [commentText, setCommentText] = useState('');
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const isGame = project.creationType === 'game';

  const handlePost = () => {
    if (!commentText.trim()) return;
    onAddComment(commentText.trim());
    setCommentText('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm">
      <div className="relative flex h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0a0a12] shadow-2xl">
        {/* Header */}
        <div className="flex items-center gap-3 border-b border-white/5 px-5 py-4">
          <div className={`flex h-10 w-10 items-center justify-center rounded-lg ring-1 ${
            isGame ? 'bg-gradient-to-br from-cyan-500/20 to-blue-500/20 ring-cyan-500/30' : 'bg-gradient-to-br from-emerald-500/20 to-teal-500/20 ring-emerald-500/30'
          }`}>
            {isGame ? <Gamepad2 size={20} className="text-cyan-400" /> : <Smartphone size={20} className="text-emerald-400" />}
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="truncate text-base font-bold text-white">{project.title}</h2>
            <p className="text-xs text-gray-500">{t.feed.by} {project.creator}</p>
          </div>
          <div className="flex items-center gap-3 text-xs text-gray-500">
            <span className="flex items-center gap-1"><Heart size={12} className="text-red-400/60" /> {formatNum(project.likes)}</span>
            <span className="flex items-center gap-1"><Eye size={12} /> {formatNum(project.views)}</span>
          </div>
          <button
            onClick={onClose}
            className="ml-2 flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        {/* Player + comments split */}
        <div className="flex flex-1 flex-col overflow-hidden lg:flex-row">
          {/* Player */}
          <div className="flex-1 overflow-hidden bg-[#080810]">
            <iframe
              ref={iframeRef}
              title={project.title}
              className="h-full w-full border-0"
              sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-forms allow-popups allow-modals allow-presentation"
              srcDoc={project.code}
            />
          </div>

          {/* Comments sidebar */}
          <div className="flex h-48 flex-col border-t border-white/5 lg:h-auto lg:w-[320px] lg:border-l lg:border-t-0">
            <div className="flex items-center gap-2 border-b border-white/5 px-4 py-3">
              <MessageCircle size={16} className="text-gray-400" />
              <span className="text-sm font-semibold text-white">{t.feed.comments}</span>
              <span className="ml-auto text-xs text-gray-500">{project.comments.length}</span>
            </div>

            {/* Comment list */}
            <div className="flex-1 overflow-y-auto px-4 py-3">
              {project.comments.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                  <MessageCircle size={28} className="text-gray-700" />
                  <p className="text-xs text-gray-600">{t.feed.noComments}<br />{t.feed.beFirst}</p>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {project.comments.map(c => (
                    <div key={c.id} className="flex gap-2.5">
                      <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                        isGame ? 'bg-cyan-500/10 text-cyan-400' : 'bg-emerald-500/10 text-emerald-400'
                      }`}>
                        <User size={14} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-white">{c.author}</p>
                        <p className="mt-0.5 text-xs leading-relaxed text-gray-400 break-words">{c.text}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Comment input */}
            <div className="border-t border-white/5 p-3">
              <div className="flex items-center gap-2">
                <input
                  value={commentText}
                  onChange={e => setCommentText(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handlePost()}
                  placeholder={t.feed.writeComment}
                  className="flex-1 rounded-xl border border-white/10 bg-[#111118] px-3 py-2.5 text-sm text-white placeholder-gray-600 outline-none transition-colors focus:border-cyan-500/40"
                />
                <button
                  onClick={handlePost}
                  disabled={!commentText.trim()}
                  className={`flex h-10 w-10 items-center justify-center rounded-xl text-white transition-all hover:scale-105 disabled:opacity-40 disabled:hover:scale-100 ${
                    isGame ? 'bg-gradient-to-r from-cyan-500 to-blue-500' : 'bg-gradient-to-r from-emerald-500 to-teal-500'
                  }`}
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

export function SocialFeed({ creationType, publishedProjects, onAddComment }: SocialFeedProps) {
  const { t } = useLanguage();
  const isGame = creationType === 'game';
  const staticItems = isGame ? GAME_FEED : APP_FEED;
  const [selectedProject, setSelectedProject] = useState<PublishedProject | null>(null);

  const currentSelected = selectedProject
    ? publishedProjects.find(p => p.id === selectedProject.id) || null
    : null;

  const handleAddComment = (text: string) => {
    if (!currentSelected) return;
    onAddComment(currentSelected.id, text);
  };

  return (
    <div className="flex h-full flex-col bg-[#0a0a12]">
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-white/5 px-5 py-4">
        <div className={`flex h-9 w-9 items-center justify-center rounded-lg ring-1 ${isGame ? 'bg-gradient-to-br from-cyan-500/20 to-blue-500/20 ring-cyan-500/30' : 'bg-gradient-to-br from-emerald-500/20 to-teal-500/20 ring-emerald-500/30'}`}>
          {isGame ? <Gamepad2 size={18} className="text-cyan-400" /> : <Smartphone size={18} className="text-emerald-400" />}
        </div>
        <div>
          <h2 className="text-sm font-bold text-white">
            {isGame ? t.feed.arcadeFeed : t.feed.appStoreFeed}
          </h2>
          <p className="text-xs text-gray-500">
            {isGame ? t.feed.trendingGames : t.feed.popularApps}
          </p>
        </div>
        <div className="ml-auto flex items-center gap-1.5 rounded-lg bg-white/5 px-3 py-1.5 text-xs text-gray-400">
          <TrendingUp size={12} className="text-emerald-400" />
          {t.feed.trending}
        </div>
      </div>

      {/* Feed grid */}
      <div className="flex-1 overflow-y-auto p-5">
        {/* User-published projects first */}
        {publishedProjects.length > 0 && (
          <div className="mb-5">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-500">
              {isGame ? t.feed.yourPublishedGames : t.feed.yourPublishedApps}
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {publishedProjects.map(item => (
                <div
                  key={item.id}
                  onClick={() => setSelectedProject(item)}
                  className="group cursor-pointer rounded-2xl border border-white/10 bg-gradient-to-br from-[#0d0d18] to-[#101020] p-5 transition-all duration-300 hover:scale-[1.02] hover:border-white/20 hover:shadow-xl"
                >
                  <div className={`relative mb-4 flex h-28 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br ${item.gradient}`}>
                    <div className="absolute inset-0 opacity-20" style={{ backgroundImage: `linear-gradient(rgba(255,255,255,0.3) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.3) 1px, transparent 1px)`, backgroundSize: '20px 20px' }} />
                    {isGame ? (
                      <Gamepad2 size={36} className="relative text-white/40 transition-transform group-hover:scale-110" />
                    ) : (
                      <Smartphone size={36} className="relative text-white/40 transition-transform group-hover:scale-110" />
                    )}
                    <span className={`absolute top-2 right-2 rounded-full px-2 py-0.5 text-[10px] font-semibold text-white ${isGame ? 'bg-cyan-500/30' : 'bg-emerald-500/30'}`}>
                      {t.feed.new}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-white">{item.title}</h3>
                  <p className="mt-0.5 text-xs text-gray-500">{t.feed.by} {item.creator}</p>
                  <div className="mt-4 flex items-center gap-4 text-xs text-gray-500">
                    <span className="flex items-center gap-1"><Heart size={12} className="text-red-400/60" /> {formatNum(item.likes)}</span>
                    <span className="flex items-center gap-1"><Eye size={12} /> {formatNum(item.views)}</span>
                    <span className="flex items-center gap-1"><MessageCircle size={12} /> {item.comments.length}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Static community feed */}
        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-500">
          {isGame ? t.feed.communityGames : t.feed.communityApps}
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {staticItems.map(item => (
            <div
              key={item.title}
              className="group cursor-pointer rounded-2xl border border-white/10 bg-gradient-to-br from-[#0d0d18] to-[#101020] p-5 transition-all duration-300 hover:scale-[1.02] hover:border-white/20 hover:shadow-xl"
            >
              <div className={`relative mb-4 flex h-28 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br ${item.gradient}`}>
                <div className="absolute inset-0 opacity-20" style={{ backgroundImage: `linear-gradient(rgba(255,255,255,0.3) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.3) 1px, transparent 1px)`, backgroundSize: '20px 20px' }} />
                {isGame ? (
                  <Gamepad2 size={36} className="relative text-white/40 transition-transform group-hover:scale-110" />
                ) : (
                  <Smartphone size={36} className="relative text-white/40 transition-transform group-hover:scale-110" />
                )}
              </div>
              <h3 className="text-sm font-bold text-white">{item.title}</h3>
              <p className="mt-0.5 text-xs text-gray-500">{t.feed.by} {item.author}</p>
              <p className="mt-2 text-xs leading-relaxed text-gray-400">{item.desc}</p>
              <div className="mt-4 flex items-center gap-4 text-xs text-gray-500">
                <span className="flex items-center gap-1"><Heart size={12} className="text-red-400/60" /> {formatNum(item.likes)}</span>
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
          onClose={() => setSelectedProject(null)}
          onAddComment={handleAddComment}
        />
      )}
    </div>
  );
}
