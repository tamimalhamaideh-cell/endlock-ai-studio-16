import { useState, useEffect, useRef } from 'react';
import { X, Rocket, Loader2, Upload, Camera, Trash2, Image as ImageIcon } from 'lucide-react';
import type { CreationType } from '@/types';
import { useLanguage } from '@/i18n/LanguageContext';
import { autoCapturePreviewCover, resizeCoverImage } from '@/utils/coverImage';

interface PublishModalProps {
  open: boolean;
  onClose: () => void;
  onPublish: (input: {
    title: string;
    creator: string;
    desc: string;
    coverImage?: string;
  }) => void;
  creationType: CreationType;
  defaultCreator?: string;
  defaultTitle?: string;
  defaultDesc?: string;
  previewCode?: string;
}

export function PublishModal({
  open,
  onClose,
  onPublish,
  creationType,
  defaultCreator = '',
  defaultTitle = '',
  defaultDesc = '',
  previewCode = '',
}: PublishModalProps) {
  const { t } = useLanguage();
  const [title, setTitle] = useState(defaultTitle);
  const [creator, setCreator] = useState(defaultCreator);
  const [desc, setDesc] = useState(defaultDesc);
  const [coverImage, setCoverImage] = useState<string>('');
  const [coverError, setCoverError] = useState('');
  const [publishing, setPublishing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isGame = creationType === 'game';

  useEffect(() => {
    if (!open) return;
    if (!creator.trim() && defaultCreator) {
      setCreator(defaultCreator);
    }
    if (!title.trim() && defaultTitle) {
      setTitle(defaultTitle);
    }
    if (!desc.trim() && defaultDesc) {
      setDesc(defaultDesc);
    }
  }, [open, defaultCreator, defaultTitle, defaultDesc, creator, title, desc]);

  if (!open) return null;

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCoverError('');
    try {
      const resized = await resizeCoverImage(file);
      setCoverImage(resized);
    } catch (err) {
      setCoverError(err instanceof Error ? err.message : 'Could not load image.');
    }
  };

  const handleAutoCapture = () => {
    setCoverError('');
    const captured = autoCapturePreviewCover(
      previewCode,
      title.trim() || defaultTitle || 'Untitled Game',
      creationType
    );
    if (captured) {
      setCoverImage(captured);
    } else {
      setCoverError('Could not capture a thumbnail preview.');
    }
  };

  const handleSubmit = () => {
    if (!title.trim() || !creator.trim()) return;
    setPublishing(true);
    setTimeout(() => {
      onPublish({
        title: title.trim(),
        creator: creator.trim(),
        desc:
          desc.trim() ||
          (isGame
            ? 'A custom playable AI-built game.'
            : 'A custom interactive AI-built web app.'),
        ...(coverImage ? { coverImage } : {}),
      });
      setTitle('');
      setCreator(defaultCreator);
      setDesc('');
      setCoverImage('');
      setCoverError('');
      setPublishing(false);
    }, 350);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Publish creation"
    >
      <div className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl shadow-slate-900/15 sm:p-7">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          aria-label="Close"
        >
          <X size={18} />
        </button>

        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-50 to-cyan-50 ring-1 ring-indigo-200/80 shadow-xs">
            <Rocket size={20} className="text-indigo-600" />
          </div>
          <div>
            <h2 className="text-lg font-bold tracking-tight text-slate-900">
              {isGame ? t.publish.toArcade : t.publish.toAppStore}
            </h2>
            <p className="text-xs text-slate-500">
              {isGame ? t.publish.shareGame : t.publish.shareApp}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          {/* (a) Game Title & Creator */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                {isGame ? t.publish.gameTitle : t.publish.projectTitle}
              </label>
              <input
                value={title}
                onChange={e => setTitle(e.target.value)}
                maxLength={64}
                placeholder={isGame ? t.publish.titlePlaceholderGame : t.publish.titlePlaceholderApp}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition-colors focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-500/15"
                autoFocus
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                {t.publish.creatorName}
              </label>
              <input
                value={creator}
                onChange={e => setCreator(e.target.value)}
                maxLength={48}
                placeholder={t.publish.creatorPlaceholder}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none transition-colors focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-500/15"
              />
            </div>
          </div>

          {/* (b) Game Bio / Idea Description */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                {isGame ? t.publish.gameBioLabel : t.publish.appBioLabel}
              </label>
              <span className="text-[11px] tabular-nums text-slate-400">
                {desc.length}/320
              </span>
            </div>
            <textarea
              value={desc}
              onChange={e => setDesc(e.target.value)}
              maxLength={320}
              rows={3}
              placeholder={isGame ? t.publish.gameBioPlaceholder : t.publish.appBioPlaceholder}
              className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-slate-900 placeholder-slate-400 outline-none transition-colors focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-500/15"
            />
          </div>

          {/* (c) Game Cover Image */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                {isGame ? t.publish.gameCoverLabel : t.publish.coverImageLabel}
              </label>
              {coverImage && (
                <button
                  type="button"
                  onClick={() => setCoverImage('')}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700"
                >
                  <Trash2 size={11} />
                  {t.publish.removeCover}
                </button>
              )}
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70">
              {coverImage ? (
                <div className="relative aspect-video w-full overflow-hidden bg-slate-900">
                  <img
                    src={coverImage}
                    alt={title || 'Cover preview'}
                    className="h-full w-full object-cover"
                  />
                </div>
              ) : (
                <div className="flex aspect-video w-full flex-col items-center justify-center gap-1.5 px-4 text-center">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-slate-400 ring-1 ring-slate-200/80">
                    <ImageIcon size={18} />
                  </div>
                  <p className="text-xs font-semibold text-slate-600">
                    {t.publish.coverHint}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {t.publish.coverOptional}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 border-t border-slate-200/80 bg-white px-3 py-2.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleCoverUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-sky-200/90 bg-sky-50/80 px-3.5 py-2 text-xs font-semibold text-sky-700 shadow-2xs transition-all duration-150 hover:-translate-y-0.5 hover:border-sky-300 hover:bg-sky-100/85 hover:text-sky-900 active:translate-y-0 active:scale-[0.98]"
                >
                  <Upload size={13} />
                  <span>{t.publish.uploadImage}</span>
                </button>

                <button
                  type="button"
                  onClick={handleAutoCapture}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-sky-200/90 bg-sky-50/80 px-3.5 py-2 text-xs font-semibold text-sky-700 shadow-2xs transition-all duration-150 hover:-translate-y-0.5 hover:border-sky-300 hover:bg-sky-100/85 hover:text-sky-900 active:scale-[0.98]"
                >
                  <Camera size={13} />
                  <span>{t.publish.autoCapture}</span>
                </button>
              </div>
            </div>

            {coverError && (
              <p className="mt-1.5 text-xs font-medium text-rose-600">{coverError}</p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleSubmit}
          disabled={!title.trim() || !creator.trim() || publishing}
          className="group mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 px-6 py-3.5 text-sm font-semibold text-white shadow-md shadow-emerald-500/25 transition-all duration-150 hover:-translate-y-0.5 hover:brightness-105 hover:shadow-lg hover:shadow-emerald-500/35 active:translate-y-0 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0 disabled:hover:brightness-100"
        >
          {publishing ? (
            <>
              <Loader2 size={17} className="animate-spin" />
              {t.publish.publishing}
            </>
          ) : (
            <>
              <Rocket size={17} className="transition-transform group-hover:translate-x-0.5" />
              {t.publish.publishNow}
            </>
          )}
        </button>
      </div>
    </div>
  );
}
