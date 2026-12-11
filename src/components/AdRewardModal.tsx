import { useEffect, useRef, useState } from 'react';
import { Clock, KeyRound, Play, Sparkles, X, Zap } from 'lucide-react';
import {
  REWARDED_AD_CREDITS,
  addBuildCredits,
  formatCredits,
} from '@/utils/buildCredits';
import { useLanguage } from '@/i18n/LanguageContext';

interface AdRewardModalProps {
  open: boolean;
  currentCredits: number;
  requiredCost?: number | null;
  rateLimitReached?: boolean;
  onClose: () => void;
  onOpenApiKeys?: () => void;
  onRewardGranted?: (added: number, nextBalance: number) => void;
  hasPendingBuild?: boolean;
}

const REWARD_COUNTDOWN_SECONDS = 15;

export function AdRewardModal({
  open,
  currentCredits,
  requiredCost,
  rateLimitReached = false,
  onClose,
  onOpenApiKeys,
  onRewardGranted,
  hasPendingBuild = false,
}: AdRewardModalProps) {
  const { t } = useLanguage();
  const [countdown, setCountdown] = useState<number | null>(null);
  const [hasLiveAdSense, setHasLiveAdSense] = useState(false);
  const adSlotRef = useRef<HTMLDivElement>(null);
  const onRewardGrantedRef = useRef(onRewardGranted);
  const onCloseRef = useRef(onClose);
  onRewardGrantedRef.current = onRewardGranted;
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) {
      setCountdown(null);
      setHasLiveAdSense(false);
      return;
    }
    setCountdown(null);
    const slotEl = adSlotRef.current;
    const liveUnit = Boolean(
      slotEl &&
        (slotEl.querySelector('ins.adsbygoogle[data-ad-status="filled"], iframe') ||
          slotEl.children.length > 0)
    );
    setHasLiveAdSense(liveUnit);
  }, [open]);

  useEffect(() => {
    if (!open || countdown === null) return;
    if (countdown <= 0) {
      const nextBalance = addBuildCredits(REWARDED_AD_CREDITS);
      setCountdown(null);
      onRewardGrantedRef.current?.(REWARDED_AD_CREDITS, nextBalance);
      onCloseRef.current();
      return;
    }
    const timer = window.setTimeout(() => {
      setCountdown(prev => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [open, countdown]);

  if (!open) return null;

  const rewardStr = formatCredits(REWARDED_AD_CREDITS);
  const isWatching = countdown !== null && countdown > 0;
  const elapsedSeconds =
    countdown !== null ? Math.max(0, REWARD_COUNTDOWN_SECONDS - countdown) : 0;
  const progressPct = Math.min(
    100,
    Math.round((elapsedSeconds / REWARD_COUNTDOWN_SECONDS) * 100)
  );
  const shortfall =
    typeof requiredCost === 'number' && requiredCost > currentCredits
      ? Math.max(0, requiredCost - currentCredits)
      : null;
  const showOutOfTokensNotice = Boolean(
    rateLimitReached || currentCredits <= 0 || shortfall !== null
  );

  const handleStartReward = () => {
    if (isWatching) return;
    setCountdown(REWARD_COUNTDOWN_SECONDS);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="endlock-reward-modal-title"
    >
      <div className="relative w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-2xl shadow-indigo-500/15 sm:p-7">
        <button
          type="button"
          onClick={onClose}
          disabled={isWatching}
          aria-label="Close"
          className="absolute end-4 top-4 rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
        >
          <X size={18} />
        </button>

        {/* Header */}
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 via-violet-600 to-cyan-500 shadow-md shadow-indigo-500/20">
            <Zap size={20} className="text-white" fill="currentColor" />
          </div>
          <div>
            <h2 id="endlock-reward-modal-title" className="text-base font-bold text-slate-900">
              {rateLimitReached
                ? t.credits.dailyTokensFinishedTitle
                : t.credits.getMoreTitle.replace('{amount}', rewardStr)}
            </h2>
            <p className="text-xs text-slate-500">
              {t.credits.balanceLabel}{' '}
              <span className="font-bold tabular-nums text-indigo-700">
                {formatCredits(currentCredits)} {t.credits.buildsUnit}
              </span>
              {shortfall !== null && (
                <span>
                  {' '}
                  • {t.credits.needsPrefix} {formatCredits(requiredCost ?? 0)} {t.credits.needsSuffix}
                </span>
              )}
            </p>
          </div>
        </div>

        {/* Out-of-tokens / Rate-limit Friendly Notice + Direct Keys CTA */}
        {showOutOfTokensNotice && (
          <div className="mb-4 rounded-xl border border-amber-200/90 bg-gradient-to-br from-amber-50/90 to-indigo-50/70 p-3.5">
            <p className="text-xs font-bold text-slate-900">
              {t.credits.dailyTokensFinishedTitle}
            </p>
            <p className="mt-1 text-[11.5px] leading-relaxed text-slate-600">
              {t.credits.dailyTokensFinishedBody}
            </p>
            {onOpenApiKeys && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenApiKeys();
                }}
                disabled={isWatching}
                className="mt-2.5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm shadow-indigo-500/20 transition-all hover:brightness-110 disabled:opacity-50"
              >
                <KeyRound size={14} />
                <span>{t.credits.openKeysBtn}</span>
              </button>
            )}
          </div>
        )}

        {/* Modular Google Ads Rewarded Placeholder Slot (empty container — plug ad unit here later) */}
        <div className="mb-4 rounded-xl border border-dashed border-sky-200 bg-sky-50/50 p-3">
          <div
            ref={adSlotRef}
            id="endlock-rewarded-ad-slot"
            className="min-h-[12px] w-full empty:hidden"
          >
            {/* PLUG GOOGLE ADS REWARDED UNIT HERE LATER */}
          </div>

          {!hasLiveAdSense && (
            <div className="rounded-lg border border-indigo-100/90 bg-gradient-to-br from-white via-sky-50/60 to-indigo-50/70 p-3.5 text-center shadow-2xs">
              <div className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-500/20">
                <Sparkles size={16} />
              </div>
              <p className="text-xs font-bold text-slate-800">
                {isWatching
                  ? t.credits.sponsorWaitPrefix.replace('{seconds}', String(countdown ?? 0))
                  : t.credits.getMoreTitle.replace('{amount}', rewardStr)}
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                {isWatching
                  ? hasPendingBuild
                    ? t.credits.continueBuilding
                    : t.credits.rewardReadyNote
                  : t.credits.rewardPreNote.replace('{amount}', rewardStr)}
              </p>

              {isWatching && (
                <div className="mt-3">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-indigo-600 via-violet-600 to-emerald-500 transition-all duration-700 ease-linear"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[10.5px] font-semibold tabular-nums text-indigo-700">
                    <span>{progressPct}%</span>
                    <span>{countdown}s</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {hasLiveAdSense && (
            <p className="mt-2 text-center text-[11px] font-medium text-slate-500">
              {isWatching
                ? t.credits.sponsorWaitPrefix.replace('{seconds}', String(countdown ?? 0))
                : t.credits.rewardPreNote.replace('{amount}', rewardStr)}
            </p>
          )}
        </div>

        {/* Action Button */}
        <button
          type="button"
          onClick={handleStartReward}
          disabled={isWatching}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 px-5 py-3 text-xs font-semibold text-white shadow-md shadow-indigo-500/25 transition-all hover:brightness-110 disabled:cursor-wait disabled:opacity-85"
        >
          {isWatching ? (
            <>
              <Clock size={14} className="animate-pulse" />
              <span className="tabular-nums">
                {t.credits.claimingPrefix
                  .replace('{amount}', rewardStr)
                  .replace('{seconds}', String(countdown ?? 0))}
              </span>
            </>
          ) : (
            <>
              <Play size={14} className="fill-current" />
              <span>{t.credits.watchAdBtn.replace('{amount}', rewardStr)}</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}

const BANNER_REFRESH_INTERVAL_MS = 15 * 60 * 1000;

interface BannerAdSlotProps {
  className?: string;
}

export function BannerAdSlot({ className = '' }: BannerAdSlotProps) {
  const { t } = useLanguage();
  const [dismissed, setDismissed] = useState(false);
  const [refreshCycle, setRefreshCycle] = useState(0);

  useEffect(() => {
    if (dismissed) return;
    const timer = window.setInterval(() => {
      setRefreshCycle(c => c + 1);
    }, BANNER_REFRESH_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [dismissed]);

  if (dismissed) return null;

  return (
    <div
      className={`flex shrink-0 items-center justify-between gap-3 border-t border-[#E2E8F0] bg-white/90 px-4 py-1.5 backdrop-blur-sm ${className}`}
    >
      <span className="hidden text-[10px] font-semibold uppercase tracking-wider text-slate-400 sm:inline">
        {t.credits.sponsored}
      </span>

      <div
        id="endlock-banner-ad-slot"
        data-refresh-cycle={refreshCycle}
        className="min-h-[28px] flex-1 rounded-lg border border-dashed border-slate-200/90 bg-slate-50/70"
      >
        {/* PLUG GOOGLE ADS BANNER UNIT HERE LATER */}
      </div>

      <button
        type="button"
        onClick={() => setDismissed(true)}
        title={t.credits.hideBanner}
        aria-label={t.credits.hideBanner}
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
      >
        <X size={13} />
      </button>
    </div>
  );
}
