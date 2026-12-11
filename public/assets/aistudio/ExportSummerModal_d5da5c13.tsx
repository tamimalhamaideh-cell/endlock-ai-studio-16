import { useState } from 'react';
import {
  X, MonitorDown, Loader2, Check, Copy, Laptop, Wifi, Wind, Download,
  Server, Plug, Wand2, Image as ImageIcon, Music, Boxes,
} from 'lucide-react';
import type { CreationType } from '@/types';
import { generateSummerPrompt } from '@/services/aiService';

interface ExportSummerModalProps {
  open: boolean;
  onClose: () => void;
  creationType: CreationType;
  prompt?: string;
  code?: string;
}

const ASSET_LINKS = [
  { name: 'Kenney', url: 'https://kenney.nl', desc: 'Free 2D/3D game asset packs', icon: Boxes },
  { name: 'Poly Pizza', url: 'https://poly.pizza', desc: 'Free low-poly 3D models', icon: ImageIcon },
  { name: 'Piskel', url: 'https://piskelapp.com', desc: 'Free browser sprite editor', icon: Wand2 },
  { name: 'sfxr', url: 'https://sfxr.me', desc: 'Free retro sound effect generator', icon: Music },
];

export function ExportSummerModal({ open, onClose, creationType, prompt, code }: ExportSummerModalProps) {
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [genError, setGenError] = useState('');

  if (!open) return null;

  const handleGeneratePrompt = async () => {
    setGenerating(true);
    setGenError('');
    const result = await generateSummerPrompt(prompt || '', creationType, code || undefined);
    if (result.error || !result.text) {
      setGenError(result.error || 'The AI did not return a prompt. Try again.');
    } else {
      try {
        await navigator.clipboard.writeText(result.text);
        setCopied(true);
        setTimeout(() => setCopied(false), 4000);
      } catch {
        setGenError('Could not reach the clipboard. Copy the prompt manually.');
      }
    }
    setGenerating(false);
  };

  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/10 bg-gradient-to-br from-[#0d0d18] to-[#101020] shadow-2xl animate-[fadeInUp_0.3s_ease-out]">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 z-10 rounded-lg p-1.5 text-gray-500 transition-colors hover:bg-white/5 hover:text-gray-300"
          aria-label="Close"
        >
          <X size={16} />
        </button>

        <div className="p-7">
          {/* Header */}
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 shadow-lg shadow-cyan-500/30">
              <MonitorDown size={20} className="text-white" />
            </div>
            <div>
              <h2 className="text-lg font-bold tracking-tight text-white">Export to Summer Engine</h2>
              <p className="text-xs text-gray-500">PC/Mac — Godot 4 desktop editing for your {creationType === 'game' ? 'game' : 'app'}</p>
            </div>
          </div>

          {/* Step 1: AI prompt */}
          <div className="mb-4 rounded-xl border border-white/10 bg-white/[0.02] p-4">
            <p className="mb-1.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-300">
              <Laptop size={13} />
              Step 1 — Your zero-key build prompt
            </p>
            <p className="mb-3 text-[11px] leading-relaxed text-gray-400">
              Uses the free built-in AI to write a complete Summer Engine / Godot 4 build prompt for your current creation and copies it to your clipboard — paste it straight into Summer Engine. No keys or sign-ups needed.
            </p>
            <button
              onClick={handleGeneratePrompt}
              disabled={generating}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 px-4 py-2.5 text-sm font-semibold text-white transition-all hover:scale-[1.02] hover:shadow-lg hover:shadow-cyan-500/30 disabled:opacity-50 disabled:hover:scale-100"
            >
              {generating ? (
                <><Loader2 size={15} className="animate-spin" /> Writing your Godot 4 prompt...</>
              ) : copied ? (
                <><Check size={15} className="text-emerald-300" /> Godot 4 prompt copied to clipboard</>
              ) : (
                <><Copy size={15} /> Generate & copy Godot 4 build prompt</>
              )}
            </button>
            {genError && <p className="mt-2 text-[11px] text-red-400">{genError}</p>}
          </div>

          {/* Step 2: LM Studio + Cline */}
          <div className="mb-4 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] p-4">
            <p className="mb-1.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
              <Wifi size={13} />
              Best Free &amp; Unlimited Laptop AI (Zero Keys)
            </p>
            <p className="text-[11px] leading-relaxed text-gray-300">
              Download <a href="https://lmstudio.ai" target="_blank" rel="noopener noreferrer" className="font-semibold text-emerald-300 underline underline-offset-2 hover:text-emerald-200">LM Studio</a>, pick <span className="font-semibold text-white">Qwen3-Coder-30B-A3B</span> (no account or API key needed), turn on <span className="inline-flex items-center gap-1 font-semibold text-white"><Server size={11} /> Local Server</span>, and connect it to <a href="https://cline.bot" target="_blank" rel="noopener noreferrer" className="font-semibold text-emerald-300 underline underline-offset-2 hover:text-emerald-200">Cline</a> using Summer Engine&apos;s MCP setup prompt for infinite offline game edits.
            </p>
          </div>

          {/* Lighter laptop note */}
          <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-500/20 bg-amber-500/[0.05] p-3.5">
            <Wind size={14} className="mt-0.5 shrink-0 text-amber-400" />
            <p className="text-[11px] leading-relaxed text-amber-200/90">
              <span className="font-semibold">Lighter Laptop Option (Zero Download):</span> Use{' '}
              <a href="https://deepseek.com" target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2 hover:text-amber-100">DeepSeek</a>{' '}
              with DeepThink enabled for free game logic &amp; scripts
            </p>
          </div>

          {/* Launch button */}
          <a
            href="https://summerengine.com"
            target="_blank"
            rel="noopener noreferrer"
            className="group mb-5 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-red-500 px-5 py-3 text-sm font-semibold text-white transition-all hover:scale-[1.02] hover:shadow-lg hover:shadow-orange-500/30"
          >
            <Download size={15} className="transition-transform group-hover:translate-y-0.5" />
            Launch Summer Engine
          </a>

          {/* Asset links */}
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-gray-500">Free zero-key asset tools</p>
            <div className="grid grid-cols-2 gap-2">
              {ASSET_LINKS.map(({ name, url, desc, icon: Icon }) => (
                <a
                  key={name}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5 transition-all hover:border-white/25 hover:bg-white/5"
                >
                  <Icon size={14} className="mt-0.5 shrink-0 text-gray-400" />
                  <span className="min-w-0">
                    <span className="block text-xs font-medium text-white">{name}</span>
                    <span className="block truncate text-[10px] text-gray-500">{desc}</span>
                  </span>
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
