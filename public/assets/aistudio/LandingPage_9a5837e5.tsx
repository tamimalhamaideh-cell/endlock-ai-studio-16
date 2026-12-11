import { useState } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageContext';

interface LandingPageProps {
  onBuild: (prompt: string) => void;
}

export function LandingPage({ onBuild }: LandingPageProps) {
  const [prompt, setPrompt] = useState('');
  const { t } = useLanguage();

  return (
    <div className="relative flex h-screen w-screen flex-col items-center justify-center overflow-hidden bg-[#F8FAFC] text-slate-900">
      {/* Soft colorful background orbs */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-40 -top-40 h-[500px] w-[500px] rounded-full bg-indigo-300/30 blur-[120px]" />
        <div className="absolute -bottom-40 -right-40 h-[500px] w-[500px] rounded-full bg-violet-300/25 blur-[120px]" />
        <div className="absolute left-1/2 top-1/3 h-[300px] w-[400px] -translate-x-1/2 rounded-full bg-cyan-200/30 blur-[100px]" />
      </div>

      {/* Grid overlay */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage: `linear-gradient(#E2E8F0 1px, transparent 1px), linear-gradient(90deg, #E2E8F0 1px, transparent 1px)`,
          backgroundSize: '60px 60px',
          maskImage: 'radial-gradient(ellipse at center, black 30%, transparent 75%)',
          WebkitMaskImage: 'radial-gradient(ellipse at center, black 30%, transparent 75%)',
        }}
      />

      {/* Content */}
      <div className="relative z-10 flex w-full max-w-xl flex-col items-center px-6">
        {/* Logo */}
        <div className="mb-8 flex items-center gap-3 animate-[fadeInDown_0.6s_ease-out]">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 shadow-lg shadow-indigo-500/30">
            <Sparkles size={24} className="text-white" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Endlock <span className="bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent">AI</span></h1>
        </div>

        {/* Headline */}
        <h2 className="mb-2 text-center text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl animate-[fadeInUp_0.7s_ease-out]">
          {t.landing.headlinePre}
          <br />
          <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-cyan-500 bg-clip-text text-transparent">
            {t.landing.headlineHighlight}
          </span>
        </h2>
        <p className="mb-8 text-center text-sm text-slate-500 animate-[fadeInUp_0.8s_ease-out]">
          {t.landing.subheading}
        </p>

        {/* Clean prompt box */}
        <div className="w-full animate-[fadeInUp_0.9s_ease-out]">
          <div className="rounded-2xl bg-gradient-to-r from-indigo-500 via-violet-500 to-cyan-400 p-[2px] shadow-xl shadow-indigo-500/10">
            <textarea
              value={prompt}
              onChange={e => setPrompt(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && prompt.trim()) { e.preventDefault(); onBuild(prompt.trim()); } }}
              rows={4}
              autoFocus
              placeholder={t.sidebar.promptPlaceholderGame}
              className="w-full resize-none rounded-[calc(1rem-2px)] border-0 bg-white px-4 py-4 text-sm text-slate-900 placeholder-slate-400 focus:outline-none"
            />
          </div>
          <button
            onClick={() => prompt.trim() && onBuild(prompt.trim())}
            disabled={!prompt.trim()}
            className="group mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-4 text-sm font-semibold text-white shadow-lg shadow-indigo-500/30 transition-all hover:scale-[1.02] hover:shadow-xl hover:shadow-indigo-500/40 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100 disabled:shadow-none"
          >
            {t.landing.buildGame}
            <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
          </button>
          <p className="mt-4 text-center text-xs text-slate-400">
            Free with your own Groq API key — playable games in seconds
          </p>
        </div>
      </div>
    </div>
  );
}
