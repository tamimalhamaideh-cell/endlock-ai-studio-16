import type { CreationType } from '@/types';

const COVER_WIDTH = 640;
const COVER_HEIGHT = 360;
const MAX_COVER_DATA_URL_BYTES = 150 * 1024;

function encodeCanvasUnderLimit(
  sourceCanvas: HTMLCanvasElement,
  initialQuality = 0.82,
  maxBytes = MAX_COVER_DATA_URL_BYTES
): string {
  const tryEncode = (canvas: HTMLCanvasElement, q: number): string => {
    const webp = canvas.toDataURL('image/webp', q);
    if (webp.startsWith('data:image/webp')) return webp;
    return canvas.toDataURL('image/jpeg', q);
  };

  const qualities = [initialQuality, 0.72, 0.6, 0.48, 0.36];
  for (const q of qualities) {
    const encoded = tryEncode(sourceCanvas, q);
    if (encoded.length <= maxBytes) return encoded;
  }

  // Downscale gently if still over ~150 KB
  const scales = [0.75, 0.56];
  for (const scale of scales) {
    const scaled = document.createElement('canvas');
    scaled.width = Math.max(160, Math.round(sourceCanvas.width * scale));
    scaled.height = Math.max(90, Math.round(sourceCanvas.height * scale));
    const sCtx = scaled.getContext('2d');
    if (!sCtx) continue;
    sCtx.drawImage(sourceCanvas, 0, 0, scaled.width, scaled.height);
    for (const q of [0.68, 0.5, 0.36]) {
      const encoded = tryEncode(scaled, q);
      if (encoded.length <= maxBytes) return encoded;
    }
  }

  return tryEncode(sourceCanvas, 0.36);
}

/**
 * Resize and compress a user-selected image file into a 16:9 cover data URL
 * strictly under ~150 KB for fast localStorage persistence.
 */
export async function resizeCoverImage(file: File): Promise<string> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read image file'));
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Unsupported image format'));
    image.src = rawUrl;
  });

  const canvas = document.createElement('canvas');
  canvas.width = COVER_WIDTH;
  canvas.height = COVER_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return rawUrl;

  // Center-crop to 16:9
  const targetRatio = COVER_WIDTH / COVER_HEIGHT;
  const srcRatio = img.width / Math.max(1, img.height);
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;

  if (srcRatio > targetRatio) {
    sw = img.height * targetRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / targetRatio;
    sy = (img.height - sh) / 2;
  }

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, COVER_WIDTH, COVER_HEIGHT);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, COVER_WIDTH, COVER_HEIGHT);

  return encodeCanvasUnderLimit(canvas, 0.82);
}

function extractThemeColors(code: string): [string, string, string] {
  const hexMatches = Array.from(
    new Set(code.match(/#[0-9a-fA-F]{6}\b/g) || [])
  ).filter(c => {
    const lower = c.toLowerCase();
    return lower !== '#ffffff' && lower !== '#000000' && lower !== '#f8fafc';
  });

  if (hexMatches.length >= 2) {
    return ['#0f172a', hexMatches[0], hexMatches[1]];
  }
  if (hexMatches.length === 1) {
    return ['#0f172a', hexMatches[0], '#6366f1'];
  }
  return ['#0f172a', '#4f46e5', '#06b6d4'];
}

function canvasLooksNonBlank(canvas: HTMLCanvasElement): boolean {
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    const w = Math.min(canvas.width, 64);
    const h = Math.min(canvas.height, 64);
    if (w <= 0 || h <= 0) return false;
    const data = ctx.getImageData(0, 0, w, h).data;
    let nonZero = 0;
    for (let i = 3; i < data.length; i += 16) {
      if (data[i] > 10 && (data[i - 3] > 8 || data[i - 2] > 8 || data[i - 1] > 8)) {
        nonZero++;
        if (nonZero >= 4) return true;
      }
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * Attempts to capture a live <canvas> screenshot from an active same-origin preview iframe,
 * and falls back to rendering a clean 16:9 graphic thumbnail from the project's title and palette.
 */
export function autoCapturePreviewCover(
  code: string,
  title: string,
  creationType: CreationType
): string {
  // 1) Try capturing an active live preview canvas if available
  try {
    const iframes = Array.from(document.querySelectorAll('iframe'));
    for (const iframe of iframes) {
      try {
        const doc = iframe.contentDocument;
        if (!doc) continue;
        const liveCanvas = doc.querySelector('canvas');
        if (liveCanvas && liveCanvas.width > 40 && liveCanvas.height > 40) {
          const out = document.createElement('canvas');
          out.width = COVER_WIDTH;
          out.height = COVER_HEIGHT;
          const ctx = out.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#090d1a';
            ctx.fillRect(0, 0, COVER_WIDTH, COVER_HEIGHT);
            const scale = Math.min(
              COVER_WIDTH / liveCanvas.width,
              COVER_HEIGHT / liveCanvas.height
            );
            const dw = liveCanvas.width * scale;
            const dh = liveCanvas.height * scale;
            ctx.drawImage(
              liveCanvas,
              (COVER_WIDTH - dw) / 2,
              (COVER_HEIGHT - dh) / 2,
              dw,
              dh
            );
            if (canvasLooksNonBlank(out)) {
              return encodeCanvasUnderLimit(out, 0.84);
            }
          }
        }
      } catch {
        // ignore cross-origin or detached iframe
      }
    }
  } catch {
    // ignore DOM query failures
  }

  // 2) Fallback: generate a bespoke 16:9 thumbnail artwork using project palette & title
  const canvas = document.createElement('canvas');
  canvas.width = COVER_WIDTH;
  canvas.height = COVER_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const [bg, accentA, accentB] = extractThemeColors(code);
  const grad = ctx.createLinearGradient(0, 0, COVER_WIDTH, COVER_HEIGHT);
  grad.addColorStop(0, bg);
  grad.addColorStop(0.55, accentA);
  grad.addColorStop(1, accentB);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, COVER_WIDTH, COVER_HEIGHT);

  // Darken slightly for crisp typography contrast
  ctx.fillStyle = 'rgba(15, 23, 42, 0.56)';
  ctx.fillRect(0, 0, COVER_WIDTH, COVER_HEIGHT);

  // Subtle geometric grid
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  for (let x = 0; x < COVER_WIDTH; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, COVER_HEIGHT);
    ctx.stroke();
  }
  for (let y = 0; y < COVER_HEIGHT; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(COVER_WIDTH, y);
    ctx.stroke();
  }

  // Decorative glow orbs
  const orb = ctx.createRadialGradient(
    COVER_WIDTH * 0.78,
    COVER_HEIGHT * 0.28,
    10,
    COVER_WIDTH * 0.78,
    COVER_HEIGHT * 0.28,
    190
  );
  orb.addColorStop(0, 'rgba(56, 189, 248, 0.35)');
  orb.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = orb;
  ctx.fillRect(0, 0, COVER_WIDTH, COVER_HEIGHT);

  // Badge label
  const tagText = creationType === 'game' ? 'PLAYABLE GAME' : 'INTERACTIVE APP';
  ctx.font = '700 13px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = 'rgba(224, 231, 255, 0.9)';
  ctx.fillText(tagText, 44, 148);

  // Title text (up to 2 wrapped lines)
  const cleanTitle = (title || 'Untitled Build').trim();
  ctx.font = '800 34px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#ffffff';
  const words = cleanTitle.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > COVER_WIDTH - 96 && current) {
      lines.push(current);
      current = word;
      if (lines.length === 1) break;
    } else {
      current = test;
    }
  }
  if (current && lines.length < 2) lines.push(current);

  lines.forEach((line, idx) => {
    ctx.fillText(line, 44, 198 + idx * 42);
  });

  // Footer strip
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.font = '600 14px system-ui, -apple-system, sans-serif';
  ctx.fillText('Auto-Captured Preview Thumbnail', 44, COVER_HEIGHT - 36);

  return encodeCanvasUnderLimit(canvas, 0.84);
}
