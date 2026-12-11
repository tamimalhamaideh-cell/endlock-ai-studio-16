import { useState, useEffect, useRef } from 'react';
import { X, Upload, Camera, Trash2, Check, Image as ImageIcon } from 'lucide-react';
import type { PublishedProject } from '@/types';
import { autoCapturePreviewCover, resizeCoverImage } from '@/utils/coverImage';
import { useLanguage } from '@/i18n/LanguageContext';

interface EditPublishedGameModalProps {
  project: PublishedProject | null;
  onClose: () => void;
  onSave: (
    projectId: string,
    updates: { title: string; desc: string; coverImage: string | null }
  ) => void;
}

export function EditPublishedGameModal({
  project,
  onClose,
  onSave,
}: EditPublishedGameModalProps) {
  const { t } = useLanguage();
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [coverImage, setCoverImage] = useState<string | null>(null);
  const [coverError, setCoverError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!project) return;
    setTitle(project.title);
    setDesc(project.desc || '');
    setCoverImage(project.coverImage || null);
    setCoverError('');
  }, [project]);

  if (!project) return null;

  const handleUploadCover = async (e: React.ChangeEvent<HTMLInputElement>) => {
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
      project.code,
      title.trim() || project.title,
      project.creationType
    );
    if (captured) {
      setCoverImage(captured);
    } else {
      setCoverError('Could not capture a thumbnail preview.');
    }
  };

  const handleSave = () => {
    if (!title.trim()) return;
    onSave(project.id, {
      title: title.trim(),
      desc: desc.trim() || project.desc,
      coverImage,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Edit ${project.title}`}
    >
      <div className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close edit modal"
          className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
        >
          <X size={18} />
        </button>

        <h3 className="text-lg font-bold tracking-tight text-slate-900">
          {t.publish.editGameTitle}
        </h3>
        <p className="mt-0.5 text-xs text-slate-500">
          {t.publish.editGameSubtitle}
        </p>

        <div className="mt-5 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
              {t.publish.gameTitle}
            </label>
            <input
              value={title}
              onChange={e => setTitle(e.target.value)}
              maxLength={64}
              placeholder={t.publish.titlePlaceholderGame}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none transition-colors focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-500/15"
              autoFocus
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                {t.publish.gameBioLabel}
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
              placeholder={t.publish.gameBioPlaceholder}
              className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-slate-900 outline-none transition-colors focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-500/15"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                {t.publish.coverImageLabel}
              </label>
              {coverImage && (
                <button
                  type="button"
                  onClick={() => setCoverImage(null)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700"
                >
                  <Trash2 size={11} />
                  {t.publish.removeCover}
                </button>
              )}
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70">
              {coverImage ? (
                <div className="aspect-video w-full overflow-hidden bg-slate-900">
                  <img
                    src={coverImage}
                    alt={title || project.title}
                    className="h-full w-full object-cover"
                  />
                </div>
              ) : (
                <div
                  className={`flex aspect-video w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br ${project.gradient} px-4 text-center`}
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/90 text-slate-600 shadow-xs">
                    <ImageIcon size={18} />
                  </div>
                  <p className="text-xs font-semibold text-slate-700">
                    Using gradient banner
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 border-t border-slate-200/80 bg-white px-3 py-2.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadCover}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-sky-200/90 bg-sky-50/80 px-3.5 py-2 text-xs font-semibold text-sky-700 shadow-2xs transition-all duration-150 hover:-translate-y-0.5 hover:border-sky-300 hover:bg-sky-100/85 hover:text-sky-900 active:translate-y-0 active:scale-[0.98]"
                >
                  <Upload size={13} />
                  <span>{t.publish.uploadNewCover}</span>
                </button>

                <button
                  type="button"
                  onClick={handleAutoCapture}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-sky-200/90 bg-sky-50/80 px-3.5 py-2 text-xs font-semibold text-sky-700 shadow-2xs transition-all duration-150 hover:-translate-y-0.5 hover:border-sky-300 hover:bg-sky-100/85 hover:text-sky-900 active:translate-y-0 active:scale-[0.98]"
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

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-sky-200/90 bg-sky-50/75 px-4 py-2 text-xs font-semibold text-sky-700 shadow-2xs transition-all duration-150 hover:border-sky-300 hover:bg-sky-100 hover:text-sky-900 active:scale-[0.98]"
          >
            {t.publish.cancel}
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!title.trim()}
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 px-5 py-2 text-xs font-semibold text-white shadow-md shadow-indigo-500/25 transition-all duration-150 hover:-translate-y-0.5 hover:brightness-110 hover:shadow-lg active:translate-y-0 active:scale-[0.98] disabled:opacity-40 disabled:hover:translate-y-0"
          >
            <Check size={14} />
            {t.publish.saveChanges}
          </button>
        </div>
      </div>
    </div>
  );
}
