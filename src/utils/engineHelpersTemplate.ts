export const ENGINE_HELPERS_SOURCE = `import React, { useEffect, useState } from 'react';

export type SFXType = 'shoot' | 'explosion' | 'powerup' | 'jump' | 'win';

let sharedAudioCtx: AudioContext | null = null;
let audioUnlockWired = false;
let audioMuted = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  return sharedAudioCtx;
}

export function unlockAudio(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  const win = typeof window !== 'undefined' ? (window as unknown as { Howler?: { ctx?: AudioContext } }) : undefined;
  if (win?.Howler?.ctx && win.Howler.ctx.state === 'suspended') {
    win.Howler.ctx.resume().catch(() => {});
  }
}

if (typeof window !== 'undefined' && !audioUnlockWired) {
  audioUnlockWired = true;
  const handleUnlock = () => {
    unlockAudio();
  };
  window.addEventListener('pointerdown', handleUnlock, { passive: true });
  window.addEventListener('touchstart', handleUnlock, { passive: true });
  window.addEventListener('keydown', handleUnlock, { passive: true });
}

export function setMuted(muted: boolean): void {
  audioMuted = muted;
}

export function isMuted(): boolean {
  return audioMuted;
}

export function playSFX(type: SFXType, volume = 0.28): void {
  if (audioMuted) return;
  unlockAudio();
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(Math.max(0.01, Math.min(1, volume)), now);
  master.connect(ctx.destination);

  if (type === 'shoot') {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.14);
    gain.gain.setValueAtTime(0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + 0.15);
    return;
  }

  if (type === 'jump') {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.16);
    gain.gain.setValueAtTime(0.5, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + 0.18);
    return;
  }

  if (type === 'explosion') {
    const duration = 0.34;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 1.5);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(950, now);
    filter.frequency.exponentialRampToValueAtTime(90, now + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.85, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    noise.start(now);
    noise.stop(now + duration);
    return;
  }

  if (type === 'powerup') {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.35, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t);
      osc.stop(t + 0.17);
    });
    return;
  }

  // 'win' triumphant chord arpeggio
  const fanfare = [523.25, 659.25, 783.99, 1046.5];
  fanfare.forEach((freq, idx) => {
    const t = now + idx * 0.08;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.4, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + 0.44);
  });
}

export interface TouchControlsProps {
  onDirection?: (dir: { x: number; y: number }) => void;
  onMove?: (dir: { x: number; y: number }) => void;
  onAction?: (action: 'primary' | 'secondary', active: boolean) => void;
  onShoot?: (active: boolean) => void;
  onJump?: (active: boolean) => void;
  primaryLabel?: string;
  secondaryLabel?: string;
  alwaysShow?: boolean;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  onDirection,
  onMove,
  onAction,
  onShoot,
  onJump,
  primaryLabel = 'FIRE',
  secondaryLabel = 'JUMP',
  alwaysShow = false,
}) => {
  const [isTouch, setIsTouch] = useState(alwaysShow);

  useEffect(() => {
    if (alwaysShow) {
      setIsTouch(true);
      return;
    }
    const detected =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || (navigator && navigator.maxTouchPoints > 0));
    setIsTouch(Boolean(detected));
  }, [alwaysShow]);

  if (!isTouch) return null;

  const emitDir = (x: number, y: number) => {
    onDirection?.({ x, y });
    onMove?.({ x, y });
  };

  const makeDirBtn = (label: string, x: number, y: number, col: number, row: number) =>
    React.createElement(
      'button',
      {
        key: label,
        type: 'button',
        onPointerDown: (e: React.PointerEvent) => {
          e.preventDefault();
          unlockAudio();
          emitDir(x, y);
        },
        onPointerUp: (e: React.PointerEvent) => {
          e.preventDefault();
          emitDir(0, 0);
        },
        onPointerLeave: () => emitDir(0, 0),
        onPointerCancel: () => emitDir(0, 0),
        style: {
          gridColumn: col,
          gridRow: row,
          width: 46,
          height: 46,
          borderRadius: 12,
          border: '1px solid rgba(255,255,255,0.28)',
          background: 'rgba(15,23,42,0.58)',
          color: '#f8fafc',
          fontWeight: 700,
          fontSize: 16,
          backdropFilter: 'blur(8px)',
          touchAction: 'none',
          userSelect: 'none',
        },
      },
      label
    );

  const makeActionBtn = (
    label: string,
    kind: 'primary' | 'secondary',
    bg: string
  ) =>
    React.createElement(
      'button',
      {
        key: kind,
        type: 'button',
        onPointerDown: (e: React.PointerEvent) => {
          e.preventDefault();
          unlockAudio();
          onAction?.(kind, true);
          if (kind === 'primary') onShoot?.(true);
          else onJump?.(true);
        },
        onPointerUp: (e: React.PointerEvent) => {
          e.preventDefault();
          onAction?.(kind, false);
          if (kind === 'primary') onShoot?.(false);
          else onJump?.(false);
        },
        onPointerLeave: () => {
          onAction?.(kind, false);
          if (kind === 'primary') onShoot?.(false);
          else onJump?.(false);
        },
        onPointerCancel: () => {
          onAction?.(kind, false);
          if (kind === 'primary') onShoot?.(false);
          else onJump?.(false);
        },
        style: {
          width: 64,
          height: 64,
          borderRadius: 9999,
          border: '1px solid rgba(255,255,255,0.35)',
          background: bg,
          color: '#ffffff',
          fontWeight: 800,
          fontSize: 12,
          letterSpacing: '0.04em',
          backdropFilter: 'blur(8px)',
          boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
          touchAction: 'none',
          userSelect: 'none',
        },
      },
      label
    );

  return React.createElement(
    'div',
    {
      style: {
        position: 'fixed',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 40,
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        padding: '20px',
      },
    },
    React.createElement(
      'div',
      {
        style: {
          pointerEvents: 'auto',
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 46px)',
          gridTemplateRows: 'repeat(3, 46px)',
          gap: 6,
          touchAction: 'none',
          userSelect: 'none',
        },
      },
      makeDirBtn('▲', 0, -1, 2, 1),
      makeDirBtn('◀', -1, 0, 1, 2),
      makeDirBtn('▶', 1, 0, 3, 2),
      makeDirBtn('▼', 0, 1, 2, 3)
    ),
    React.createElement(
      'div',
      {
        style: {
          pointerEvents: 'auto',
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          touchAction: 'none',
          userSelect: 'none',
        },
      },
      makeActionBtn(secondaryLabel, 'secondary', 'rgba(14,165,233,0.72)'),
      makeActionBtn(primaryLabel, 'primary', 'rgba(99,102,241,0.78)')
    )
  );
};
`;
