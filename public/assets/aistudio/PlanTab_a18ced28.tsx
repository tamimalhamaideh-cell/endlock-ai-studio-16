import { useState, useRef, useEffect } from 'react';
import { Lightbulb, Loader2, Send, Sparkles, RotateCcw } from 'lucide-react';
import type { CreationType } from '@/types';
import { useLanguage } from '@/i18n/LanguageContext';
import { generatePlan } from '@/services/aiService';

interface PlanTabProps {
  creationType: CreationType;
}

interface Message {
  role: 'user' | 'assistant';
  text: string;
  isError?: boolean;
}

export function PlanTab({ creationType }: PlanTabProps) {
  const { t } = useLanguage();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [lastPrompt, setLastPrompt] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  const isGame = creationType === 'game';
  const starters = isGame
    ? [t.plan.starterGame1, t.plan.starterGame2, t.plan.starterGame3]
    : [t.plan.starterApp1, t.plan.starterApp2, t.plan.starterApp3];

  useEffect(() => {
    setMessages([]);
  }, [creationType]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = async (text?: string) => {
    const prompt = (text || input).trim();
    if (!prompt || loading) return;

    const userMsg: Message = { role: 'user', text: prompt };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);
    setLastPrompt(prompt);

    const result = await generatePlan(prompt, creationType);

    if (result.error) {
      setMessages(prev => [...prev, { role: 'assistant', text: result.error!, isError: true }]);
    } else {
      setMessages(prev => [...prev, { role: 'assistant', text: result.text || 'No response generated.' }]);
    }

    setLoading(false);
  };

  const handleRetry = () => {
    if (!lastPrompt || loading) return;
    // Remove the last error message and retry
    setMessages(prev => {
      const filtered = prev.filter(m => !m.isError);
      return filtered.slice(0, -1); // Remove last assistant msg (the error)
    });
    handleSend(lastPrompt);
  };

  const hasError = messages.length > 0 && messages[messages.length - 1].isError;

  return (
    <div className="flex h-full flex-col bg-[#0a0a12]">
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-white/5 px-5 py-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-amber-500/20 to-orange-500/20 ring-1 ring-amber-500/30">
          <Lightbulb size={18} className="text-amber-400" />
        </div>
        <div>
          <h2 className="text-sm font-bold text-white">
            {isGame ? t.plan.gameBrainstorm : t.plan.appBrainstorm}
          </h2>
          <p className="text-xs text-gray-500">
            {isGame ? t.plan.gameBrainstormDesc : t.plan.appBrainstormDesc}
          </p>
          <span className="ml-auto rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-400 ring-1 ring-emerald-500/20">
            {t.plan.freeUnlimited}
          </span>
        </div>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 py-4">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-6">
            <div className="flex h-20 w-20 items-center justify-center rounded-3xl border border-white/10 bg-white/5">
              <Sparkles size={32} className="text-gray-600" />
            </div>
            <div className="text-center">
              <p className="text-base font-semibold text-gray-400">
                {isGame ? t.plan.whatGame : t.plan.whatApp}
              </p>
              <p className="mt-1 text-sm text-gray-600">{t.plan.pickStarter}</p>
            </div>
            <div className="flex flex-col gap-2">
              {starters.map(s => (
                <button
                  key={s}
                  onClick={() => handleSend(s)}
                  className="rounded-lg border border-white/5 bg-white/[0.02] px-4 py-2.5 text-left text-xs text-gray-400 transition-all hover:border-amber-500/20 hover:bg-amber-500/5 hover:text-amber-300"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {messages.map((msg, i) => (
              <div
                key={i}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-gradient-to-r from-cyan-500/20 to-blue-500/20 text-white ring-1 ring-cyan-500/20'
                      : msg.isError
                        ? 'border border-red-500/20 bg-red-500/10 text-red-300'
                        : 'border border-white/10 bg-white/5 text-gray-200'
                  }`}
                >
                  <div className="whitespace-pre-wrap">{msg.text}</div>
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
                  <Loader2 size={14} className="animate-spin text-amber-400" />
                  <span className="text-sm text-gray-400">{t.plan.brainstorming}</span>
                </div>
              </div>
            )}
            {hasError && !loading && (
              <div className="flex justify-start">
                <button
                  onClick={handleRetry}
                  className="flex items-center gap-2 rounded-2xl border border-amber-500/20 bg-amber-500/10 px-4 py-3 text-sm text-amber-400 transition-all hover:bg-amber-500/20"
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
      <div className="border-t border-white/5 p-4">
        <div className="flex items-center gap-2">
          <input
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleSend()}
            placeholder={isGame ? t.plan.describeGameIdea : t.plan.describeAppIdea}
            disabled={loading}
            className="flex-1 rounded-xl border border-white/10 bg-[#111118] px-4 py-3 text-sm text-white placeholder-gray-600 outline-none transition-colors focus:border-amber-500/40"
          />
          <button
            onClick={() => handleSend()}
            disabled={loading || !input.trim()}
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white transition-all hover:scale-105 disabled:opacity-40 disabled:hover:scale-100"
          >
            <Send size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
