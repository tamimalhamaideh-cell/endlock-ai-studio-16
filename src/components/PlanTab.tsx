import { useState, useRef, useEffect } from 'react';
import { Lightbulb, Loader2, Send, Sparkles, RotateCcw } from 'lucide-react';
import type { CreationType, PlanMessage } from '@/types';
import { useLanguage } from '@/i18n/LanguageContext';
import { generatePlan, getStoredByokConfig, getStoredUserEmail } from '@/services/aiService';
import { PlanMessageBody } from '@/components/PlanPromptActions';

interface PlanTabProps {
  creationType: CreationType;
  planMessages?: PlanMessage[];
  onPlanMessagesChange?: (messages: PlanMessage[]) => void;
  onSendToBuilder?: (prompt: string) => void;
  builderBusy?: boolean;
  onRequireEmail?: () => void;
}

export function PlanTab({
  creationType,
  planMessages,
  onPlanMessagesChange,
  onSendToBuilder,
  builderBusy = false,
  onRequireEmail,
}: PlanTabProps) {
  const { t, language } = useLanguage();
  const [localMessages, setLocalMessages] = useState<PlanMessage[]>([]);
  const messages = planMessages ?? localMessages;
  const setMessages = (updater: PlanMessage[] | ((prev: PlanMessage[]) => PlanMessage[])) => {
    const next = typeof updater === 'function' ? updater(messages) : updater;
    if (onPlanMessagesChange) {
      onPlanMessagesChange(next);
    } else {
      setLocalMessages(next);
    }
  };

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [lastPrompt, setLastPrompt] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  const isGame = creationType === 'game';
  const starters = isGame
    ? [t.plan.starterGame1, t.plan.starterGame2, t.plan.starterGame3]
    : [t.plan.starterApp1, t.plan.starterApp2, t.plan.starterApp3];

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, loading]);

  const handleSend = async (text?: string) => {
    const prompt = (text || input).trim();
    if (!prompt || loading) return;

    if (!getStoredByokConfig() && !getStoredUserEmail()) {
      onRequireEmail?.();
      return;
    }

    const userMsg: PlanMessage = {
      id: `${Date.now()}-u`,
      role: 'user',
      text: prompt,
      createdAt: Date.now(),
    };
    const nextWithUser = [...messages, userMsg];
    setMessages(nextWithUser);
    setInput('');
    setLoading(true);
    setLastPrompt(prompt);

    const history = messages
      .filter(m => !m.isError)
      .map(m => ({ role: m.role, text: m.text }));
    const result = await generatePlan(prompt, creationType, undefined, history, undefined, language);

    if (result.error) {
      setMessages([
        ...nextWithUser,
        {
          id: `${Date.now()}-e`,
          role: 'assistant',
          text: result.error,
          createdAt: Date.now(),
          isError: true,
        },
      ]);
    } else {
      setMessages([
        ...nextWithUser,
        {
          id: `${Date.now()}-a`,
          role: 'assistant',
          text: result.text || 'No response generated.',
          createdAt: Date.now(),
        },
      ]);
    }

    setLoading(false);
  };

  const handleRetry = () => {
    if (!lastPrompt || loading) return;
    setMessages(prev => prev.filter(m => !m.isError).slice(0, -1));
    void handleSend(lastPrompt);
  };

  const hasError = messages.length > 0 && messages[messages.length - 1].isError;

  return (
    <div className="flex h-full flex-col bg-[#F8FAFC]">
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-slate-200/80 bg-white/95 px-5 py-4 backdrop-blur-sm">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 ring-1 ring-amber-200/80">
          <Lightbulb size={18} className="text-amber-600" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-bold text-slate-900">
            {isGame ? t.plan.gameBrainstorm : t.plan.appBrainstorm}
          </h2>
          <p className="truncate text-xs text-slate-500">
            {isGame ? t.plan.gameBrainstormDesc : t.plan.appBrainstormDesc}
          </p>
        </div>
        <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700">
          {t.plan.freeUnlimited}
        </span>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 py-5">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-5">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-slate-200 bg-white shadow-sm">
              <Sparkles size={28} className="text-indigo-500" />
            </div>
            <div className="text-center">
              <p className="text-base font-bold text-slate-800">
                {isGame ? t.plan.whatGame : t.plan.whatApp}
              </p>
              <p className="mt-1 max-w-sm text-sm text-slate-500">{t.plan.pickStarter}</p>
            </div>
            <div className="flex w-full max-w-md flex-col gap-2">
              {starters.map(s => (
                <button
                  key={s}
                  onClick={() => handleSend(s)}
                  className="rounded-xl border border-sky-200/90 bg-sky-50/60 px-4 py-3 text-left text-xs font-semibold text-sky-800 shadow-2xs transition-all duration-150 hover:-translate-y-0.5 hover:border-sky-300 hover:bg-sky-100/80 hover:text-sky-950 hover:shadow-sm active:translate-y-0 active:scale-[0.99]"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {messages.map(msg => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm'
                      : msg.isError
                      ? 'border border-red-200 bg-red-50 text-red-700'
                      : 'border border-slate-200 bg-white text-slate-700 shadow-xs'
                  }`}
                >
                  {msg.role === 'assistant' && !msg.isError ? (
                    <PlanMessageBody
                      messageText={msg.text}
                      onSendToBuilder={onSendToBuilder}
                      builderBusy={builderBusy}
                    />
                  ) : (
                    <div className="whitespace-pre-wrap">{msg.text}</div>
                  )}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
                  <Loader2 size={14} className="animate-spin text-indigo-600" />
                  <span className="text-sm text-slate-600">{t.plan.brainstorming}</span>
                </div>
              </div>
            )}
            {hasError && !loading && (
              <div className="flex justify-start">
                <button
                  onClick={handleRetry}
                  className="flex items-center gap-2 rounded-full border border-sky-200/90 bg-sky-50/80 px-4 py-2 text-xs font-semibold text-sky-700 shadow-2xs transition-all duration-150 hover:-translate-y-0.5 hover:border-sky-300 hover:bg-sky-100 active:scale-[0.98]"
                >
                  <RotateCcw size={14} />
                  Retry
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Input */}
      <div className="border-t border-slate-200/80 bg-white p-4">
        <div className="flex items-center gap-2">
          <input
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleSend()}
            placeholder={isGame ? t.plan.describeGameIdea : t.plan.describeAppIdea}
            disabled={loading}
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm text-slate-900 placeholder-slate-400 outline-none transition-colors focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-500/15"
          />
          <button
            onClick={() => handleSend()}
            disabled={loading || !input.trim()}
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 text-white shadow-md shadow-indigo-500/25 transition-all duration-150 hover:-translate-y-0.5 hover:brightness-110 hover:shadow-lg active:translate-y-0 active:scale-[0.98] disabled:opacity-40 disabled:hover:translate-y-0"
          >
            <Send size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
