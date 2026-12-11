import { useState, useRef, useEffect } from 'react';
import {
  FolderClock,
  Gamepad2,
  Smartphone,
  Trash2,
  Search,
  Pencil,
  Check,
  X,
  Calendar,
  Clock,
  AlertCircle,
  Plus,
} from 'lucide-react';
import type { SavedProject, CreationType } from '@/types';
import { useLanguage } from '@/i18n/LanguageContext';

interface ProjectsTabProps {
  creationType: CreationType;
  projects: SavedProject[];
  loading: boolean;
  error: string;
  onLoadProject: (project: SavedProject) => void;
  onDeleteProject: (id: string) => void;
  onRenameProject: (id: string, title: string) => void;
  onCreateNew: () => void;
}

function formatRelativeDate(iso: string, t: ReturnType<typeof useLanguage>['t']): string {
  const date = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHr = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHr / 24);

  if (diffMin < 1) return t.projects.justNow;
  if (diffMin < 60) return `${diffMin}${t.projects.mAgo}`;
  if (diffHr < 24) return `${diffHr}${t.projects.hAgo}`;
  if (diffDay < 7) return `${diffDay}${t.projects.dAgo}`;
  if (diffDay < 30) return `${Math.floor(diffDay / 7)}${t.projects.wAgo}`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatFullDate(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function ProjectsTab({
  creationType,
  projects,
  loading,
  error,
  onLoadProject,
  onDeleteProject,
  onRenameProject,
  onCreateNew,
}: ProjectsTabProps) {
  const { t } = useLanguage();
  const isGame = creationType === 'game';
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<'all' | CreationType>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const editInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editingId && editInputRef.current) {
      editInputRef.current.focus();
      editInputRef.current.select();
    }
  }, [editingId]);

  const filtered = projects.filter(p => {
    const typeMatch = filterType === 'all' || p.creation_type === filterType;
    const searchMatch =
      !search ||
      p.title.toLowerCase().includes(search.toLowerCase()) ||
      p.prompt.toLowerCase().includes(search.toLowerCase());
    return typeMatch && searchMatch;
  });

  const handleStartRename = (project: SavedProject) => {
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

  const handleCancelRename = () => {
    setEditingId(null);
    setEditTitle('');
  };

  const handleDelete = (id: string) => {
    onDeleteProject(id);
    setConfirmDeleteId(null);
  };

  const accentRing = isGame ? 'ring-cyan-500/30' : 'ring-emerald-500/30';

  const filterLabels: Record<string, string> = {
    all: t.projects.filterAll,
    game: t.projects.filterGames,
    app: t.projects.filterApps,
  };

  return (
    <div className="flex h-full flex-col bg-[#0a0a12]">
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-white/5 px-5 py-4">
        <div className={`flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-amber-500/20 to-orange-500/20 ring-1 ${accentRing}`}>
          <FolderClock size={18} className="text-amber-400" />
        </div>
        <div className="flex-1">
          <h2 className="text-sm font-bold text-white">{t.projects.title}</h2>
          <p className="text-xs text-gray-500">
            {isGame ? t.projects.savedGames : t.projects.savedApps}
          </p>
        </div>
        <span className="rounded-full bg-white/5 px-3 py-1.5 text-xs font-medium text-gray-400">
          {filtered.length} {filtered.length === 1 ? t.projects.projectCount : t.projects.projectCountPlural}
        </span>
      </div>

      {/* Search + filter bar */}
      <div className="flex items-center gap-3 border-b border-white/5 px-5 py-3">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-600" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={t.projects.searchPlaceholder}
            className="w-full rounded-lg border border-white/10 bg-[#111118] py-2 pl-9 pr-3 text-xs text-white placeholder-gray-600 outline-none transition-colors focus:border-white/25"
          />
        </div>
        <div className="flex gap-1.5">
          {(['all', 'game', 'app'] as const).map(type => (
            <button
              key={type}
              onClick={() => setFilterType(type)}
              className={`rounded-lg px-3 py-2 text-xs font-medium transition-all ${
                filterType === type
                  ? 'bg-white/10 text-white ring-1 ring-white/20'
                  : 'text-gray-500 hover:bg-white/5 hover:text-gray-300'
              }`}
            >
              {filterLabels[type]}
            </button>
          ))}
        </div>
      </div>

      {/* Project list */}
      <div className="flex-1 overflow-y-auto p-5">
        {error && (
          <div className="mb-4 flex items-center gap-3 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3">
            <AlertCircle size={16} className="shrink-0 text-red-400" />
            <p className="flex-1 text-sm text-red-300">{error}</p>
          </div>
        )}

        {loading ? (
          <div className="flex h-full flex-col items-center justify-center gap-3">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/10 border-t-white/40" />
            <p className="text-sm text-gray-500">{t.projects.loadingProjects}</p>
          </div>
        ) : filtered.length === 0 ? (
          /* Empty state */
          <div className="flex h-full flex-col items-center justify-center gap-6">
            <div className="relative">
              <div className="absolute inset-0 animate-pulse rounded-3xl blur-2xl bg-amber-500/5" />
              <div className="relative flex h-20 w-20 items-center justify-center rounded-3xl border border-white/10 bg-white/5">
                <FolderClock size={36} className="text-gray-600" />
              </div>
            </div>
            <div className="text-center">
              <p className="text-base font-semibold text-gray-400">
                {projects.length === 0 ? t.projects.noProjects : t.projects.noMatches}
              </p>
              <p className="mt-1 text-sm text-gray-600">
                {projects.length === 0 ? t.projects.noProjectsDesc : t.projects.noMatchesDesc}
              </p>
            </div>
            {projects.length === 0 && (
              <button
                onClick={onCreateNew}
                className={`group flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white transition-all hover:scale-[1.03] ${
                  isGame
                    ? 'bg-gradient-to-r from-cyan-500 to-blue-500 hover:shadow-lg hover:shadow-cyan-500/30'
                    : 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:shadow-lg hover:shadow-emerald-500/30'
                }`}
              >
                <Plus size={16} className="transition-transform group-hover:rotate-90" />
                {isGame ? t.projects.createFirstGame : t.projects.createFirstApp}
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {filtered.map(project => {
              const projectIsGame = project.creation_type === 'game';
              const isEditing = editingId === project.id;
              const isConfirmingDelete = confirmDeleteId === project.id;

              return (
                <div
                  key={project.id}
                  className="group relative flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#0d0d18] to-[#101020] transition-all duration-300 hover:border-white/20 hover:shadow-xl"
                >
                  {/* Top accent bar */}
                  <div className={`h-1 w-full ${projectIsGame ? 'bg-gradient-to-r from-cyan-500/40 to-blue-500/40' : 'bg-gradient-to-r from-emerald-500/40 to-teal-500/40'}`} />

                  <div className="flex flex-1 flex-col p-4">
                    {/* Title + type badge */}
                    <div className="mb-3 flex items-start gap-3">
                      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                        projectIsGame
                          ? 'bg-cyan-500/10 text-cyan-400'
                          : 'bg-emerald-500/10 text-emerald-400'
                      }`}>
                        {projectIsGame ? <Gamepad2 size={18} /> : <Smartphone size={18} />}
                      </div>
                      <div className="min-w-0 flex-1">
                        {isEditing ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              ref={editInputRef}
                              value={editTitle}
                              onChange={e => setEditTitle(e.target.value)}
                              onKeyDown={e => {
                                if (e.key === 'Enter') handleConfirmRename();
                                if (e.key === 'Escape') handleCancelRename();
                              }}
                              className="w-full rounded-lg border border-white/20 bg-[#111118] px-2 py-1 text-sm font-bold text-white outline-none focus:border-white/40"
                            />
                            <button
                              onClick={handleConfirmRename}
                              className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400 transition-colors hover:bg-emerald-500/30"
                            >
                              <Check size={14} />
                            </button>
                            <button
                              onClick={handleCancelRename}
                              className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/5 text-gray-400 transition-colors hover:bg-white/10 hover:text-white"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        ) : (
                          <h3 className="truncate text-sm font-bold text-white">{project.title}</h3>
                        )}
                        <div className="mt-1 flex items-center gap-3 text-[11px] text-gray-600">
                          <span className="flex items-center gap-1" title={formatFullDate(project.created_at)}>
                            <Calendar size={10} />
                            {formatRelativeDate(project.created_at, t)}
                          </span>
                          {project.updated_at !== project.created_at && (
                            <span className="flex items-center gap-1 text-gray-700" title={formatFullDate(project.updated_at)}>
                              <Clock size={10} />
                              {formatRelativeDate(project.updated_at, t)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Prompt preview */}
                    <p className="mb-4 line-clamp-2 flex-1 text-xs leading-relaxed text-gray-500">
                      {project.prompt}
                    </p>

                    {/* Action bar */}
                    <div className="flex items-center gap-2 border-t border-white/5 pt-3">
                      {isConfirmingDelete ? (
                        <>
                          <span className="flex-1 text-xs text-red-400">{t.projects.deleteConfirm}</span>
                          <button
                            onClick={() => handleDelete(project.id)}
                            className="flex items-center gap-1.5 rounded-lg bg-red-500/20 px-3 py-1.5 text-xs font-medium text-red-400 transition-colors hover:bg-red-500/30"
                          >
                            <Check size={12} /> {t.projects.confirm}
                          </button>
                          <button
                            onClick={() => setConfirmDeleteId(null)}
                            className="flex items-center gap-1.5 rounded-lg bg-white/5 px-3 py-1.5 text-xs font-medium text-gray-400 transition-colors hover:bg-white/10 hover:text-white"
                          >
                            <X size={12} /> {t.projects.cancel}
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            onClick={() => onLoadProject(project)}
                            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition-all hover:scale-[1.03] ${
                              projectIsGame
                                ? 'bg-gradient-to-r from-cyan-500/80 to-blue-500/80 hover:from-cyan-500 hover:to-blue-500'
                                : 'bg-gradient-to-r from-emerald-500/80 to-teal-500/80 hover:from-emerald-500 hover:to-teal-500'
                            }`}
                          >
                            <Plus size={12} />
                            {t.projects.openInEditor}
                          </button>
                          <button
                            onClick={() => handleStartRename(project)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-white/5 hover:text-white"
                            title={t.projects.rename}
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            onClick={() => setConfirmDeleteId(project.id)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-red-500/10 hover:text-red-400"
                            title={t.projects.delete}
                          >
                            <Trash2 size={13} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
