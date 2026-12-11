import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  FileCode2,
  FileText,
  Loader2,
  Wrench,
  Zap,
} from 'lucide-react';
import type { BuildActivityEntry, BuildChecklistStep } from '@/types';

interface LiveProgressCardProps {
  steps: BuildChecklistStep[];
  loading?: boolean;
  code?: string;
  statusMessage?: string;
  activities?: BuildActivityEntry[];
  generatedFiles?: string[];
  buildDurationMs?: number;
  isError?: boolean;
  onSelectCodeFile?: (filePath: string) => void;
}

function formatDurationMs(ms: number): string {
  if (ms < 100) return '<0.1s';
  if (ms < 10000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.round(ms / 1000)}s`;
}

export function LiveProgressCard({
  steps,
  loading = false,
  code = '',
  statusMessage,
  activities = [],
  generatedFiles = [],
  buildDurationMs,
  isError = false,
  onSelectCodeFile,
}: LiveProgressCardProps) {
  const [now, setNow] = useState(() => Date.now());
  const [showLiveCode, setShowLiveCode] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (!loading) {
      setShowLiveCode(false);
      return;
    }
    setCollapsed(false);
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(timer);
  }, [loading]);

  if (!loading && steps.length === 0 && activities.length === 0 && generatedFiles.length === 0) {
    return null;
  }

  const firstStartedAt = steps.find(s => typeof s.startedAt === 'number')?.startedAt;
  const computedTotalMs =
    typeof buildDurationMs === 'number'
      ? buildDurationMs
      : firstStartedAt
      ? Math.max(0, now - firstStartedAt)
      : 0;

  const completedCount = steps.filter(s => s.status === 'done').length;
  const activeStep = steps.find(s => s.status === 'in_progress');
  const allDone = steps.length > 0 && completedCount === steps.length;
  const isCooldown = Boolean(statusMessage && statusMessage.includes('⏳'));

  // Unique generated/edited file chips
  const seenPaths = new Set<string>();
  const filePaths: string[] = [];
  for (const act of activities) {
    if (act.kind === 'file' && act.filePath && !seenPaths.has(act.filePath)) {
      seenPaths.add(act.filePath);
      filePaths.push(act.filePath);
    }
  }
  for (const fp of generatedFiles) {
    if (fp && !seenPaths.has(fp)) {
      seenPaths.add(fp);
      filePaths.push(fp);
    }
  }

  // Meaningful diagnostic notes (cooldown/relay/hook auto-imports/errors)
  const importantNotes = activities.filter(
    a =>
      a.kind === 'heal' ||
      a.kind === 'error' ||
      (a.kind === 'info' &&
        /handing off|cooldown|retry|hook guard|kilo|quota|compact/i.test(a.text))
  );

  const headerTitle = loading
    ? activeStep?.label || statusMessage || 'Building project...'
    : isError
    ? 'Build interrupted'
    : `Built cleanly (${completedCount}/${steps.length || 5} steps)`;

  return (
    <div
      className={`overflow-hidden rounded-xl border bg-white shadow-2xs transition-colors ${
        loading
          ? 'border-indigo-200/90'
          : isError
          ? 'border-red-200/90'
          : 'border-slate-200/90'
      }`}
    >
      {/* Checklist Card Header */}
      <button
        type="button"
        onClick={() => !loading && setCollapsed(c => !c)}
        className={`flex w-full items-center gap-2 px-3 py-2 text-left transition-colors ${
          loading
            ? 'cursor-default bg-gradient-to-r from-indigo-50/80 via-white to-violet-50/60'
            : 'bg-slate-50/80 hover:bg-slate-100/70'
        }`}
      >
        {loading ? (
          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-indigo-600">
            <Loader2 size={11} className="animate-spin" />
          </span>
        ) : isError ? (
          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600">
            <AlertCircle size={11} />
          </span>
        ) : (
          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
            <Check size={10} strokeWidth={3} />
          </span>
        )}

        <span
          className={`min-w-0 flex-1 truncate text-[11px] font-semibold ${
            loading
              ? 'text-indigo-900'
              : isError
              ? 'text-red-700'
              : allDone
              ? 'text-slate-800'
              : 'text-slate-700'
          }`}
        >
          {headerTitle}
        </span>

        {computedTotalMs > 0 && (
          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-slate-500">
            {formatDurationMs(computedTotalMs)}
          </span>
        )}

        {!loading &&
          (collapsed ? (
            <ChevronDown size={13} className="shrink-0 text-slate-400" />
          ) : (
            <ChevronUp size={13} className="shrink-0 text-slate-400" />
          ))}
      </button>

      {/* Cooldown / Routing Banner while generating */}
      {loading && statusMessage && (
        <div
          className={`flex items-center gap-1.5 border-t px-3 py-1.5 text-[10.5px] font-medium ${
            isCooldown
              ? 'border-amber-100 bg-amber-50/80 text-amber-800'
              : 'border-indigo-100/70 bg-indigo-50/45 text-indigo-700'
          }`}
        >
          <Zap size={11} className="shrink-0" />
          <span className="min-w-0 flex-1 truncate">{statusMessage}</span>
        </div>
      )}

      {/* Checklist Rows */}
      {!collapsed && (
        <div className="border-t border-slate-100 px-3 py-2.5">
          <ul className="space-y-1.5">
            {steps.map(step => {
              const isDone = step.status === 'done';
              const isInProgress = step.status === 'in_progress';
              const isStepError = step.status === 'error';

              const stepElapsed =
                typeof step.startedAt === 'number'
                  ? typeof step.completedAt === 'number'
                    ? Math.max(0, step.completedAt - step.startedAt)
                    : isInProgress
                    ? Math.max(0, now - step.startedAt)
                    : null
                  : null;

              return (
                <li key={step.id} className="flex items-center gap-2 text-[11px]">
                  {isDone ? (
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white shadow-2xs">
                      <Check size={10} strokeWidth={3} />
                    </span>
                  ) : isInProgress ? (
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200">
                      <Loader2 size={10} className="animate-spin" />
                    </span>
                  ) : isStepError ? (
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600">
                      <AlertCircle size={10} />
                    </span>
                  ) : (
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                      <span className="h-2.5 w-2.5 rounded-full border border-slate-300 bg-slate-50" />
                    </span>
                  )}

                  <span
                    className={`min-w-0 flex-1 truncate ${
                      isDone
                        ? 'font-medium text-slate-700'
                        : isInProgress
                        ? 'font-semibold text-slate-900'
                        : isStepError
                        ? 'font-medium text-red-700'
                        : 'text-slate-400'
                    }`}
                  >
                    {step.label}
                  </span>

                  {step.detail && (isDone || isInProgress || isStepError) && (
                    <span className="max-w-[110px] truncate rounded bg-slate-100 px-1.5 py-0.5 text-[9.5px] font-medium text-slate-500">
                      {step.detail}
                    </span>
                  )}

                  {stepElapsed !== null && (isDone || isInProgress || isStepError) && (
                    <span
                      className={`shrink-0 text-[10px] font-medium tabular-nums ${
                        isInProgress ? 'text-indigo-600' : 'text-slate-400'
                      }`}
                    >
                      {formatDurationMs(stepElapsed)}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>

          {/* Important Diagnostics (Relay / Hook Auto-Import / Errors) */}
          {importantNotes.length > 0 && (
            <div className="mt-2 space-y-1 border-t border-slate-100 pt-2">
              {importantNotes.map(note => (
                <div
                  key={note.id}
                  className={`flex items-start gap-1.5 rounded-lg px-2 py-1 text-[10.5px] leading-snug ${
                    note.kind === 'error'
                      ? 'bg-amber-50 text-amber-800'
                      : note.kind === 'heal'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-50 text-slate-600'
                  }`}
                >
                  {note.kind === 'error' ? (
                    <AlertCircle size={11} className="mt-0.5 shrink-0 text-amber-600" />
                  ) : note.kind === 'heal' ? (
                    <Wrench size={11} className="mt-0.5 shrink-0 text-emerald-600" />
                  ) : (
                    <Zap size={11} className="mt-0.5 shrink-0 text-indigo-500" />
                  )}
                  <span className="min-w-0 flex-1 break-words">{note.text}</span>
                </div>
              ))}
            </div>
          )}

          {/* Clickable Generated File Chips */}
          {filePaths.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1 border-t border-slate-100 pt-2">
              {filePaths.map(fp => (
                <button
                  key={fp}
                  type="button"
                  onClick={() => onSelectCodeFile?.(fp)}
                  title={`Open ${fp} in Code view`}
                  className="inline-flex items-center gap-1 rounded-md border border-indigo-200/80 bg-indigo-50/40 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 transition-colors hover:border-indigo-400 hover:bg-indigo-50"
                >
                  <FileText size={10} className="shrink-0 text-indigo-500" />
                  <span className="max-w-[160px] truncate">{fp}</span>
                </button>
              ))}
            </div>
          )}

          {/* Live Stream Output Drawer */}
          {loading && code && (
            <div className="mt-2 border-t border-slate-100 pt-1.5">
              <button
                type="button"
                onClick={() => setShowLiveCode(v => !v)}
                className="flex w-full items-center gap-1.5 text-[10px] font-semibold text-slate-500 transition-colors hover:text-indigo-700"
              >
                <FileCode2 size={11} />
                <span>Live stream output</span>
                <span className="flex-1" />
                {showLiveCode ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
              </button>
              {showLiveCode && (
                <pre className="mt-1.5 max-h-32 overflow-auto rounded-lg border border-slate-200/80 bg-slate-50 p-2 text-[10px] leading-relaxed text-slate-600">
                  <code>{code.slice(-1400)}</code>
                </pre>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
