import { useState } from 'react';
import { Copy, Check, Rocket, Sparkles } from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageContext';

export interface PlanMessageSegment {
  type: 'text' | 'prompt';
  content: string;
}

export function parsePromptBoxSegments(rawText: string): PlanMessageSegment[] {
  const text = (rawText || '').trim();
  if (!text) return [];

  const segments: PlanMessageSegment[] = [];
  const regex = /\[PROMPT_BOX\]([\s\S]*?)\[\/PROMPT_BOX\]/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const before = text.slice(lastIndex, match.index).trim();
    if (before) {
      segments.push({ type: 'text', content: before });
    }
    const promptBody = (match[1] || '').trim();
    if (promptBody) {
      segments.push({ type: 'prompt', content: promptBody });
    }
    lastIndex = match.index + match[0].length;
  }

  const remaining = text.slice(lastIndex).trim();
  if (remaining) {
    // Gracefully handle an unclosed [PROMPT_BOX] tag if the model stopped mid-tag
    const openMatch = remaining.match(/^([\s\S]*?)\[PROMPT_BOX\]([\s\S]+)$/i);
    if (openMatch) {
      const before = (openMatch[1] || '').trim();
      const body = (openMatch[2] || '').replace(/\[\/PROMPT_BOX\]/gi, '').trim();
      if (before) segments.push({ type: 'text', content: before });
      if (body) segments.push({ type: 'prompt', content: body });
    } else {
      segments.push({ type: 'text', content: remaining });
    }
  }

  return segments;
}

export function extractPlanBuildPrompt(rawText: string): string {
  const segments = parsePromptBoxSegments(rawText);
  const promptSegments = segments.filter(s => s.type === 'prompt');
  if (promptSegments.length > 0) {
    return promptSegments[promptSegments.length - 1].content;
  }
  return '';
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
}

interface PromptBoxCardProps {
  promptText: string;
  onSendToBuilder?: (prompt: string) => void;
  builderBusy?: boolean;
}

function PromptBoxCard({
  promptText,
  onSendToBuilder,
  builderBusy = false,
}: PromptBoxCardProps) {
  const { t } = useLanguage();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await copyTextToClipboard(promptText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="my-2.5 overflow-hidden rounded-xl border border-indigo-200/90 bg-gradient-to-br from-indigo-50/90 via-white to-sky-50/80 shadow-xs">
      <div className="flex items-center justify-between gap-2 border-b border-indigo-100 bg-indigo-50/70 px-3 py-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-indigo-800">
          <Sparkles size={12} className="text-indigo-600" />
          {t.planActions.readyPromptTitle}
        </span>
      </div>

      <div className="whitespace-pre-wrap px-3.5 py-2.5 text-[12px] leading-relaxed text-slate-800">
        {promptText}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-indigo-100/80 bg-white/75 px-3 py-2">
        <button
          type="button"
          onClick={handleCopy}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold shadow-2xs transition-all duration-150 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] ${
            copied
              ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
              : 'border-sky-200/90 bg-sky-50/90 text-sky-700 hover:border-sky-300 hover:bg-sky-100/85 hover:text-sky-900'
          }`}
        >
          {copied ? (
            <>
              <Check size={12} />
              <span>{t.planActions.copied}</span>
            </>
          ) : (
            <>
              <Copy size={12} />
              <span>{t.planActions.copyPrompt}</span>
            </>
          )}
        </button>

        {onSendToBuilder && (
          <button
            type="button"
            onClick={() => onSendToBuilder(promptText)}
            disabled={builderBusy}
            title={builderBusy ? 'Wait for the current build to finish' : 'Switch to Build mode and build this prompt now'}
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 px-3.5 py-1.5 text-[11px] font-semibold text-white shadow-sm shadow-indigo-500/25 transition-all duration-150 hover:-translate-y-0.5 hover:brightness-110 hover:shadow-md hover:shadow-indigo-500/30 active:translate-y-0 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0"
          >
            <Rocket size={12} />
            <span>{t.planActions.sendToBuilder}</span>
          </button>
        )}
      </div>
    </div>
  );
}

interface PlanMessageBodyProps {
  messageText: string;
  onSendToBuilder?: (prompt: string) => void;
  builderBusy?: boolean;
}

export function PlanMessageBody({
  messageText,
  onSendToBuilder,
  builderBusy = false,
}: PlanMessageBodyProps) {
  const segments = parsePromptBoxSegments(messageText);

  if (segments.length === 0) {
    return <div className="whitespace-pre-wrap">{messageText}</div>;
  }

  return (
    <div className="space-y-2">
      {segments.map((seg, idx) =>
        seg.type === 'prompt' ? (
          <PromptBoxCard
            key={`prompt-${idx}`}
            promptText={seg.content}
            onSendToBuilder={onSendToBuilder}
            builderBusy={builderBusy}
          />
        ) : (
          <div key={`text-${idx}`} className="whitespace-pre-wrap">
            {seg.content}
          </div>
        )
      )}
    </div>
  );
}

interface PlanPromptActionsProps {
  messageText: string;
  onSendToBuilder?: (prompt: string) => void;
  builderBusy?: boolean;
}

export function PlanPromptActions({
  messageText,
  onSendToBuilder,
  builderBusy = false,
}: PlanPromptActionsProps) {
  const promptText = extractPlanBuildPrompt(messageText);
  if (!promptText) return null;

  return (
    <PromptBoxCard
      promptText={promptText}
      onSendToBuilder={onSendToBuilder}
      builderBusy={builderBusy}
    />
  );
}
