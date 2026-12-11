import { useState } from 'react';
import { X, Rocket, Loader2 } from 'lucide-react';
import type { CreationType } from '@/types';
import { useLanguage } from '@/i18n/LanguageContext';

interface PublishModalProps {
  open: boolean;
  onClose: () => void;
  onPublish: (title: string, creator: string) => void;
  creationType: CreationType;
}

export function PublishModal({ open, onClose, onPublish, creationType }: PublishModalProps) {
  const { t } = useLanguage();
  const [title, setTitle] = useState('');
  const [creator, setCreator] = useState('');
  const [publishing, setPublishing] = useState(false);
  const isGame = creationType === 'game';

  if (!open) return null;

  const handleSubmit = () => {
    if (!title.trim() || !creator.trim()) return;
    setPublishing(true);
    setTimeout(() => {
      onPublish(title.trim(), creator.trim());
      setTitle('');
      setCreator('');
      setPublishing(false);
    }, 600);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="relative w-full max-w-md rounded-2xl border border-white/10 bg-[#0a0a12] p-8 shadow-2xl">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 text-gray-500 transition-colors hover:text-white"
          aria-label="Close"
        >
          <X size={20} />
        </button>

        <div className="mb-6 flex justify-center">
          <div className={`flex h-16 w-16 items-center justify-center rounded-full ring-1 ${
            isGame
              ? 'bg-gradient-to-br from-cyan-500/20 to-blue-500/20 ring-cyan-500/30'
              : 'bg-gradient-to-br from-emerald-500/20 to-teal-500/20 ring-emerald-500/30'
          }`}>
            <Rocket size={28} className={isGame ? 'text-cyan-400' : 'text-emerald-400'} />
          </div>
        </div>

        <h2 className="mb-2 text-center text-xl font-bold text-white">
          {isGame ? t.publish.toArcade : t.publish.toAppStore}
        </h2>
        <p className="mb-6 text-center text-sm text-gray-400">
          {isGame ? t.publish.shareGame : t.publish.shareApp}
        </p>

        <div className="flex flex-col gap-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-gray-400">
              {t.publish.projectTitle}
            </label>
            <input
              value={title}
              onChange={e => setTitle(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleSubmit()}
              placeholder={isGame ? t.publish.titlePlaceholderGame : t.publish.titlePlaceholderApp}
              className="w-full rounded-xl border border-white/10 bg-[#111118] px-4 py-3 text-sm text-white placeholder-gray-600 outline-none transition-colors focus:border-cyan-500/40"
              autoFocus
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-gray-400">
              {t.publish.creatorName}
            </label>
            <input
              value={creator}
              onChange={e => setCreator(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleSubmit()}
              placeholder={t.publish.creatorPlaceholder}
              className="w-full rounded-xl border border-white/10 bg-[#111118] px-4 py-3 text-sm text-white placeholder-gray-600 outline-none transition-colors focus:border-cyan-500/40"
            />
          </div>
        </div>

        <button
          onClick={handleSubmit}
          disabled={!title.trim() || !creator.trim() || publishing}
          className={`group mt-6 flex w-full items-center justify-center gap-2 rounded-xl px-6 py-3.5 font-semibold text-white transition-all hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100 ${
            isGame
              ? 'bg-gradient-to-r from-cyan-500 to-blue-500 hover:shadow-lg hover:shadow-cyan-500/30'
              : 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:shadow-lg hover:shadow-emerald-500/30'
          }`}
        >
          {publishing ? (
            <>
              <Loader2 size={18} className="animate-spin" />
              {t.publish.publishing}
            </>
          ) : (
            <>
              <Rocket size={18} className="transition-transform group-hover:translate-x-0.5" />
              {t.publish.publishNow}
            </>
          )}
        </button>
      </div>
    </div>
  );
}
