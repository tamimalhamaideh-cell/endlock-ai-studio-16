import { useState, useEffect, useRef } from 'react';
import { X, Play, Zap, Coins, Check } from 'lucide-react';

interface OutOfCreditsModalProps {
  open: boolean;
  onClose: () => void;
  onWatchAd: () => void;
  refillAmount: number;
}

export function OutOfCreditsModal({ open, onClose, onWatchAd, refillAmount }: OutOfCreditsModalProps) {
  const [adPlaying, setAdPlaying] = useState(false);
  const [countdown, setCountdown] = useState(5);
  const [rewarded, setRewarded] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!open) {
      setAdPlaying(false);
      setCountdown(5);
      setRewarded(false);
      if (intervalRef.current) clearInterval(intervalRef.current);
    }
  }, [open]);

  const handleWatchAd = () => {
    setAdPlaying(true);
    setCountdown(5);
    intervalRef.current = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) {
          if (intervalRef.current) clearInterval(intervalRef.current);
          setAdPlaying(false);
          setRewarded(true);
          onWatchAd();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md">
      {/* Animated background glow */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute left-1/2 top-1/2 h-[400px] w-[400px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-500/10 blur-[100px]" />
      </div>

      <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-amber-500/20 bg-gradient-to-br from-[#0d0d16] to-[#12101a] p-8 shadow-2xl shadow-amber-500/10">
        {/* Top gradient bar */}
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-500" />

        <button
          onClick={onClose}
          className="absolute right-4 top-4 text-gray-500 transition-colors hover:text-white"
          aria-label="Close"
        >
          <X size={20} />
        </button>

        {rewarded ? (
          <div className="flex flex-col items-center py-8">
            <div className="relative mb-4">
              <div className="absolute inset-0 animate-ping rounded-full bg-emerald-500/20" />
              <div className="relative flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500/20 to-teal-500/20 ring-1 ring-emerald-500/40">
                <Check size={28} className="text-emerald-400" />
              </div>
            </div>
            <h2 className="mb-2 text-center text-xl font-bold text-white">
              +{refillAmount} Credits Added!
            </h2>
            <p className="mb-6 text-center text-sm text-gray-400">
              You're all set. Go create something amazing.
            </p>
            <button
              onClick={onClose}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-6 py-3.5 font-semibold text-white transition-all hover:scale-[1.02]"
            >
              Continue Creating
            </button>
          </div>
        ) : (
          <>
            <div className="mb-6 flex justify-center">
              <div className="relative">
                <div className="absolute inset-0 animate-ping rounded-full bg-amber-500/20" />
                <div className="relative flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-amber-500/20 to-orange-500/20 ring-1 ring-amber-500/40">
                  <Zap size={28} className="text-amber-400" fill="currentColor" />
                </div>
              </div>
            </div>

            <h2 className="mb-2 text-center text-xl font-bold text-white">
              Out of Credits
            </h2>
            <p className="mb-6 text-center text-sm leading-relaxed text-gray-400">
              Watch a short ad to unlock{' '}
              <span className="font-semibold text-amber-400">+{refillAmount} credits</span>.
            </p>

            {!adPlaying ? (
              <button
                onClick={handleWatchAd}
                className="group flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-6 py-3.5 font-semibold text-white transition-all hover:scale-[1.02] hover:shadow-lg hover:shadow-amber-500/30"
              >
                <Play size={18} fill="white" />
                Watch Short Ad (+{refillAmount} Credits)
              </button>
            ) : (
              <div className="flex flex-col items-center gap-4">
                {/* Simulated ad video area */}
                <div className="relative flex h-32 w-full items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-amber-500/10 via-orange-500/10 to-red-500/10">
                  <div className="absolute inset-0 opacity-10" style={{ backgroundImage: `linear-gradient(rgba(255,255,255,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.5) 1px, transparent 1px)`, backgroundSize: '20px 20px' }} />
                  <div className="animate-pulse text-center">
                    <Coins size={36} className="mx-auto text-amber-400/60" />
                    <p className="mt-2 text-xs text-gray-500">Your ad is playing...</p>
                  </div>
                </div>

                {/* Countdown ring */}
                <div className="relative flex h-16 w-16 items-center justify-center">
                  <svg className="absolute inset-0 -rotate-90" viewBox="0 0 80 80">
                    <circle cx="40" cy="40" r="36" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="4" />
                    <circle
                      cx="40"
                      cy="40"
                      r="36"
                      fill="none"
                      stroke="url(#adGrad)"
                      strokeWidth="4"
                      strokeLinecap="round"
                      strokeDasharray={`${2 * Math.PI * 36}`}
                      strokeDashoffset={`${2 * Math.PI * 36 * (1 - countdown / 5)}`}
                      className="transition-all duration-1000 ease-linear"
                    />
                    <defs>
                      <linearGradient id="adGrad" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#f59e0b" />
                        <stop offset="100%" stopColor="#f97316" />
                      </linearGradient>
                    </defs>
                  </svg>
                  <span className="text-2xl font-bold text-white">{countdown}</span>
                </div>

                <p className="text-[11px] text-gray-500">
                  Reward unlocks in {countdown} second{countdown !== 1 ? 's' : ''}
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
