import { useEffect, useState } from 'react';
import { Loader2, Check, ChevronDown, ChevronUp, Code2 } from 'lucide-react';

interface LiveProgressCardProps {
  loading: boolean;
  code: string;
}

const STEPS = [
  { label: 'Structuring game loop & physics', match: /game.?loop|physics|update|delta/i },
  { label: 'Generating SVG sprites & Pollinations art', match: /svg|sprite|texture|pollinations|image/i },
  { label: 'Synthesizing Web Audio effects', match: /audio|oscillator|noise|sound|reverb/i },
  { label: 'Wiring multiplayer rooms & AI bot', match: /peer|multiplayer|room|bot/i },
  { label: 'Polishing HUD, colors & restart flow', match: /hud|score|restart|color|palette/i },
];

export function LiveProgressCard({ loading, code }: LiveProgressCardProps) {
  const [elapsed, setElapsed] = useState(0);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!loading) { setElapsed(0); setExpanded(false); return; }
    const timer = setInterval(() => setElapsed(s => s + 1), 1000);
    return () => clearInterval(timer);
  }, [loading]);

  if (!loading) return null;

  // Steps "complete" based on how long generation has been running —
  // mirrors the streaming progress feel while the single request is in flight.
  const doneCount = Math.min(STEPS.length, Math.floor(elapsed / 4) + (code ? 1 : 0));

  return (
    <div className="mb-3 overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-sm">
      <div className="flex items-center gap-2.5 border-b border-[#F1F5F9] bg-[#F8FAFC] px-3.5 py-2.5">
        <Loader2 size={14} className="animate-spin text-indigo-600" />
        <span className="flex-1 text-xs font-semibold text-slate-700">
          {elapsed < 4 ? 'Starting generation...' : 'Building your game...'}
        </span>
        <span className="text-[10px] font-medium text-slate-400">{elapsed}s</span>
      </div>
      <div className="px-3.5 py-3">
        <ul className="space-y-2">
          {STEPS.map((step, i) => {
            const done = i < doneCount;
            const active = i === doneCount;
            return (
              <li key={step.label} className="flex items-center gap-2 text-[11px]">
                {done ? (
                  <Check size={12} className="shrink-0 text-emerald-500" />
                ) : active ? (
                  <Loader2 size={12} className="shrink-0 animate-spin text-indigo-500" />
                ) : (
                  <span className="h-3 w-3 shrink-0 rounded-full border border-slate-200" />
                )}
                <span className={done ? 'text-slate-600' : active ? 'font-medium text-slate-900' : 'text-slate-400'}>
                  {done || active ? step.label : 'Ready for this step'}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
      {code && (
        <div className="border-t border-[#F1F5F9]">
          <button
            onClick={() => setExpanded(e => !e)}
            className="flex w-full items-center gap-2 px-3.5 py-2 text-[11px] font-medium text-slate-500 transition-colors hover:bg-[#F8FAFC] hover:text-slate-700"
          >
            <Code2 size={12} />
            Live code preview
            <span className="flex-1" />
            {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>
          {expanded && (
            <pre className="max-h-32 overflow-auto border-t border-[#F1F5F9] bg-[#F8FAFC] px-3.5 py-2 text-[10px] leading-relaxed text-slate-600">
              <code>{code.slice(-1200)}</code>
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
