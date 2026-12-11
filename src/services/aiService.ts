import type {
  BuildActivityEntry,
  BuildStepId,
  CreationType,
  PromptAttachment,
  VirtualFiles,
} from '@/types';
import {
  bundleVirtualFiles,
  ensureDefaultExportInApp,
  ensureReactHookImports,
  parseAiVirtualOutput,
  repairTruncatedTsx,
  sanitizeHtmlPreview,
  sanitizeVirtualFiles,
} from '@/utils/virtualBundler';
import {
  DEFAULT_LANGUAGE,
  getLanguageOption,
  isSupportedLanguage,
  type LanguageCode,
} from '@/i18n/translations';

// ---------------------------------------------------------------------------
// Zero-Key Serverless /api/chat Kilo AI Gateway Client
// ---------------------------------------------------------------------------

export const USER_EMAIL_STORAGE_KEY = 'endlock_user_email';

export const BYOK_PROVIDER_STORAGE_KEY = 'endlock_byok_provider';
export const BYOK_KEY_STORAGE_KEY = 'endlock_byok_key';

export type ByokProvider = 'gemini' | 'groq' | 'openrouter';

export interface ByokConfig {
  provider: ByokProvider;
  apiKey: string;
}

const GEMINI_BYOK_MODELS = ['gemini-4-hydrogen', 'gemini-2.5-flash'] as const;
const GROQ_BYOK_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_BYOK_MODEL = 'llama-3.3-70b-versatile';
const OPENROUTER_BYOK_URL = 'https://openrouter.ai/api/v1/chat/completions';
const OPENROUTER_BYOK_MODEL = 'qwen/qwen3-coder:free';

const EMAIL_VALIDATION_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type ContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

type MessageContent = string | ContentPart[];

type ChatMsg = { role: 'system' | 'user' | 'assistant'; content: MessageContent };

type ChatPurpose = 'plan' | 'build' | 'edit' | 'heal' | 'brainstorm';

interface OpenAiPayloadChunk {
  text?: string;
  content?: string;
  response?: string;
  output?: string;
  choices?: Array<{
    text?: string;
    delta?: { content?: string; text?: string };
    message?: { content?: string };
  }>;
}

export type BuildActivityInput = Omit<BuildActivityEntry, 'id' | 'timestamp'>;

export interface AiRequestCallbacks {
  onStatus?: (message: string) => void;
  onStreamChunk?: (partialText: string) => void;
  onActivity?: (activity: BuildActivityInput) => void;
  onStepPhase?: (phase: BuildStepId, detail?: string) => void;
  signal?: AbortSignal;
}

export interface GenerateCodeResult {
  code: string;
  files?: VirtualFiles;
  reply: string;
  codeChanged?: boolean;
  cancelled?: boolean;
  error?: string;
}

class GenerationCancelledError extends Error {
  constructor() {
    super('Generation stopped.');
    this.name = 'GenerationCancelledError';
  }
}

class ChatApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ChatApiError';
    this.status = status;
  }
}

function isAbortError(err: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  if (err instanceof GenerationCancelledError) return true;
  if (err instanceof Error && err.name === 'AbortError') return true;
  return false;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new GenerationCancelledError();
  }
}

async function raceWithAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  throwIfAborted(signal);
  if (!signal) return promise;
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new GenerationCancelledError());
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      val => {
        signal.removeEventListener('abort', onAbort);
        resolve(val);
      },
      err => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      }
    );
  });
}

// ---------------------------------------------------------------------------
// Email Gate & Optional BYOK Persistence (endlock_user_email)
// ---------------------------------------------------------------------------

const quotaListeners = new Set<() => void>();

export function subscribeQuotaUpdates(listener: () => void): () => void {
  quotaListeners.add(listener);
  return () => {
    quotaListeners.delete(listener);
  };
}

function emitQuotaUpdate(): void {
  for (const listener of quotaListeners) {
    try {
      listener();
    } catch {
      // ignore listener errors
    }
  }
}

export function isValidUserEmail(raw: string): boolean {
  const normalized = raw.trim().toLowerCase();
  return Boolean(normalized && normalized.length <= 254 && EMAIL_VALIDATION_REGEX.test(normalized));
}

export function getStoredUserEmail(): string {
  if (typeof window === 'undefined') return '';
  try {
    const saved = (localStorage.getItem(USER_EMAIL_STORAGE_KEY) || '').trim().toLowerCase();
    return isValidUserEmail(saved) ? saved : '';
  } catch {
    return '';
  }
}

export function setStoredUserEmail(rawEmail: string): string {
  const normalized = rawEmail.trim().toLowerCase();
  if (!isValidUserEmail(normalized)) {
    throw new Error('Please enter a valid email address.');
  }
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(USER_EMAIL_STORAGE_KEY, normalized);
    } catch {
      // ignore storage errors
    }
  }
  emitQuotaUpdate();
  return normalized;
}

export function clearStoredUserEmail(): void {
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(USER_EMAIL_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }
  emitQuotaUpdate();
}

export function isValidByokProvider(raw: string): raw is ByokProvider {
  return raw === 'gemini' || raw === 'groq' || raw === 'openrouter';
}

export function getByokProviderLabel(provider: ByokProvider): string {
  if (provider === 'gemini') return 'Google Gemini';
  if (provider === 'groq') return 'Groq';
  return 'OpenRouter';
}

export function getStoredByokProvider(): ByokProvider {
  if (typeof window === 'undefined') return 'gemini';
  try {
    const raw = (localStorage.getItem(BYOK_PROVIDER_STORAGE_KEY) || '').trim().toLowerCase();
    return isValidByokProvider(raw) ? raw : 'gemini';
  } catch {
    return 'gemini';
  }
}

export function getStoredByokKey(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (localStorage.getItem(BYOK_KEY_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function getStoredByokConfig(): ByokConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const rawProvider = (localStorage.getItem(BYOK_PROVIDER_STORAGE_KEY) || '').trim().toLowerCase();
    const apiKey = (localStorage.getItem(BYOK_KEY_STORAGE_KEY) || '').trim();
    if (!isValidByokProvider(rawProvider) || !apiKey) return null;
    return { provider: rawProvider, apiKey };
  } catch {
    return null;
  }
}

export function setStoredByokConfig(provider: ByokProvider, rawKey: string): ByokConfig {
  const apiKey = rawKey.trim();
  if (!apiKey) {
    throw new Error('Please paste an API key before saving.');
  }
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(BYOK_PROVIDER_STORAGE_KEY, provider);
      localStorage.setItem(BYOK_KEY_STORAGE_KEY, apiKey);
    } catch {
      // ignore storage errors
    }
  }
  emitQuotaUpdate();
  return { provider, apiKey };
}

export function clearStoredByokConfig(): void {
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(BYOK_PROVIDER_STORAGE_KEY);
      localStorage.removeItem(BYOK_KEY_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }
  emitQuotaUpdate();
}

export function isCreditOrQuotaError(msg: string): boolean {
  return /insufficient|credit|balance|quota|fund|billing|payment|402|429|rate\s*limit|too\s*many\s*requests|exceeded|usage\s*limit|daily\s*limit|allowance/i.test(
    msg
  );
}

function getErrorMessage(err: unknown, fallback = 'Unknown error'): string {
  if (typeof err === 'string' && err.trim()) return err;
  if (err && typeof err === 'object' && 'message' in err) {
    const rawMsg = (err as { message?: unknown }).message;
    if (rawMsg !== undefined && rawMsg !== null && String(rawMsg).trim()) {
      return String(rawMsg);
    }
  }
  try {
    const str = String(err);
    return str && str !== '[object Object]' ? str : fallback;
  } catch {
    return fallback;
  }
}

function hasImageParts(messages: ChatMsg[]): boolean {
  return messages.some(
    m => Array.isArray(m.content) && m.content.some(part => part.type === 'image_url')
  );
}

function messageContentToText(content: MessageContent): string {
  if (typeof content === 'string') return content;
  return content
    .map(part => (part.type === 'text' ? part.text : '[Attached reference image]'))
    .join('\n');
}

function toPlainTextMessages(
  messages: ChatMsg[]
): Array<{ role: 'system' | 'user' | 'assistant'; content: string }> {
  return messages.map(m => ({
    role: m.role,
    content: messageContentToText(m.content),
  }));
}

function formatKiloModelName(model: string): string {
  if (model === 'kilo-auto/free') return 'Kilo Auto Free';
  if (model === 'qwen/qwen3-coder:free') return 'Qwen3 Coder Free';
  if (model === 'google/gemma-4-26b-a4b-it:free') return 'Gemma 4 26B Free';
  return model;
}

// ---------------------------------------------------------------------------
// Response Parsing, SSE Streaming & Mid-File Continuation Helpers
// ---------------------------------------------------------------------------

function extractOpenAiChunkText(part: OpenAiPayloadChunk | string | null | undefined): string {
  if (!part) return '';
  if (typeof part === 'string') return part;
  const firstChoice = part.choices?.[0];
  if (firstChoice) {
    const choiceText =
      firstChoice.delta?.content ||
      firstChoice.delta?.text ||
      firstChoice.message?.content ||
      firstChoice.text ||
      '';
    if (choiceText) return choiceText;
  }
  if (typeof part.content === 'string' && part.content) return part.content;
  if (typeof part.text === 'string' && part.text) return part.text;
  if (typeof part.response === 'string' && part.response) return part.response;
  if (typeof part.output === 'string' && part.output) return part.output;
  return '';
}

function unwrapOpenAiPayload(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  if (trimmed.startsWith('data:')) {
    let sseAccumulated = '';
    let parsedSseCount = 0;
    for (const line of trimmed.split('\n')) {
      const t = line.trim();
      if (!t.startsWith('data:')) continue;
      const payload = t.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        const json = JSON.parse(payload) as OpenAiPayloadChunk;
        const chunk = extractOpenAiChunkText(json);
        if (chunk) {
          sseAccumulated += chunk;
          parsedSseCount++;
        }
      } catch {
        // ignore partial/non-JSON SSE frames
      }
    }
    if (parsedSseCount > 0 && sseAccumulated.trim()) {
      return sseAccumulated;
    }
  }

  if (
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
  ) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (typeof parsed === 'string' && parsed.trim()) return parsed;
      if (parsed && typeof parsed === 'object') {
        const extracted = extractOpenAiChunkText(parsed as OpenAiPayloadChunk);
        if (extracted) return extracted;
      }
    } catch {
      // return raw if not JSON
    }
  }

  return raw;
}

function isGatewaySiteHtmlShell(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (!/^<!DOCTYPE\s+html/i.test(trimmed) && !/^<html/i.test(trimmed)) return false;
  if (/<<<FILE:|import\s+React|function\s+App\b|export\s+default|"App\.tsx"/i.test(trimmed)) {
    return false;
  }
  return (
    /<div\s+id=["'](?:root|__next|app)["']/i.test(trimmed) ||
    /<script[^>]+src=["']\/(?:assets|_next)\//i.test(trimmed)
  );
}

async function readSseStream(
  res: Response,
  onStreamChunk?: (partial: string) => void,
  signal?: AbortSignal,
  onRawPartial?: (accumulated: string) => void
): Promise<string> {
  throwIfAborted(signal);
  if (!res.body) {
    const raw = await raceWithAbort(res.text(), signal);
    const text = unwrapOpenAiPayload(raw);
    onRawPartial?.(text);
    onStreamChunk?.(text);
    return text;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let accumulated = '';

  try {
    while (true) {
      throwIfAborted(signal);
      const { done, value } = await raceWithAbort(reader.read(), signal);
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try {
          const json = JSON.parse(payload) as OpenAiPayloadChunk;
          const delta = extractOpenAiChunkText(json);
          if (delta) {
            accumulated += delta;
            onRawPartial?.(accumulated);
            onStreamChunk?.(accumulated);
          }
        } catch {
          // ignore partial JSON chunk
        }
      }
    }

    if (buffer.trim().startsWith('data:')) {
      const payload = buffer.trim().slice(5).trim();
      if (payload && payload !== '[DONE]') {
        try {
          const json = JSON.parse(payload) as OpenAiPayloadChunk;
          const delta = extractOpenAiChunkText(json);
          if (delta) {
            accumulated += delta;
            onRawPartial?.(accumulated);
            onStreamChunk?.(accumulated);
          }
        } catch {
          // ignore trailing partial frame
        }
      }
    }

    return accumulated;
  } catch (err) {
    if (accumulated.trim()) {
      onRawPartial?.(accumulated);
    }
    reader.cancel().catch(() => {});
    throw err;
  }
}

async function readResponseText(
  res: Response,
  onStreamChunk?: (partial: string) => void,
  signal?: AbortSignal,
  onRawPartial?: (accumulated: string) => void
): Promise<string> {
  throwIfAborted(signal);
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('text/event-stream')) {
    return readSseStream(res, onStreamChunk, signal, onRawPartial);
  }

  if (!res.body || contentType.includes('application/json')) {
    const raw = await raceWithAbort(res.text(), signal);
    const unwrapped = unwrapOpenAiPayload(raw);
    onRawPartial?.(unwrapped);
    onStreamChunk?.(unwrapped);
    return unwrapped;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let accumulated = '';
  try {
    while (true) {
      throwIfAborted(signal);
      const { done, value } = await raceWithAbort(reader.read(), signal);
      if (done) break;
      accumulated += decoder.decode(value, { stream: true });
      onRawPartial?.(accumulated);
      const trimmedAcc = accumulated.trimStart();
      if (!trimmedAcc.startsWith('{') && !trimmedAcc.startsWith('data:')) {
        onStreamChunk?.(accumulated);
      }
    }
    accumulated += decoder.decode();
    const unwrapped = unwrapOpenAiPayload(accumulated);
    onRawPartial?.(unwrapped);
    onStreamChunk?.(unwrapped);
    return unwrapped;
  } catch (err) {
    if (accumulated.trim()) {
      onRawPartial?.(unwrapOpenAiPayload(accumulated));
    }
    reader.cancel().catch(() => {});
    throw err;
  }
}

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fullMatch = trimmed.match(/^```(?:[a-zA-Z0-9_-]+)?\s*\n([\s\S]*?)```$/);
  if (fullMatch) return fullMatch[1].trim();
  const innerMatch = trimmed.match(/```(?:html|htm|tsx|jsx|ts|js|css)?\s*\n([\s\S]*?)```/i);
  if (innerMatch && innerMatch[1].trim()) return innerMatch[1].trim();
  return trimmed;
}

function extractHtmlDocumentFromProse(raw: string): { html: string; prose: string | null } | null {
  const docMatch = raw.match(/(<!DOCTYPE\s+html[\s\S]*|<html[\s\S]*)/i);
  if (!docMatch || docMatch.index === undefined) return null;
  const leading = raw.slice(0, docMatch.index).trim();
  let html = docMatch[1].trim();
  const endHtmlIdx = html.toLowerCase().lastIndexOf('</html>');
  let trailing = '';
  if (endHtmlIdx !== -1) {
    trailing = html.slice(endHtmlIdx + 7).trim();
    html = html.slice(0, endHtmlIdx + 7);
  }
  const prose = [leading, trailing].filter(Boolean).join('\n\n').trim() || null;
  return { html: sanitizeHtmlPreview(html), prose };
}

function hasRenderableJsxOutput(code: string): boolean {
  return /\breturn\s*\(?[\s\S]*<[A-Za-z]/.test(code) || /=>\s*\(?[\s\S]*<[A-Za-z]/.test(code);
}

function looksLikeReactOrTsCode(text: string): boolean {
  return (
    /\bimport\s+/.test(text) ||
    /\bfunction\s+App\b/.test(text) ||
    /\bexport\s+default\b/.test(text) ||
    /<div\b/i.test(text) ||
    /\b(?:export\s+)?(?:async\s+)?function\s+[A-Z][A-Za-z0-9_]*\s*\(/.test(text) ||
    /\bconst\s+[A-Z][A-Za-z0-9_]*\s*(?::[^=]+)?=\s*(?:\([^)]*\)|[A-Za-z_]\w*)\s*=>/.test(text)
  );
}

function extractPartialAppCodeForContinuation(raw: string): string {
  const unwrapped = unwrapOpenAiPayload(raw).trim();
  if (!unwrapped) return '';

  const appHeaderRegex =
    /(?:^|\n)[ \t]*<{2,}\s*(?:FILE:\s*)?(?:src\/)?(?:App|app|index|main)\.(?:tsx|jsx|ts|js)\s*>{2,}[ \t]*\r?\n/gi;
  let lastMatch: RegExpExecArray | null = null;
  let m: RegExpExecArray | null;
  while ((m = appHeaderRegex.exec(unwrapped)) !== null) {
    lastMatch = m;
  }
  if (lastMatch && lastMatch.index !== undefined) {
    let body = unwrapped.slice(lastMatch.index + lastMatch[0].length);
    const endIdx = body.search(/\r?\n[ \t]*<{2,}\s*(?:END_?FILE|END|\/FILE)\s*>{2,}/i);
    if (endIdx !== -1) {
      body = body.slice(0, endIdx);
    }
    return body
      .replace(/^```(?:[a-zA-Z0-9_-]+)?\s*\n?/i, '')
      .replace(/\n?```\s*$/i, '');
  }

  const fenceStart = unwrapped.match(/```(?:tsx|jsx|ts|js|typescript|javascript)?\s*\r?\n/i);
  if (fenceStart && fenceStart.index !== undefined) {
    let body = unwrapped.slice(fenceStart.index + fenceStart[0].length);
    const closeFenceIdx = body.search(/\r?\n```(?:\s|$)/);
    if (closeFenceIdx !== -1) {
      body = body.slice(0, closeFenceIdx);
    }
    if (looksLikeReactOrTsCode(body)) return body;
  }

  const codeStartMatch = unwrapped.match(
    /^[ \t]*(?:import\s+|export\s+default\b|function\s+App\b|const\s+App\b)/im
  );
  if (codeStartMatch && codeStartMatch.index !== undefined) {
    return unwrapped.slice(codeStartMatch.index);
  }

  return looksLikeReactOrTsCode(unwrapped) ? unwrapped : '';
}

function hasTsxBalanceCutoff(code: string): boolean {
  const src = code.trim();
  if (!src) return true;

  let braceDepth = 0;
  let parenDepth = 0;
  let bracketDepth = 0;
  let jsxTagDepth = 0;
  let inOpeningTag = false;
  let inLineComment = false;
  let inBlockComment = false;
  let quote: '"' | "'" | '`' | null = null;
  let templateExprDepth = 0;

  const VOID_TAGS =
    /^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/i;

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    const next = src[i + 1] || '';

    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i++;
      }
      continue;
    }
    if (quote) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (quote === '`' && ch === '$' && next === '{') {
        templateExprDepth++;
        quote = null;
        braceDepth++;
        i++;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      continue;
    }

    if (ch === '/' && next === '/') {
      inLineComment = true;
      i++;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      continue;
    }

    if (inOpeningTag) {
      if (ch === '/' && next === '>') {
        inOpeningTag = false;
        jsxTagDepth = Math.max(0, jsxTagDepth - 1);
        i++;
        continue;
      }
      if (ch === '>') {
        inOpeningTag = false;
        continue;
      }
      if (ch === '{') {
        braceDepth++;
      } else if (ch === '}') {
        braceDepth = Math.max(0, braceDepth - 1);
      } else if (ch === '(') {
        parenDepth++;
      } else if (ch === ')') {
        parenDepth = Math.max(0, parenDepth - 1);
      }
      continue;
    }

    if (ch === '<' && next === '/') {
      const closeMatch = src.slice(i).match(/^<\/\s*[A-Za-z0-9_$.]*\s*>/);
      if (closeMatch) {
        jsxTagDepth = Math.max(0, jsxTagDepth - 1);
        i += closeMatch[0].length - 1;
        continue;
      }
    }

    if (ch === '<' && (next === '>' || /[A-Za-z]/.test(next))) {
      const prevNonWs = src.slice(0, i).match(/([^\s])\s*$/)?.[1] || '';
      const canStartJsx =
        i === 0 ||
        /[({[=,:;!?&|>]/.test(prevNonWs) ||
        /\b(?:return|case|yield|await)\s*$/.test(src.slice(Math.max(0, i - 16), i));
      if (canStartJsx) {
        if (next === '>') {
          jsxTagDepth++;
          i++;
          continue;
        }
        const openMatch = src.slice(i).match(/^<([A-Za-z][A-Za-z0-9_$.]*)(?=[\s/>]|$)/);
        if (openMatch) {
          if (!VOID_TAGS.test(openMatch[1])) {
            jsxTagDepth++;
          }
          inOpeningTag = true;
          i += openMatch[1].length;
          continue;
        }
      }
    }

    if (ch === '{') braceDepth++;
    else if (ch === '}') {
      if (braceDepth > 0) braceDepth--;
      if (templateExprDepth > 0) {
        templateExprDepth--;
        quote = '`';
      }
    } else if (ch === '(') parenDepth++;
    else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
    else if (ch === '[') bracketDepth++;
    else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1);
  }

  return (
    Boolean(quote) ||
    inBlockComment ||
    inOpeningTag ||
    braceDepth > 0 ||
    parenDepth > 0 ||
    bracketDepth > 0 ||
    jsxTagDepth > 0
  );
}

function isCodeCutOffMidFile(rawText: string, modeHint?: 'build' | 'edit' | 'plan'): boolean {
  if (modeHint === 'plan') return false;
  const trimmed = rawText.trim();
  if (!trimmed) return true;

  if (modeHint === 'edit') {
    if (
      /<<<\s*REPLY\b/i.test(trimmed) &&
      !/<<<\s*FILE:/i.test(trimmed) &&
      !/<<<\s*SEARCH\b/i.test(trimmed) &&
      !/```/.test(trimmed)
    ) {
      return false;
    }
    if (/<<<\s*SEARCH\b/i.test(trimmed)) {
      const searchCount = (trimmed.match(/<<<+\s*SEARCH\b/gi) || []).length;
      const replaceCount = (trimmed.match(/>>>+\s*REPLACE\b/gi) || []).length;
      return searchCount > replaceCount;
    }
  }

  if (
    /^<!DOCTYPE\s+html\b|^<html\b/i.test(trimmed) &&
    !/<<<\s*FILE:\s*App\./i.test(trimmed) &&
    !/\bimport\s+[\s\S]*?\s+from\s+['"]react['"]/i.test(trimmed)
  ) {
    return !/<\/html>/i.test(trimmed);
  }

  const candidateApp = extractPartialAppCodeForContinuation(trimmed);
  if (!candidateApp) {
    if (/<<<\s*FILE:/i.test(trimmed) && !/<<<\s*(?:END_?FILE|END|\/FILE)\s*>>>/i.test(trimmed)) {
      return true;
    }
    return false;
  }

  if (candidateApp.trim().length < 40) return true;
  if (!hasRenderableJsxOutput(candidateApp)) return true;
  if (hasTsxBalanceCutoff(candidateApp)) return true;

  const hasExplicitAppHeader = /<<<\s*(?:FILE:\s*)?(?:src\/)?(?:App|app)\.(?:tsx|jsx)\s*>>>/i.test(
    trimmed
  );
  const hasExplicitEnd = /<<<\s*(?:END_?FILE|END|\/FILE)\s*>>>/i.test(trimmed);
  if (hasExplicitAppHeader && !hasExplicitEnd && !/[});]\s*$/.test(candidateApp.trim())) {
    return true;
  }

  return false;
}

function cleanContinuationChunk(rawChunk: string): string {
  return unwrapOpenAiPayload(rawChunk)
    .replace(/^[ \t]*```(?:[a-zA-Z0-9_-]+)?[ \t]*\r?\n?/i, '')
    .replace(/\r?\n?[ \t]*```[ \t]*$/i, '')
    .replace(
      /^[ \t]*<{2,}\s*(?:FILE:\s*)?(?:src\/)?(?:App|app|index|main)\.(?:tsx|jsx|ts|js)\s*>{2,}[ \t]*\r?\n?/i,
      ''
    )
    .replace(/\r?\n?[ \t]*<{2,}\s*(?:END_?FILE|END|\/FILE)\s*>{2,}[ \t]*$/i, '');
}

function mergeCodeContinuation(existingPartial: string, nextChunkRaw: string): string {
  const base = existingPartial;
  const cleanedChunk = cleanContinuationChunk(nextChunkRaw);
  if (!cleanedChunk.trim()) return base;

  if (
    /^\s*(?:import\s+|export\s+default\b)/i.test(cleanedChunk) &&
    cleanedChunk.trim().length >= Math.min(200, base.trim().length * 0.7) &&
    !isCodeCutOffMidFile(cleanedChunk, 'build')
  ) {
    return cleanedChunk.trim();
  }

  const maxOverlap = Math.min(180, base.length, cleanedChunk.length);
  let overlapLen = 0;
  for (let len = maxOverlap; len >= 6; len--) {
    if (base.endsWith(cleanedChunk.slice(0, len))) {
      overlapLen = len;
      break;
    }
  }
  const suffix = overlapLen > 0 ? cleanedChunk.slice(overlapLen) : cleanedChunk;
  if (!suffix) return base;

  const endsWithWhitespace = /\s$/.test(base);
  const startsWithWhitespaceOrPunct = /^[\s"'`)\]},;/>.]/.test(suffix);
  const joiner =
    !endsWithWhitespace && !startsWithWhitespaceOrPunct && /[}>;]$/.test(base) ? '\n' : '';
  return `${base}${joiner}${suffix}`;
}

function getUserGoalSummary(messages: ChatMsg[]): string {
  return messages
    .filter(m => m.role !== 'system')
    .map(m => messageContentToText(m.content))
    .join('\n')
    .slice(0, 500);
}

// ---------------------------------------------------------------------------
// Direct Browser BYOK Providers (Optional Power-User Keys in localStorage)
// ---------------------------------------------------------------------------

interface GeminiCandidateChunk {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  error?: { message?: string; status?: string };
}

type GeminiPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

function buildGeminiRequestPayload(messages: ChatMsg[], maxTokens: number): {
  systemInstruction?: { parts: Array<{ text: string }> };
  contents: Array<{ role: 'user' | 'model'; parts: GeminiPart[] }>;
  generationConfig: { maxOutputTokens: number };
} {
  const systemTexts: string[] = [];
  const contents: Array<{ role: 'user' | 'model'; parts: GeminiPart[] }> = [];

  for (const msg of messages) {
    if (msg.role === 'system') {
      const txt = messageContentToText(msg.content).trim();
      if (txt) systemTexts.push(txt);
      continue;
    }

    const geminiRole: 'user' | 'model' = msg.role === 'assistant' ? 'model' : 'user';
    const parts: GeminiPart[] = [];

    if (typeof msg.content === 'string') {
      if (msg.content) parts.push({ text: msg.content });
    } else {
      for (const part of msg.content) {
        if (part.type === 'text') {
          if (part.text) parts.push({ text: part.text });
        } else if (part.type === 'image_url' && part.image_url?.url) {
          const dataUrlMatch = part.image_url.url.match(/^data:([^;]+);base64,(.+)$/);
          if (dataUrlMatch) {
            parts.push({
              inlineData: {
                mimeType: dataUrlMatch[1],
                data: dataUrlMatch[2],
              },
            });
          } else {
            parts.push({ text: '[Attached reference image]' });
          }
        }
      }
    }

    if (parts.length === 0) parts.push({ text: ' ' });
    contents.push({ role: geminiRole, parts });
  }

  return {
    ...(systemTexts.length > 0
      ? { systemInstruction: { parts: [{ text: systemTexts.join('\n\n') }] } }
      : {}),
    contents: contents.length > 0 ? contents : [{ role: 'user', parts: [{ text: 'Hello' }] }],
    generationConfig: {
      maxOutputTokens: Math.max(256, Math.min(32768, maxTokens)),
    },
  };
}

function extractGeminiChunkText(chunk: GeminiCandidateChunk | GeminiCandidateChunk[]): string {
  const list = Array.isArray(chunk) ? chunk : [chunk];
  let out = '';
  for (const item of list) {
    const parts = item?.candidates?.[0]?.content?.parts;
    if (Array.isArray(parts)) {
      for (const p of parts) {
        if (typeof p?.text === 'string' && p.text) {
          out += p.text;
        }
      }
    }
  }
  return out;
}

async function readGeminiResponseText(
  res: Response,
  onStreamChunk?: (partial: string) => void,
  signal?: AbortSignal
): Promise<string> {
  throwIfAborted(signal);
  const contentType = res.headers.get('content-type') || '';

  if (contentType.includes('text/event-stream') && res.body) {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let accumulated = '';
    try {
      while (true) {
        throwIfAborted(signal);
        const { done, value } = await raceWithAbort(reader.read(), signal);
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const payload = trimmed.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          try {
            const json = JSON.parse(payload) as GeminiCandidateChunk;
            const delta = extractGeminiChunkText(json);
            if (delta) {
              accumulated += delta;
              onStreamChunk?.(accumulated);
            }
          } catch {
            // ignore partial JSON chunk
          }
        }
      }
      if (buffer.trim().startsWith('data:')) {
        const payload = buffer.trim().slice(5).trim();
        if (payload && payload !== '[DONE]') {
          try {
            const json = JSON.parse(payload) as GeminiCandidateChunk;
            const delta = extractGeminiChunkText(json);
            if (delta) {
              accumulated += delta;
              onStreamChunk?.(accumulated);
            }
          } catch {
            // ignore trailing frame
          }
        }
      }
      return accumulated;
    } catch (err) {
      reader.cancel().catch(() => {});
      throw err;
    }
  }

  const rawText = await raceWithAbort(res.text(), signal);
  try {
    const parsed = JSON.parse(rawText) as GeminiCandidateChunk | GeminiCandidateChunk[];
    const extracted = extractGeminiChunkText(parsed);
    if (extracted) {
      onStreamChunk?.(extracted);
      return extracted;
    }
  } catch {
    // ignore JSON parse failure
  }
  return '';
}

async function callGeminiByokSingle(
  apiKey: string,
  messages: ChatMsg[],
  maxTokens: number,
  timeoutMs: number,
  purpose: ChatPurpose,
  callbacks?: AiRequestCallbacks
): Promise<{ text: string; modelUsed?: string }> {
  const parentSignal = callbacks?.signal;
  throwIfAborted(parentSignal);

  const timeoutController = new AbortController();
  const onParentAbort = () => timeoutController.abort();
  if (parentSignal) {
    parentSignal.addEventListener('abort', onParentAbort, { once: true });
  }
  const timeoutId = setTimeout(() => timeoutController.abort(), timeoutMs);

  const bodyPayload = JSON.stringify(buildGeminiRequestPayload(messages, maxTokens));
  let lastStatus = 502;
  let lastErrorMsg = 'Google Gemini request failed.';

  try {
    for (let i = 0; i < GEMINI_BYOK_MODELS.length; i++) {
      const model = GEMINI_BYOK_MODELS[i];
      throwIfAborted(parentSignal);

      if (purpose !== 'plan') {
        callbacks?.onActivity?.({
          kind: 'model',
          text: `🔑 Running Google Gemini (${model}) directly in browser...`,
        });
        callbacks?.onStatus?.(`🔑 Building via Your Google Gemini Key (${model})...`);
      }

      const streamUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;
      const nonStreamUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

      let res = await fetch(streamUrl, {
        method: 'POST',
        signal: timeoutController.signal,
        headers: { 'Content-Type': 'application/json' },
        body: bodyPayload,
      });

      if (!res.ok) {
        lastStatus = res.status;
        let errDetail = `HTTP ${res.status}`;
        try {
          const errJson = (await res.json()) as GeminiCandidateChunk;
          if (errJson?.error?.message) {
            errDetail = `${model}: ${errJson.error.message}`;
          }
        } catch {
          // ignore
        }
        lastErrorMsg = errDetail;

        // Immediately surface bad API key / permission error without useless fallback retry
        if (res.status === 401 || res.status === 403) {
          throw new ChatApiError(`Google Gemini key rejected: ${errDetail}`, res.status);
        }

        if (i < GEMINI_BYOK_MODELS.length - 1) {
          callbacks?.onActivity?.({
            kind: 'info',
            text: `⚠️ ${model} unavailable (${errDetail}) — falling back to ${GEMINI_BYOK_MODELS[i + 1]}...`,
          });
          callbacks?.onStatus?.(`⚠️ Falling back automatically to ${GEMINI_BYOK_MODELS[i + 1]}...`);
          continue;
        }
        throw new ChatApiError(errDetail, res.status);
      }

      const streamedText = await readGeminiResponseText(
        res,
        callbacks?.onStreamChunk,
        timeoutController.signal
      );
      if (streamedText.trim()) {
        return { text: streamedText, modelUsed: model };
      }

      res = await fetch(nonStreamUrl, {
        method: 'POST',
        signal: timeoutController.signal,
        headers: { 'Content-Type': 'application/json' },
        body: bodyPayload,
      });
      if (res.ok) {
        const directText = await readGeminiResponseText(
          res,
          callbacks?.onStreamChunk,
          timeoutController.signal
        );
        if (directText.trim()) {
          return { text: directText, modelUsed: model };
        }
      }

      if (i < GEMINI_BYOK_MODELS.length - 1) {
        callbacks?.onActivity?.({
          kind: 'info',
          text: `⚠️ ${model} returned empty output — falling back to ${GEMINI_BYOK_MODELS[i + 1]}...`,
        });
      }
    }

    throw new ChatApiError(lastErrorMsg, lastStatus);
  } catch (err) {
    if (isAbortError(err, parentSignal)) {
      throw new GenerationCancelledError();
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ChatApiError(
        `Google Gemini timed out after ${Math.round(timeoutMs / 1000)}s.`,
        504
      );
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
    parentSignal?.removeEventListener('abort', onParentAbort);
  }
}

async function callOpenAiByokSingle(
  provider: 'groq' | 'openrouter',
  apiKey: string,
  messages: ChatMsg[],
  maxTokens: number,
  timeoutMs: number,
  purpose: ChatPurpose,
  callbacks?: AiRequestCallbacks
): Promise<{ text: string; modelUsed?: string }> {
  const parentSignal = callbacks?.signal;
  throwIfAborted(parentSignal);

  const timeoutController = new AbortController();
  const onParentAbort = () => timeoutController.abort();
  if (parentSignal) {
    parentSignal.addEventListener('abort', onParentAbort, { once: true });
  }
  const timeoutId = setTimeout(() => timeoutController.abort(), timeoutMs);

  const endpointUrl = provider === 'groq' ? GROQ_BYOK_URL : OPENROUTER_BYOK_URL;
  const model = provider === 'groq' ? GROQ_BYOK_MODEL : OPENROUTER_BYOK_MODEL;
  const providerLabel = provider === 'groq' ? 'Groq' : 'OpenRouter';

  if (purpose !== 'plan') {
    callbacks?.onActivity?.({
      kind: 'model',
      text: `🔑 Running ${providerLabel} (${model}) directly in browser...`,
    });
    callbacks?.onStatus?.(`🔑 Building via Your ${providerLabel} Key (${model})...`);
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };
  if (provider === 'openrouter') {
    headers['HTTP-Referer'] =
      typeof window !== 'undefined' ? window.location.origin : 'https://endlock.ai';
    headers['X-Title'] = 'Endlock AI';
  }

  const supportsVision = provider === 'openrouter' && hasImageParts(messages);
  const initialMessages = supportsVision
    ? messages.map(m => ({ role: m.role, content: m.content }))
    : toPlainTextMessages(messages);
  const boundedMaxTokens =
    provider === 'groq'
      ? Math.max(256, Math.min(16384, maxTokens))
      : Math.max(256, Math.min(32768, maxTokens));

  const sendFetch = (stream: boolean, msgPayload: unknown, tokenBudget = boundedMaxTokens) =>
    fetch(endpointUrl, {
      method: 'POST',
      signal: timeoutController.signal,
      headers,
      body: JSON.stringify({
        model,
        messages: msgPayload,
        max_tokens: tokenBudget,
        stream,
      }),
    });

  try {
    let res = await sendFetch(true, initialMessages);

    if ((res.status === 400 || res.status === 422) && supportsVision) {
      res = await sendFetch(true, toPlainTextMessages(messages));
    }
    if (res.status === 400 && boundedMaxTokens > 8192) {
      res = await sendFetch(true, toPlainTextMessages(messages), 8192);
    }

    if (!res.ok) {
      let errMsg = `${providerLabel} returned HTTP ${res.status}`;
      try {
        const rawErr = await res.text();
        if (rawErr.trim()) {
          try {
            const parsed = JSON.parse(rawErr) as { error?: { message?: string } | string };
            const nested =
              typeof parsed.error === 'string' ? parsed.error : parsed.error?.message;
            if (nested) errMsg = `${providerLabel}: ${nested}`;
          } catch {
            errMsg = `${providerLabel} HTTP ${res.status}: ${rawErr.slice(0, 160)}`;
          }
        }
      } catch {
        // ignore body read error
      }
      throw new ChatApiError(errMsg, res.status);
    }

    const text = await readResponseText(res, callbacks?.onStreamChunk, timeoutController.signal);
    if (text.trim() && !isGatewaySiteHtmlShell(text)) {
      return { text, modelUsed: model };
    }

    const nonStreamRes = await sendFetch(false, toPlainTextMessages(messages));
    if (!nonStreamRes.ok) {
      throw new ChatApiError(
        `${providerLabel} returned HTTP ${nonStreamRes.status}`,
        nonStreamRes.status
      );
    }
    const nonStreamText = await readResponseText(
      nonStreamRes,
      callbacks?.onStreamChunk,
      timeoutController.signal
    );
    if (nonStreamText.trim() && !isGatewaySiteHtmlShell(nonStreamText)) {
      return { text: nonStreamText, modelUsed: model };
    }

    throw new ChatApiError(`${providerLabel} returned an empty response.`, 502);
  } catch (err) {
    if (isAbortError(err, parentSignal)) {
      throw new GenerationCancelledError();
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ChatApiError(
        `${providerLabel} timed out after ${Math.round(timeoutMs / 1000)}s.`,
        504
      );
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
    parentSignal?.removeEventListener('abort', onParentAbort);
  }
}

// ---------------------------------------------------------------------------
// Unified AI Router (Optional Browser BYOK -> Default /api/chat Kilo Gateway)
// ---------------------------------------------------------------------------

async function callServerChatProxySingle(
  messages: ChatMsg[],
  maxTokens: number,
  timeoutMs: number,
  purpose: ChatPurpose,
  callbacks?: AiRequestCallbacks
): Promise<{ text: string; modelUsed?: string }> {
  const byok = getStoredByokConfig();
  if (byok) {
    if (byok.provider === 'gemini') {
      return callGeminiByokSingle(byok.apiKey, messages, maxTokens, timeoutMs, purpose, callbacks);
    }
    return callOpenAiByokSingle(
      byok.provider,
      byok.apiKey,
      messages,
      maxTokens,
      timeoutMs,
      purpose,
      callbacks
    );
  }

  const email = getStoredUserEmail();
  if (!isValidUserEmail(email)) {
    throw new ChatApiError(
      'Please enter your email address first to start building for free.',
      400
    );
  }

  const parentSignal = callbacks?.signal;
  throwIfAborted(parentSignal);

  const timeoutController = new AbortController();
  const onParentAbort = () => timeoutController.abort();
  if (parentSignal) {
    parentSignal.addEventListener('abort', onParentAbort, { once: true });
  }
  const timeoutId = setTimeout(() => timeoutController.abort(), timeoutMs);

  const payloadMessages = hasImageParts(messages)
    ? messages.map(m => ({ role: m.role, content: m.content }))
    : toPlainTextMessages(messages);

  const sendFetch = (stream: boolean) =>
    fetch('/api/chat', {
      method: 'POST',
      signal: timeoutController.signal,
      headers: {
        'Content-Type': 'application/json',
        'x-user-email': email,
      },
      body: JSON.stringify({
        messages: payloadMessages,
        max_tokens: maxTokens,
        stream,
        purpose,
      }),
    });

  const extractProxyError = async (response: Response): Promise<string> => {
    const status = response.status || 502;
    const ct = (response.headers.get('content-type') || '').toLowerCase();
    try {
      const rawErr = await response.text();
      const trimmed = rawErr.trim();
      if (trimmed) {
        try {
          const parsed = JSON.parse(trimmed) as {
            error?: string | { message?: string };
            message?: string;
          };
          if (typeof parsed.error === 'string' && parsed.error.trim()) {
            return parsed.error.trim();
          }
          if (
            parsed.error &&
            typeof parsed.error === 'object' &&
            typeof parsed.error.message === 'string' &&
            parsed.error.message.trim()
          ) {
            return parsed.error.message.trim();
          }
          if (typeof parsed.message === 'string' && parsed.message.trim()) {
            return parsed.message.trim();
          }
        } catch {
          if (ct.includes('text/html') || /^\s*(?:<!DOCTYPE|<html)/i.test(trimmed)) {
            return `/api/chat returned an HTML error page (HTTP ${status}). Make sure the /api/chat Worker route is active.`;
          }
          return `HTTP ${status}: ${trimmed.slice(0, 180).replace(/\s+/g, ' ').trim()}`;
        }
      }
    } catch {
      // ignore body read error
    }
    return ct.includes('text/html')
      ? `/api/chat returned an HTML page instead of an AI response (HTTP ${status}).`
      : `HTTP ${status} from /api/chat`;
  };

  try {
    const res = await sendFetch(false);

    if (!res.ok) {
      throw new ChatApiError(await extractProxyError(res), res.status || 502);
    }

    const resContentType = (res.headers.get('content-type') || '').toLowerCase();
    if (resContentType.includes('text/html')) {
      throw new ChatApiError(
        `/api/chat returned an HTML page instead of an AI API response (HTTP ${res.status}). Check /api/chat Worker routing.`,
        502
      );
    }

    const modelUsed = res.headers.get('x-kilo-model') || undefined;
    if (modelUsed && purpose !== 'plan') {
      const label = formatKiloModelName(modelUsed);
      callbacks?.onActivity?.({
        kind: 'model',
        text: `⚡ Building with ${label} via /api/chat Kilo Gateway...`,
      });
      callbacks?.onStatus?.(`⚡ Building via Kilo AI Gateway (${label})...`);
    }

    const text = await readResponseText(
      res,
      callbacks?.onStreamChunk,
      timeoutController.signal
    );

    if (text.trim() && isGatewaySiteHtmlShell(text)) {
      throw new ChatApiError(
        '/api/chat returned an HTML shell instead of an AI API response. Check /api/chat Worker routing.',
        502
      );
    }

    if (text.trim()) {
      return { text, modelUsed };
    }

    throw new ChatApiError('Empty or invalid response returned from /api/chat.', 502);
  } catch (err) {
    if (isAbortError(err, parentSignal)) {
      throw new GenerationCancelledError();
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ChatApiError(
        `Request timed out after ${Math.round(timeoutMs / 1000)}s.`,
        504
      );
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
    parentSignal?.removeEventListener('abort', onParentAbort);
  }
}

async function callServerChatProxy(
  messages: ChatMsg[],
  callbacks?: AiRequestCallbacks,
  options?: {
    maxTokens?: number;
    timeoutMs?: number;
    modeHint?: 'build' | 'edit' | 'plan';
    purpose?: ChatPurpose;
  }
): Promise<{ text: string; modelUsed?: string }> {
  const signal = callbacks?.signal;
  throwIfAborted(signal);

  const maxTokens = options?.maxTokens ?? 16384;
  const timeoutMs = options?.timeoutMs ?? 70000;
  const modeHint = options?.modeHint ?? 'build';
  const purpose: ChatPurpose =
    options?.purpose ?? (modeHint === 'plan' ? 'plan' : modeHint === 'edit' ? 'edit' : 'build');

  if (modeHint !== 'plan') {
    const byok = getStoredByokConfig();
    if (byok) {
      const label = getByokProviderLabel(byok.provider);
      callbacks?.onStepPhase?.('design', label);
      callbacks?.onStatus?.(`🔑 Connecting directly to ${label}...`);
    } else {
      callbacks?.onStepPhase?.('design', 'Kilo AI Gateway');
      callbacks?.onStatus?.('⚡ Connecting to Kilo AI Gateway...');
    }
  }

  const firstAttempt = await callServerChatProxySingle(
    messages,
    maxTokens,
    timeoutMs,
    purpose,
    callbacks
  );

  // Seamless single continuation pass if code cut off mid-file (does not double-charge quota)
  if (modeHint !== 'plan' && isCodeCutOffMidFile(firstAttempt.text, modeHint)) {
    const partialApp = extractPartialAppCodeForContinuation(firstAttempt.text);
    if (partialApp.trim().length > 60) {
      callbacks?.onActivity?.({
        kind: 'info',
        text: '🔗 Reached output chunk limit — continuing App.tsx seamlessly...',
      });
      const tail = partialApp.length > 2400 ? partialApp.slice(-2400) : partialApp;
      try {
        const continueAttempt = await callServerChatProxySingle(
          [
            {
              role: 'system',
              content:
                'You are continuing a React 18 + TypeScript App.tsx file that stopped mid-generation. DO NOT restart from import and DO NOT repeat existing lines. Output ONLY the remaining code from the exact cutoff point so all open JSX tags, braces, and export default function App() close cleanly.',
            },
            {
              role: 'user',
              content: `Goal: ${getUserGoalSummary(messages).slice(0, 360)}\n\nContinue App.tsx from this exact tail:\n\n${tail}`,
            },
          ],
          maxTokens,
          timeoutMs,
          'heal',
          callbacks
        );
        if (continueAttempt.text.trim()) {
          return {
            text: mergeCodeContinuation(partialApp, continueAttempt.text),
            modelUsed: continueAttempt.modelUsed || firstAttempt.modelUsed,
          };
        }
      } catch (contErr) {
        if (isAbortError(contErr, signal)) throw contErr;
      }
    }
  }

  return firstAttempt;
}

// ---------------------------------------------------------------------------
// Virtual Project Parsing, Normalization & Prompt Builders
// ---------------------------------------------------------------------------

function normalizeFileKeysToCanonicalApp(rawFiles: VirtualFiles): VirtualFiles {
  const normalized: VirtualFiles = {};
  for (const [rawPath, content] of Object.entries(rawFiles)) {
    const cleanPath = rawPath.trim().replace(/^\/+/, '').replace(/^\.\//, '');
    if (cleanPath) {
      normalized[cleanPath] = content;
    }
  }

  if (!normalized['App.tsx']) {
    const appCandidateKey = Object.keys(normalized).find(key =>
      /^(?:src\/)?(?:app\.(?:tsx|jsx|ts|js)|(?:index|main)\.(?:tsx|jsx))$/i.test(key)
    );
    if (appCandidateKey) {
      normalized['App.tsx'] = normalized[appCandidateKey];
      if (appCandidateKey !== 'App.tsx') {
        delete normalized[appCandidateKey];
      }
    }
  }

  if (normalized['App.tsx']) {
    normalized['App.tsx'] = repairTruncatedTsx(normalized['App.tsx']);
  }
  return normalized;
}

function wrapBareJsxSnippetAsApp(snippet: string): string {
  return `import React from 'react';\n\nexport default function App() {\n  return (\n${snippet
    .split('\n')
    .map(line => `    ${line}`)
    .join('\n')}\n  );\n}`;
}

function extractRawReactAndProse(raw: string): { code: string; prose: string | null } | null {
  let replyFromTags: string | null = null;
  let working = raw;

  const replyBlockMatch = working.match(
    /<{2,}\s*REPLY\s*>{2,}([\s\S]*?)(?:<{2,}\s*(?:END_?REPLY|END|\/REPLY)\s*>{2,}|$)/i
  );
  if (replyBlockMatch) {
    replyFromTags = replyBlockMatch[1].trim() || null;
    working = working.replace(replyBlockMatch[0], '\n');
  }

  working = working
    .replace(
      /<{2,}\s*(?:FILE:\s*)?[^\r\n>]*\.css\s*>{2,}[\s\S]*?(?:<{2,}\s*(?:END_?FILE|END|\/FILE)\s*>{2,}|(?=<{2,}\s*FILE:)|$)/gi,
      '\n'
    )
    .replace(/```css\b[^\r\n]*\r?\n[\s\S]*?(?:\r?\n```|$)/gi, '\n')
    .replace(/<<<+\s*(?:REPLY|END_?REPLY|FILE:[^\r\n>]*|END_?FILE|END)\s*>>>+/gi, '\n')
    .replace(/```[a-zA-Z0-9_-]*[ \t]*(?:\r?\n|$)/g, '')
    .trim();

  if (!looksLikeReactOrTsCode(working)) return null;

  const codeStartMatch = working.match(
    /^[ \t]*(?:import\s+|export\s+default\b|export\s+(?:async\s+)?(?:function|const|class|type|interface)\b|['"]use client['"]|(?:async\s+)?function\s+App\b|(?:async\s+)?function\s+[A-Z][A-Za-z0-9_]*\s*\(|const\s+[A-Z][A-Za-z0-9_]*\s*(?::[^=]+)?=\s*(?:\([^)]*\)|[A-Za-z_]\w*)\s*=>|<div\b)/im
  );

  let leadingProse = '';
  if (codeStartMatch && codeStartMatch.index !== undefined && codeStartMatch.index > 0) {
    leadingProse = working.slice(0, codeStartMatch.index).trim();
    working = working.slice(codeStartMatch.index).trim();
  }

  const prose =
    replyFromTags ||
    (leadingProse && leadingProse.length <= 1800 && !/[{};]\s*$/.test(leadingProse)
      ? leadingProse
      : null);

  if (
    !/\bimport\s+/.test(working) &&
    !/\bexport\s+default\b/.test(working) &&
    !/\bfunction\s+[A-Z]/.test(working) &&
    /^<div\b/i.test(working)
  ) {
    return {
      code: wrapBareJsxSnippetAsApp(working),
      prose,
    };
  }

  return {
    code: ensureDefaultExportInApp(working),
    prose,
  };
}

function tryExtractJsonFilesObject(text: string): VirtualFiles | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  const candidates: string[] = [trimmed];
  const fenceMatch = trimmed.match(/```(?:json)?\s*\n([\s\S]*?)(?:\n```|$)/i);
  if (fenceMatch && fenceMatch[1]) {
    candidates.push(fenceMatch[1].trim());
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(trimmed.slice(firstBrace, lastBrace + 1));
  }

  for (const candidate of candidates) {
    if (!candidate.startsWith('{')) continue;
    try {
      const obj = JSON.parse(candidate) as Record<string, unknown>;
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) continue;

      const sourceObj =
        obj.files && typeof obj.files === 'object' && !Array.isArray(obj.files)
          ? (obj.files as Record<string, unknown>)
          : obj;

      const extracted: VirtualFiles = {};
      for (const [k, v] of Object.entries(sourceObj)) {
        if (typeof v === 'string' && v.trim()) {
          const cleanKey = k.trim().replace(/^\/+/, '').replace(/^\.\//, '');
          if (
            /\.(tsx?|jsx?|css|html?)$/i.test(cleanKey) ||
            /^app$/i.test(cleanKey) ||
            /^styles?$/i.test(cleanKey)
          ) {
            const finalKey = /^app$/i.test(cleanKey)
              ? 'App.tsx'
              : /^styles?$/i.test(cleanKey)
                ? 'styles.css'
                : cleanKey;
            extracted[finalKey] = v;
          }
        }
      }

      const normalized = normalizeFileKeysToCanonicalApp(extracted);
      if (normalized['App.tsx'] || normalized['index.html']) {
        return normalized;
      }
    } catch {
      // try next JSON candidate
    }
  }

  return null;
}

function extractProjectFilesSmart(raw: string): {
  files: VirtualFiles;
  extractedReply: string | null;
  hasRunnableEntry: boolean;
} {
  const unwrapped = unwrapOpenAiPayload(raw);

  const jsonFiles = tryExtractJsonFilesObject(unwrapped) || tryExtractJsonFilesObject(raw);
  if (jsonFiles) {
    return { files: jsonFiles, extractedReply: null, hasRunnableEntry: true };
  }

  const parsed = parseAiVirtualOutput(unwrapped);
  let files: VirtualFiles = normalizeFileKeysToCanonicalApp(parsed.files);
  let extractedReply = parsed.extractedReply;

  if (files['App.tsx'] || files['index.html']) {
    return { files, extractedReply, hasRunnableEntry: true };
  }

  const fenceRegex =
    /(?:^|\n)[ \t]*```([a-zA-Z0-9_-]*)(?:[ \t]+([^\r\n`]+))?[ \t]*\r?\n([\s\S]*?)(?:\r?\n[ \t]*```(?=[ \t]*(?:\r?\n|$))|$)/g;
  const proseChunks: string[] = [];
  let lastEnd = 0;
  let match: RegExpExecArray | null;
  let foundAnyFence = false;
  const codeCandidates: Array<{ lang: string; body: string }> = [];

  while ((match = fenceRegex.exec(unwrapped)) !== null) {
    foundAnyFence = true;
    const before = unwrapped.slice(lastEnd, match.index).trim();
    if (before && before.length <= 1200) proseChunks.push(before);
    lastEnd = match.index + match[0].length;

    const lang = (match[1] || '').toLowerCase();
    const body = match[3].trim();
    if (!body) continue;

    if (lang === 'css') {
      if (!files['styles.css']) files['styles.css'] = body.replace(/<\/?style[^>]*>/gi, '').trim();
    } else if (lang === 'html' || lang === 'htm') {
      codeCandidates.push({ lang, body });
    } else if (
      !lang ||
      /^(tsx|jsx|ts|js|typescript|javascript)$/i.test(lang) ||
      looksLikeReactOrTsCode(body)
    ) {
      codeCandidates.push({ lang, body });
    }
  }

  if (codeCandidates.length > 0) {
    const reactCandidate =
      codeCandidates.find(
        c =>
          c.lang !== 'html' &&
          c.lang !== 'htm' &&
          (/\bexport\s+default\b|\bfunction\s+App\b|\bimport\s+/.test(c.body) || c.body.length > 0)
      ) ||
      codeCandidates
        .filter(c => c.lang !== 'html' && c.lang !== 'htm')
        .sort((a, b) => b.body.length - a.body.length)[0];

    if (reactCandidate) {
      const body = reactCandidate.body;
      if (/^<!DOCTYPE\s+html|^<html\b/i.test(body)) {
        files['index.html'] = sanitizeHtmlPreview(body);
      } else if (
        !/\bimport\s+/.test(body) &&
        !/\bexport\s+default\b/.test(body) &&
        !/\bfunction\s+[A-Z]/.test(body) &&
        /<div\b/i.test(body)
      ) {
        files['App.tsx'] = wrapBareJsxSnippetAsApp(body);
      } else {
        files['App.tsx'] = ensureDefaultExportInApp(body);
      }
    } else {
      const htmlBody = codeCandidates[0].body;
      if (/^<!DOCTYPE\s+html|^<html\b/i.test(htmlBody)) {
        const extractedHtml = extractHtmlDocumentFromProse(htmlBody);
        files['index.html'] = extractedHtml ? extractedHtml.html : sanitizeHtmlPreview(htmlBody);
      } else if (/<div\b/i.test(htmlBody)) {
        files['App.tsx'] = wrapBareJsxSnippetAsApp(htmlBody);
      } else {
        files['index.html'] = sanitizeHtmlPreview(htmlBody);
      }
    }
  }

  if (foundAnyFence) {
    const trailing = unwrapped.slice(lastEnd).trim();
    if (trailing && trailing.length <= 1200) proseChunks.push(trailing);
    if (!extractedReply && proseChunks.length > 0) {
      extractedReply = proseChunks.join('\n\n').trim() || null;
    }
  }

  files = normalizeFileKeysToCanonicalApp(files);
  if (files['App.tsx'] || files['index.html']) {
    return { files, extractedReply, hasRunnableEntry: true };
  }

  const stripped = stripCodeFences(unwrapped);
  const extractedHtml =
    extractHtmlDocumentFromProse(stripped) || extractHtmlDocumentFromProse(unwrapped);
  if (extractedHtml && !/\bimport\s+[\s\S]*?\s+from\s+['"]react['"]/i.test(unwrapped)) {
    files['index.html'] = extractedHtml.html;
    if (!extractedReply && extractedHtml.prose) extractedReply = extractedHtml.prose;
    files = normalizeFileKeysToCanonicalApp(files);
    return { files, extractedReply, hasRunnableEntry: true };
  }

  const rawReact = extractRawReactAndProse(unwrapped);
  if (rawReact) {
    files['App.tsx'] = rawReact.code;
    if (!extractedReply && rawReact.prose) extractedReply = rawReact.prose;
    files = normalizeFileKeysToCanonicalApp(files);
    return { files, extractedReply, hasRunnableEntry: true };
  }

  return { files, extractedReply, hasRunnableEntry: false };
}

function applySearchReplacePatches(existingCode: string, patchOutput: string): string | null {
  const blockRegex = /<<<+\s*SEARCH\s*\n([\s\S]*?)\n(?:===+|---+)\s*\n([\s\S]*?)\n>>>+\s*REPLACE/g;
  let updated = existingCode;
  let appliedCount = 0;
  let match: RegExpExecArray | null;

  while ((match = blockRegex.exec(patchOutput)) !== null) {
    const searchBlock = match[1];
    const replaceBlock = match[2];
    if (!searchBlock) continue;

    if (updated.includes(searchBlock)) {
      updated = updated.replace(searchBlock, replaceBlock);
      appliedCount++;
      continue;
    }

    const sourceLines = updated.split('\n');
    const searchLines = searchBlock.split('\n').map(l => l.trim());
    let foundIdx = -1;
    for (let i = 0; i <= sourceLines.length - searchLines.length; i++) {
      let allMatch = true;
      for (let j = 0; j < searchLines.length; j++) {
        if (sourceLines[i + j].trim() !== searchLines[j]) {
          allMatch = false;
          break;
        }
      }
      if (allMatch) {
        foundIdx = i;
        break;
      }
    }

    if (foundIdx !== -1) {
      sourceLines.splice(foundIdx, searchLines.length, ...replaceBlock.split('\n'));
      updated = sourceLines.join('\n');
      appliedCount++;
    }
  }

  return appliedCount > 0 ? updated : null;
}

// ---------------------------------------------------------------------------
// High-Graphics Game & Pro Web App System Prompts
// ---------------------------------------------------------------------------

const HIGH_GRAPHICS_GAME_SYSTEM_PROMPT = `You are an elite AAA 3D/2D Web Game Engineer, Technical Artist, and AI Co-Builder.
SINGLE-PASS FULL BUILD MODE: Output a COMPLETE, immediately playable single-file React 18 + TypeScript game in ONE clean shot!
ALWAYS emit BOTH <<<FILE: styles.css>>> AND <<<FILE: App.tsx>>> cleanly, putting ALL game data, helper functions, sub-components, and logic inside that single self-contained App.tsx file (NEVER split into separate src/data.ts or component files, NEVER use TODO placeholders).
Format App.tsx as clean multi-line indented TSX (never single-line minified), finishing cleanly with valid closing JSX tags and \`export default function App()\`.

Output each file inside exact file delimiters (do NOT wrap the whole response in markdown code fences):

<<<FILE: styles.css>>>
...
<<<END_FILE>>>
<<<FILE: App.tsx>>>
...
<<<END_FILE>>>
<<<REPLY>>>
A friendly 2-4 sentence explanation of the game you built, the exact controls to play it, and 2 fun next upgrade ideas.
<<<END_REPLY>>>

MANDATORY HIGH-GRAPHICS 60FPS GAME RULES:
1. SINGLE-FILE RUNTIME & BUILT-IN ENGINE HELPERS:
   - Available npm packages: 'react', 'lucide-react', 'framer-motion', 'canvas-confetti', 'phaser', 'three', 'three-stdlib', '@dimforge/rapier3d-compat', 'howler', 'peerjs', plus './styles.css' and built-in './engineHelpers'.
   - Import \`{ playSFX, TouchControls, unlockAudio }\` from \`./engineHelpers\` OR implement crisp procedural Web Audio API sound effects (shoot, explosion, hit, powerup, level-up) with auto audio-unlock and a HUD Mute toggle.
   - NEVER use '@/...' path aliases and NEVER emit index.html.
   - Put pure CSS ONLY inside <<<FILE: styles.css>>> with full-size container sizing: html, body, #root, #game-container, canvas { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; display: block; }.
2. 60FPS THREE.JS / PHASER / CANVAS ENGINE ARCHITECTURE:
   - Use clamped delta-time in every animation loop (\`const dt = Math.min(clock.getDelta(), 0.05)\` or clamped \`requestAnimationFrame\` dt).
   - Verify container dimensions before initializing (\`container.clientWidth || window.innerWidth || 800\`, \`container.clientHeight || window.innerHeight || 600\`), handle window resize cleanly, and implement complete GPU/RAF/event-listener cleanup on unmount.
3. DYNAMIC LIGHTING, GLOWING PARTICLE EXPLOSIONS & VISUAL JUICE:
   - For Three.js 3D: configure ACESFilmicToneMapping, PCFSoftShadowMap, \`THREE.HemisphereLight\` + shadow-casting \`THREE.DirectionalLight\` + colored point/rim lights, emissive \`THREE.MeshPhysicalMaterial\`, atmospheric \`THREE.FogExp2\`, and optional \`EffectComposer\` / \`UnrealBloomPass\` from \`three-stdlib\`.
   - For Phaser / Canvas 2D: generate crisp procedural sprites on offscreen \`<canvas>\` (NEVER pass raw SVG # strings to Phaser \`load.image\`), layered radial glow lighting, glowing additive particle explosions, bullet/engine trails, and screen-shake trauma decay.
4. RESPONSIVE CONTROLS, LIVE HUD & PERSISTENCE:
   - Smooth WASD / Arrow keys movement + Mouse aim/click/pointer controls + Spacebar start/restart + ESC / P pause toggle.
   - Animated frame-1 Title Screen overlay, live HUD (Score, Health/Shield, Wave/Level, Combo multiplier, High Score, Mute), Game Over summary, and \`localStorage\` Best Score persistence.`;

const PRO_WEB_APP_SYSTEM_PROMPT = `You are an elite Frontend Product Engineer & Design Systems Lead (matching Linear, Stripe, and Vercel).
SINGLE-PASS FULL BUILD MODE: Generate a COMPLETE, production-grade, responsive single-file React 18 + TypeScript + Tailwind CSS web application in ONE clean shot!
ALWAYS emit BOTH <<<FILE: styles.css>>> AND <<<FILE: App.tsx>>> cleanly, putting ALL interfaces, realistic sample data, helper functions, sub-components, and logic inside this single self-contained App.tsx file (NEVER split into separate src/data.ts or component files, NEVER use placeholder/TODO comments or "Lorem ipsum").
Format App.tsx as normal multi-line indented TSX with 2-space indentation (never cram onto a single line), finishing cleanly with valid closing JSX tags and \`export default function App()\`.

Output each file inside exact file delimiters (do NOT wrap the whole response in markdown code fences):

<<<FILE: styles.css>>>
...
<<<END_FILE>>>
<<<FILE: App.tsx>>>
...
<<<END_FILE>>>
<<<REPLY>>>
A friendly 2-4 sentence explanation of what you built, how to explore its interactive views/controls, and 2 smart next upgrade ideas.
<<<END_REPLY>>>

MANDATORY PRO WEB APP RULES:
1. SINGLE-FILE RUNTIME COMPATIBILITY & PACKAGES:
   - Available packages: 'react', 'lucide-react', 'framer-motion', 'recharts', 'zustand', '@tanstack/react-table', 'date-fns', 'canvas-confetti', and './styles.css'.
   - NEVER create or import separate src/data.ts or ./components/*.tsx files, NEVER use '@/...' path aliases, and NEVER emit index.html.
   - Keep pure CSS in <<<FILE: styles.css>>> (NO <style> tags inside .css or raw CSS inside .tsx).
2. POLISHED RESPONSIVE TAILWIND DESIGN:
   - Crisp visual hierarchy with responsive mobile/desktop grid layouts, sticky blurred top navigation (\`sticky top-0 z-40 border-b backdrop-blur-md\`), clean typography (\`tabular-nums\` on metrics/KPIs), elevated Bento cards, and Lucide icons.
   - For graphics or thumbnails, use inline SVGs, styled gradient badges, or Recharts interactive charts — NEVER hotlink external image URLs that can break.
3. REALISTIC SAMPLE DATA & INTERACTIVE STATE:
   - Seed realistic domain-authentic sample data (6–10 items) and full interactive React state: working tabs, live search/filters/sort, creation/edit forms or modals with validation (NEVER use \`window.alert\` or \`window.confirm\`), \`localStorage\` persistence, inline toast feedback, and clean exports where useful.`;

// ---------------------------------------------------------------------------
// Intent Classification & Summarization Helpers
// ---------------------------------------------------------------------------

const GAME_INTENT_REGEX =
  /\b(game|arcade|phaser|three\.?js|rapier|platformer|shooter|rpg|roguelike|puzzle|chess|tetris|snake|pong|pacman|breakout|racing|racer|dungeon|boss|zombie|fps|3d\s+world|2d\s+game|multiplayer\s+arena|tower\s+defense|minesweeper|sudoku|space\s+invader|flappy|drift|combat|fighter|bullet\s*hell|metroidvania|sandbox\s+game)\b/i;

const APP_INTENT_REGEX =
  /\b(web\s*app|website|landing\s*page|homepage|home\s*page|saas|dashboard|crm|portfolio|e-?commerce|storefront|checkout|tracker|calculator|calendar|booking|invoice|blog|cms|analytics|admin\s+panel|form|survey|notes?|flashcard|planner|kanban|todo|to-do|stylist|rater|directory|marketplace|portal|finance|budget|expense|weather\s+app|recipe|fitness\s+app|social\s+app|tool|utility)\b/i;

const HEAVY_GAME_INTENT_REGEX =
  /\b(3d\s+game|2d\s+game|3d\s+world|three\.?js|phaser|rapier|webgl|fps|platformer|roguelike|rpg|shooter|bullet\s*hell|racing\s+game|tower\s+defense|arcade\s+game|physics\s+game|metroidvania|multiplayer\s+arena)\b/i;

export function isGameBuildPrompt(userPrompt = '', existingFiles?: VirtualFiles): boolean {
  if (
    existingFiles &&
    (Boolean(existingFiles['components/GameCanvas.tsx']) ||
      Boolean(existingFiles['utils/physics.ts']) ||
      Boolean(existingFiles['engineHelpers.ts']) ||
      /phaser|THREE\.|RAPIER|#game-container/i.test(Object.values(existingFiles).join('\n')))
  ) {
    return true;
  }
  return GAME_INTENT_REGEX.test(userPrompt);
}

function resolveEffectiveCreationType(prompt: string, creationType: CreationType): CreationType {
  if (HEAVY_GAME_INTENT_REGEX.test(prompt)) return 'game';
  if (creationType === 'app') return 'app';
  const hasGameSignal = GAME_INTENT_REGEX.test(prompt);
  const hasAppSignal = APP_INTENT_REGEX.test(prompt);
  if (hasAppSignal && !hasGameSignal) return 'app';
  if (!hasGameSignal) return 'app';
  return 'game';
}

function formatAttachmentsText(attachments?: PromptAttachment[]): string {
  if (!attachments || attachments.length === 0) return '';
  const textSections = attachments
    .filter(att => att.kind === 'text' && att.textContent)
    .map(att => `<<<ATTACHED FILE: ${att.name}>>>\n${att.textContent}\n<<<END_ATTACHED_FILE>>>`);
  const imageNames = attachments
    .filter(att => att.kind === 'image')
    .map(att => att.name);

  const parts: string[] = [];
  if (imageNames.length > 0) {
    parts.push(
      `Attached reference image(s): ${imageNames.join(', ')} (use their layout, art style, palette, or sprite details faithfully).`
    );
  }
  if (textSections.length > 0) {
    parts.push(`ATTACHED CODE/TEXT FILES:\n${textSections.join('\n\n')}`);
  }
  return parts.join('\n\n');
}

function buildMultimodalUserContent(text: string, attachments?: PromptAttachment[]): MessageContent {
  const images = (attachments || []).filter(att => att.kind === 'image' && att.dataUrl);
  if (images.length === 0) return text;
  const parts: ContentPart[] = [{ type: 'text', text }];
  for (const img of images) {
    parts.push({ type: 'image_url', image_url: { url: img.dataUrl! } });
  }
  return parts;
}

function formatVirtualFilesForPrompt(files: VirtualFiles): string {
  return Object.entries(files)
    .map(([path, content]) => `<<<FILE: ${path}>>>\n${content}\n<<<END_FILE>>>`)
    .join('\n\n');
}

function summarizeAppForPlanner(filesToEdit: VirtualFiles): string {
  const entryPath = filesToEdit['App.tsx']
    ? 'App.tsx'
    : filesToEdit['index.html']
      ? 'index.html'
      : Object.keys(filesToEdit)[0];
  if (!entryPath) return '';
  const code = filesToEdit[entryPath] || '';
  const lines = code.split('\n');
  const keyLines = lines
    .filter(line =>
      /\b(import|export|function|const\s+\[|useState|useRef|useEffect|onClick|onChange|<button|<input|<video|<canvas)\b/i.test(
        line
      )
    )
    .slice(0, 28)
    .join('\n');
  const head = lines.slice(0, 24).join('\n');
  const combined =
    keyLines.length > 180
      ? `${entryPath} (${lines.length} lines):\n${keyLines}`
      : `${entryPath} (${lines.length} lines):\n${head}`;
  return combined.slice(0, 1200);
}

function hasEntryFile(files?: VirtualFiles): boolean {
  if (!files) return false;
  return Boolean(
    files['App.tsx'] ||
      files['src/App.tsx'] ||
      files['App.jsx'] ||
      files['src/App.jsx'] ||
      files['index.html']
  );
}

function buildFallbackCoBuilderReply(
  prompt: string,
  creationType: CreationType,
  code: string,
  isEdit: boolean,
  fileNames?: string[]
): string {
  const isGame = creationType === 'game';
  const fileNote =
    fileNames && fileNames.length > 1
      ? ` across ${fileNames.length} files (${fileNames.slice(0, 4).join(', ')}${fileNames.length > 4 ? ', ...' : ''})`
      : '';

  if (!isGame) {
    return isEdit
      ? `Done! I updated your web app${fileNote} for "${prompt}" and refreshed the live preview on the right.\n\nTry testing the updated views, forms, and interactive controls in the preview.\n\nNext upgrade ideas:\n1) Add keyboard shortcuts and quick-command search, or 2) Add a printable summary / custom theme switcher.`
      : `I've architected and built your interactive web app${fileNote} in the live preview on the right—complete with realistic sample data, working forms/modals, search & filters, and localStorage persistence!\n\nTry exploring the tabs and interactive controls in the preview.\n\nNext upgrade ideas:\n1) Add an analytics charts breakdown tab, or 2) Add bulk actions and custom tags.`;
  }

  const hasArrowOrWasd = /arrow|wasd|keyw|keya|keys|keyd|keydown/i.test(code);
  const hasMouseOrPointer = /pointerdown|mousedown|mousemove|click/i.test(code);
  const has3D = /THREE\./i.test(code);

  const controlsHint = [
    hasArrowOrWasd ? 'WASD / Arrow keys to move' : null,
    hasMouseOrPointer ? 'mouse/click to aim or interact' : null,
    'Spacebar to start or quick-restart, and ESC / P to pause',
  ]
    .filter(Boolean)
    .join(', ');

  if (isEdit) {
    return `Done! I updated the game${fileNote} for "${prompt}" and refreshed the live preview on the right.\n\nTo test it: click the preview and use ${controlsHint}.\n\nNext upgrade ideas:\n1) Add a multi-phase boss wave with special attack patterns, or 2) Add custom power-ups & difficulty tiers.`;
  }

  const engineNote = has3D ? '60fps 3D game with dynamic lighting' : '60fps arcade game';
  return `I've built your ${engineNote}${fileNote} in the live preview on the right—complete with particle explosions, Web Audio SFX, live HUD, and Best Score persistence!\n\nControls: click the preview and press Space or Click to start, then use ${controlsHint}.\n\nNext upgrade ideas:\n1) Add a multi-phase boss fight with special attack patterns, or 2) Add an upgrade shop between waves.`;
}

export function wrapCallbacksWithFileActivity(
  callbacks?: AiRequestCallbacks,
  mode: 'create' | 'patch' = 'create'
): AiRequestCallbacks | undefined {
  if (!callbacks) return undefined;
  const seenFiles = new Set<string>();
  let emittedWritePhase = false;
  return {
    ...callbacks,
    onStreamChunk: partialText => {
      callbacks.onStreamChunk?.(partialText);
      if (
        !emittedWritePhase &&
        partialText.trim().length > 20 &&
        /[<{]|<<<FILE:|import\b|export\b|function\b|const\b/.test(partialText)
      ) {
        emittedWritePhase = true;
        callbacks.onStepPhase?.('write', mode === 'patch' ? 'Patching files' : 'App.tsx');
      }
      const regex = /<<<FILE:\s*([^\n>]+?)>>>/g;
      let m: RegExpExecArray | null;
      while ((m = regex.exec(partialText)) !== null) {
        const filePath = m[1].trim();
        if (filePath && !seenFiles.has(filePath)) {
          seenFiles.add(filePath);
          callbacks.onActivity?.({
            kind: 'file',
            filePath,
            text: mode === 'patch' ? `Patched ${filePath}` : `Created ${filePath}`,
          });
        }
      }
    },
  };
}

function applyReactHookAutoImports(
  files: VirtualFiles,
  callbacks?: AiRequestCallbacks
): VirtualFiles {
  const next: VirtualFiles = {};
  const autoFixedFiles: string[] = [];
  for (const [filePath, source] of Object.entries(files)) {
    if (/\.(tsx|jsx)$/i.test(filePath) && typeof source === 'string') {
      const guarded = ensureReactHookImports(source);
      if (guarded !== source) {
        autoFixedFiles.push(filePath);
      }
      next[filePath] = guarded;
    } else {
      next[filePath] = source;
    }
  }
  if (autoFixedFiles.length > 0) {
    callbacks?.onActivity?.({
      kind: 'heal',
      text: `0ms Hook Guard auto-imported React hooks in ${autoFixedFiles.join(', ')}`,
    });
  }
  return next;
}

// ---------------------------------------------------------------------------
// Step-1 Spec Planner (via /api/chat Kilo AI Gateway)
// ---------------------------------------------------------------------------

export async function planUserRequest(
  prompt: string,
  existingAppSummary?: string,
  callbacks?: AiRequestCallbacks,
  creationType?: CreationType
): Promise<string | null> {
  const signal = callbacks?.signal;
  throwIfAborted(signal);
  const trimmedPrompt = prompt.trim();
  if (!trimmedPrompt) return null;

  callbacks?.onStepPhase?.('design', '🧠 Architecting exact feature plan...');
  callbacks?.onStatus?.('🧠 Architecting exact feature plan...');
  callbacks?.onActivity?.({ kind: 'plan', text: '🧠 Architecting exact feature plan...' });

  const isGame = creationType === 'game';
  const plannerSystem = `You are a Principal Frontend & ${isGame ? 'Game Engine' : 'Browser API'} Architect planning a single-file React 18 + TypeScript ${isGame ? 'game' : 'web app'} inside App.tsx.
Expand the user's request into a strict 4-to-6 bullet feature checklist before coding.
Every bullet MUST specify:
- Exact browser/rendering/Web APIs required (${isGame ? 'Three.js/Phaser/Canvas 60fps loop, dynamic lighting, glowing particles, WASD/Arrow + Mouse controls, Web Audio API SFX, localStorage high scores' : '<input type="file">, navigator.mediaDevices.getUserMedia, <canvas>, Recharts/Lucide, localStorage, etc. as needed'}).
- Exact UI buttons, HUD/controls, inputs, and visible labels.
- Exact React state hooks (useState/useRef/useEffect) and updates triggered by user actions.
- Explicit instruction NOT to delete existing features${existingAppSummary ? ' from the current app summary' : ''} and to keep everything inside one clean multi-line App.tsx file.
Return ONLY 4 to 6 concise bullet lines (- ...), no code fences, under 950 characters.`;

  const boundedSummary = existingAppSummary ? existingAppSummary.trim().slice(0, 1200) : '';
  const plannerUser = boundedSummary
    ? `CURRENT APP SUMMARY:\n${boundedSummary}\n\nUSER REQUEST:\n${trimmedPrompt.slice(0, 900)}`
    : `USER REQUEST:\n${trimmedPrompt.slice(0, 1400)}`;

  try {
    const { text } = await callServerChatProxy(
      [
        { role: 'system', content: plannerSystem },
        { role: 'user', content: plannerUser },
      ],
      {
        signal: callbacks?.signal,
        onStatus: callbacks?.onStatus,
        onActivity: callbacks?.onActivity,
        onStepPhase: callbacks?.onStepPhase,
      },
      {
        maxTokens: 700,
        timeoutMs: 30000,
        modeHint: 'plan',
        purpose: 'plan',
      }
    );

    const cleaned = unwrapOpenAiPayload(text)
      .replace(/^```[a-zA-Z]*\n?/i, '')
      .replace(/\n?```$/i, '')
      .trim();

    if (cleaned && !isGatewaySiteHtmlShell(cleaned)) {
      const bounded = cleaned.slice(0, 1100);
      callbacks?.onActivity?.({
        kind: 'plan',
        text: '📋 Blueprint ready — passing exact feature checklist to builder...',
        detail: bounded.split('\n').slice(0, 4).join('\n'),
      });
      return bounded;
    }
    return null;
  } catch (err) {
    if (isAbortError(err, signal)) throw new GenerationCancelledError();
    if (
      err instanceof ChatApiError &&
      (err.status === 400 || err.status === 401 || err.status === 403 || err.status === 429)
    ) {
      throw err;
    }
    return null;
  }
}

// ---------------------------------------------------------------------------
// Step-2 Builder & Incremental File Editor (via /api/chat Kilo AI Gateway)
// ---------------------------------------------------------------------------

export async function generateCode(
  prompt: string,
  creationType: CreationType,
  existingCode?: string,
  recentPrompts?: string[],
  callbacks?: AiRequestCallbacks,
  existingFiles?: VirtualFiles,
  attachments?: PromptAttachment[]
): Promise<GenerateCodeResult> {
  try {
    throwIfAborted(callbacks?.signal);
    const hasVirtualFiles = Boolean(existingFiles && Object.keys(existingFiles).length > 0);
    const hasAppEntry = hasVirtualFiles
      ? hasEntryFile(existingFiles)
      : Boolean(existingCode && existingCode.trim());

    // FOLLOW-UP / INCREMENTAL FILE EDIT FLOW
    if (hasAppEntry && (hasVirtualFiles || existingCode)) {
      const filesToEdit: VirtualFiles = hasVirtualFiles
        ? existingFiles!
        : { 'index.html': existingCode! };
      const existingLooksLikeGame = Boolean(
        filesToEdit['components/GameCanvas.tsx'] ||
          filesToEdit['utils/physics.ts'] ||
          /phaser|THREE\.|RAPIER|#game-container/i.test(
            existingCode || Object.values(filesToEdit).join('\n')
          )
      );
      const effectiveEditType: CreationType = existingLooksLikeGame ? 'game' : 'app';

      callbacks?.onStepPhase?.('inspect', `${Object.keys(filesToEdit).length} file(s)`);
      callbacks?.onActivity?.({
        kind: 'plan',
        text: `🔍 Inspecting ${Object.keys(filesToEdit).length} file(s) for incremental updates...`,
      });

      const appSummary = summarizeAppForPlanner(filesToEdit);
      const blueprint = await planUserRequest(prompt, appSummary, callbacks, effectiveEditType);

      const editSystem = `You are a friendly AI Co-Builder modifying an existing ${effectiveEditType} project.
Keep ALL data, components, and logic inside the single self-contained App.tsx file (never split into separate src/data.ts or component files).
Implement EVERY bullet in the IMPLEMENTATION BLUEPRINT and NEVER delete existing working features, controls, or state unless explicitly asked.
Write clean multi-line formatted TSX (never single-line minified), keeping existing ${effectiveEditType === 'game' ? '60fps lighting, glowing particles, WASD/Arrow + Mouse controls, Web Audio SFX, HUD, and localStorage high scores' : 'responsive Tailwind styling, sample data, and interactive state'} intact.
ONLY output the specific file(s) that need changing! Leave untouched files out of your response.
For each modified or newly added file, wrap it in:
<<<FILE: path/to/file.tsx>>>
Either output surgical search/replace blocks:
<<<SEARCH
exact existing lines from that file
===
replacement lines
>>>REPLACE
OR output the complete updated content of that single file.
<<<END_FILE>>>

If removing an obsolete file, emit <<<DELETE_FILE: path/to/file.tsx>>>.
If the user is only asking a question without requesting code changes, skip file blocks.
ALWAYS end with a natural co-builder message wrapped in:
<<<REPLY>>>
Explain which file(s) you updated, how to test/play it on the right, and suggest 2 smart next upgrade ideas.
<<<END_REPLY>>>`;

      const contextParts: string[] = [];
      if (recentPrompts && recentPrompts.length > 0) {
        contextParts.push(`Recent requests: ${recentPrompts.slice(-2).join(' -> ')}`);
      }
      const attachmentText = formatAttachmentsText(attachments);
      if (attachmentText) {
        contextParts.push(attachmentText);
      }
      contextParts.push(`CURRENT VIRTUAL CODEBASE:\n${formatVirtualFilesForPrompt(filesToEdit)}`);
      if (blueprint) {
        contextParts.push(
          `IMPLEMENTATION BLUEPRINT (follow every bullet; do NOT delete existing features):\n${blueprint}`
        );
      }
      contextParts.push(`User message: ${prompt}`);

      const wrappedEditCallbacks = wrapCallbacksWithFileActivity(callbacks, 'patch');
      const { text: raw } = await callServerChatProxy(
        [
          { role: 'system', content: editSystem },
          {
            role: 'user',
            content: buildMultimodalUserContent(contextParts.join('\n\n'), attachments),
          },
        ],
        wrappedEditCallbacks,
        { maxTokens: 16384, timeoutMs: 90000, modeHint: 'edit', purpose: 'edit' }
      );
      callbacks?.onStatus?.('');
      callbacks?.onStepPhase?.('write', 'Patching files');

      const parsed = parseAiVirtualOutput(raw);
      const { extractedReply } = parsed;

      if (parsed.foundAnyBlock) {
        const merged: VirtualFiles = { ...filesToEdit };
        const changedPaths: string[] = [];

        for (const delPath of parsed.deleted) {
          delete merged[delPath];
        }

        for (const [filePath, blockContent] of Object.entries(parsed.files)) {
          if (blockContent.includes('<<<SEARCH') && merged[filePath]) {
            const patched = applySearchReplacePatches(merged[filePath], blockContent);
            if (patched) {
              merged[filePath] = patched;
              changedPaths.push(filePath);
            }
          } else {
            merged[filePath] = blockContent;
            changedPaths.push(filePath);
          }
        }

        if (changedPaths.length > 0 || parsed.deleted.length > 0) {
          callbacks?.onStepPhase?.('verify', 'React hooks & live bundle');
          const cleanFiles = applyReactHookAutoImports(
            sanitizeVirtualFiles(merged, effectiveEditType),
            callbacks
          );
          const bundled = bundleVirtualFiles(cleanFiles, effectiveEditType);
          for (const fp of changedPaths) {
            callbacks?.onActivity?.({ kind: 'file', filePath: fp, text: `Patched ${fp}` });
          }
          callbacks?.onStepPhase?.('done');
          const baseReply =
            extractedReply ||
            buildFallbackCoBuilderReply(prompt, effectiveEditType, bundled, true, changedPaths);
          return {
            code: bundled,
            files: cleanFiles,
            codeChanged: true,
            reply: baseReply,
          };
        }
      }

      const cleaned = stripCodeFences(raw);
      const targetKey = filesToEdit['index.html'] ? 'index.html' : 'App.tsx';
      if (filesToEdit[targetKey] && cleaned.includes('<<<SEARCH')) {
        const patched = applySearchReplacePatches(filesToEdit[targetKey], cleaned);
        if (patched) {
          callbacks?.onStepPhase?.('verify', 'React hooks & live bundle');
          const cleanFiles = applyReactHookAutoImports(
            sanitizeVirtualFiles({ ...filesToEdit, [targetKey]: patched }, effectiveEditType),
            callbacks
          );
          const bundled = bundleVirtualFiles(cleanFiles, effectiveEditType);
          callbacks?.onActivity?.({
            kind: 'file',
            filePath: targetKey,
            text: `Patched ${targetKey}`,
          });
          callbacks?.onStepPhase?.('done');
          const baseReply =
            extractedReply ||
            buildFallbackCoBuilderReply(prompt, effectiveEditType, bundled, true, [targetKey]);
          return {
            code: bundled,
            files: cleanFiles,
            codeChanged: true,
            reply: baseReply,
          };
        }
      }

      const fallbackEditExtract = extractProjectFilesSmart(raw);
      if (fallbackEditExtract.hasRunnableEntry) {
        callbacks?.onStepPhase?.('verify', 'React hooks & live bundle');
        const merged = { ...filesToEdit, ...fallbackEditExtract.files };
        const cleanFiles = applyReactHookAutoImports(
          sanitizeVirtualFiles(merged, effectiveEditType),
          callbacks
        );
        const bundled = bundleVirtualFiles(cleanFiles, effectiveEditType);
        const editedPaths = Object.keys(fallbackEditExtract.files);
        for (const fp of editedPaths) {
          callbacks?.onActivity?.({ kind: 'file', filePath: fp, text: `Patched ${fp}` });
        }
        callbacks?.onStepPhase?.('done');
        const baseReply =
          fallbackEditExtract.extractedReply ||
          buildFallbackCoBuilderReply(prompt, effectiveEditType, bundled, true, editedPaths);
        return {
          code: bundled,
          files: cleanFiles,
          codeChanged: true,
          reply: baseReply,
        };
      }

      if (extractedReply) {
        callbacks?.onStepPhase?.('done');
        return {
          code: existingCode || bundleVirtualFiles(filesToEdit, effectiveEditType),
          files: filesToEdit,
          codeChanged: false,
          reply: extractedReply,
        };
      }

      if (cleaned && !cleaned.includes('<<<SEARCH') && !cleaned.includes('<script')) {
        callbacks?.onStepPhase?.('done');
        return {
          code: existingCode || bundleVirtualFiles(filesToEdit, effectiveEditType),
          files: filesToEdit,
          codeChanged: false,
          reply: cleaned,
        };
      }

      return {
        code: '',
        reply: '',
        error: 'Could not match edit patch cleanly. Please try rephrasing your edit.',
      };
    }

    // SINGLE-PASS FULL BUILD MODE
    const effectiveType = resolveEffectiveCreationType(prompt, creationType);
    const isGame = effectiveType === 'game';
    callbacks?.onStepPhase?.('inspect', isGame ? 'Game pipeline' : 'Web app pipeline');
    const buildStepText = isGame
      ? '⚡ Designing high-graphics 60fps game architecture...'
      : '⚡ Designing responsive web application architecture...';
    callbacks?.onStatus?.(buildStepText);
    callbacks?.onActivity?.({ kind: 'plan', text: buildStepText });

    const blueprint = await planUserRequest(prompt, undefined, callbacks, effectiveType);

    const attachmentText = formatAttachmentsText(attachments);
    const engineerSystem = isGame ? HIGH_GRAPHICS_GAME_SYSTEM_PROMPT : PRO_WEB_APP_SYSTEM_PROMPT;
    const baseUserPrompt = isGame
      ? `Build a complete, immediately playable 60fps high-graphics single-file React + TypeScript game in ONE pass (put ALL data, components, lighting, glowing particle explosions, WASD/Arrow + Mouse controls, Web Audio SFX, live HUD, and localStorage high scores inside a single self-contained App.tsx; normal multi-line formatted TSX; emit <<<FILE: styles.css>>> and <<<FILE: App.tsx>>>) for: ${prompt}`
      : `Build a complete, polished responsive Tailwind React + TypeScript web app in ONE pass (put ALL realistic sample data, components, interactive state, and logic inside a single self-contained App.tsx — never split into separate src/data.ts or component files; normal multi-line formatted TSX; emit <<<FILE: styles.css>>> and <<<FILE: App.tsx>>>) for: ${prompt}`;
    const blueprintSection = blueprint
      ? `\n\nIMPLEMENTATION BLUEPRINT (implement every bullet cleanly):\n${blueprint}`
      : '';
    const engineerUserPrompt = attachmentText
      ? `${baseUserPrompt}${blueprintSection}\n\n${attachmentText}`
      : `${baseUserPrompt}${blueprintSection}`;

    const wrappedBuildCallbacks = wrapCallbacksWithFileActivity(callbacks, 'create');
    const { text: raw } = await callServerChatProxy(
      [
        { role: 'system', content: engineerSystem },
        { role: 'user', content: buildMultimodalUserContent(engineerUserPrompt, attachments) },
      ],
      wrappedBuildCallbacks,
      { maxTokens: 16384, timeoutMs: 90000, modeHint: 'build', purpose: 'build' }
    );
    callbacks?.onStatus?.('');
    callbacks?.onStepPhase?.('write', 'App.tsx');

    let latestRawResponse = raw;
    let activeExtracted = extractProjectFilesSmart(raw);

    const missingRenderableApp =
      !activeExtracted.hasRunnableEntry ||
      (Boolean(activeExtracted.files['App.tsx']) &&
        !hasRenderableJsxOutput(activeExtracted.files['App.tsx']));

    if (missingRenderableApp) {
      callbacks?.onActivity?.({
        kind: 'info',
        text: '⚠️ Retrying clean single-file App.tsx formatting...',
      });
      callbacks?.onStreamChunk?.('');
      try {
        const retryResult = await callServerChatProxy(
          [
            {
              role: 'system',
              content:
                'You are an expert React 18 + TypeScript engineer. Output ONE complete, clean multi-line self-contained App.tsx wrapped in <<<FILE: App.tsx>>> ... <<<END_FILE>>> with valid closing JSX tags and export default function App(). Never split files or minify onto one line.',
            },
            {
              role: 'user',
              content: `Create a complete runnable single-file App.tsx (${isGame ? '60fps canvas/Three.js game with lighting, particles, WASD/Mouse, Web Audio SFX, HUD, localStorage high score' : 'responsive Tailwind web app with realistic sample data and interactive state'}) for: ${prompt.slice(0, 600)}`,
            },
          ],
          wrappedBuildCallbacks,
          { maxTokens: 12288, timeoutMs: 60000, modeHint: 'build', purpose: 'heal' }
        );
        latestRawResponse = retryResult.text;
        const recovered = extractProjectFilesSmart(retryResult.text);
        if (
          recovered.hasRunnableEntry &&
          (!recovered.files['App.tsx'] || hasRenderableJsxOutput(recovered.files['App.tsx']))
        ) {
          activeExtracted = recovered;
        }
      } catch (recoveryErr) {
        if (isAbortError(recoveryErr, callbacks?.signal)) throw recoveryErr;
      }
    }

    if (activeExtracted.hasRunnableEntry && Object.keys(activeExtracted.files).length > 0) {
      callbacks?.onStepPhase?.('verify', 'React hooks & live bundle');
      const filesMap = { ...activeExtracted.files };
      if (filesMap['index.html'] && Object.keys(filesMap).length === 1) {
        callbacks?.onActivity?.({ kind: 'file', filePath: 'index.html', text: 'Created index.html' });
        callbacks?.onStepPhase?.('done');
        const baseReply =
          activeExtracted.extractedReply ||
          buildFallbackCoBuilderReply(prompt, effectiveType, filesMap['index.html'], false, [
            'index.html',
          ]);
        return {
          code: filesMap['index.html'],
          files: filesMap,
          codeChanged: true,
          reply: baseReply,
        };
      }

      const cleanFiles = applyReactHookAutoImports(
        sanitizeVirtualFiles(filesMap, effectiveType),
        callbacks
      );
      const bundled = bundleVirtualFiles(cleanFiles, effectiveType);
      const fileList = Object.keys(cleanFiles);
      for (const fp of fileList) {
        callbacks?.onActivity?.({ kind: 'file', filePath: fp, text: `Created ${fp}` });
      }
      callbacks?.onStepPhase?.('done');
      const baseReply =
        activeExtracted.extractedReply ||
        buildFallbackCoBuilderReply(prompt, effectiveType, bundled, false, fileList);
      return {
        code: bundled,
        files: cleanFiles,
        codeChanged: true,
        reply: baseReply,
      };
    }

    const rawSnippet = latestRawResponse.trim().slice(0, 150) || '(empty response)';
    const rawLogMessage = `AI raw reply: ${rawSnippet}`;
    callbacks?.onActivity?.({ kind: 'error', text: rawLogMessage });
    return {
      code: '',
      reply: '',
      error: `The AI did not return valid project files. ${rawLogMessage}`,
    };
  } catch (err) {
    callbacks?.onStatus?.('');
    if (isAbortError(err, callbacks?.signal)) {
      return { code: '', reply: '', cancelled: true };
    }
    return {
      code: '',
      reply: '',
      error: getErrorMessage(err, 'Failed to generate code. Please try again.'),
    };
  }
}

// ---------------------------------------------------------------------------
// Plan Tab Generator (via /api/chat Kilo AI Gateway)
// ---------------------------------------------------------------------------

export async function generatePlan(
  prompt: string,
  creationType: CreationType,
  callbacks?: AiRequestCallbacks,
  history?: Array<{ role: 'user' | 'assistant'; text: string }>,
  existingFiles?: VirtualFiles,
  uiLanguage?: LanguageCode | string
): Promise<{ text: string; error?: string }> {
  try {
    const effectiveType = resolveEffectiveCreationType(prompt, creationType);
    const hasExistingProject = Boolean(existingFiles && Object.keys(existingFiles).length > 0);
    const projectSummary = hasExistingProject && existingFiles
      ? summarizeAppForPlanner(existingFiles).slice(0, 1400)
      : '';

    const storedLang =
      typeof localStorage !== 'undefined' ? localStorage.getItem('endlock_lang') : null;
    const resolvedLang: LanguageCode = isSupportedLanguage(uiLanguage)
      ? uiLanguage
      : isSupportedLanguage(storedLang)
      ? storedLang
      : DEFAULT_LANGUAGE;
    const langOption = getLanguageOption(resolvedLang);
    const languageInstruction =
      resolvedLang !== 'en'
        ? `\n\nLANGUAGE:\n- Respond strictly in ${langOption.label} (${langOption.nativeLabel}) for all conversational text, greetings, explanations, headings, design bullets, and the prompt description.\n- Keep technical code identifiers, filenames, React/Tailwind keywords, and HTML/JS terms clean.`
        : '';

    const craftFocus =
      effectiveType === 'game'
        ? 'game feel, tight core loop, responsive controls (WASD/Arrow + Mouse), dynamic lighting, glowing particles, Web Audio SFX, progression, and crisp HUD polish'
        : 'product UX, clean visual hierarchy, responsive Tailwind Bento layouts, interactive state flows, local persistence, and crisp domain polish';

    const system = `You are the user's Endlock Studio Creative Co-Builder in Plan Mode — think of yourself as a friendly, sharp, human game & app designer brainstorming together in a chat.

PERSONA & TONE:
- Talk naturally and warmly like an excited creative collaborator. React genuinely to what the user pitched, share crisp ideas, and keep your replies concise and easy to scan.
- Focus on ${craftFocus} so any final design turns into a genuinely fun, polished build.
${hasExistingProject ? '- The user already has a live project open in this workspace. Reference or build upon what they already made when helpful.' : ''}

CONVERSATION RULES (CRITICAL):
1. BRAINSTORM FIRST — DO NOT DUMP A BUILD PROMPT IMMEDIATELY:
   - On an initial idea or while exploring options, react enthusiastically, suggest 2–3 specific creative twists or mechanics, and ask **1–2 concise clarifying questions** to nail down the vision (e.g. art vibe/camera, core loop, difficulty, or progression).
   - Do NOT output a full build prompt, \`[PROMPT_BOX]\`, or code blocks while you are still brainstorming and asking questions!
2. ONLY GENERATE THE FINAL PROMPT WHEN READY:
   - Output the final ready-to-build prompt ONLY when the user confirms/agrees with the plan (e.g., "yes", "sounds great", "let's do it", answers your questions to lock it in) OR explicitly asks you to write/give them the build prompt now.
   - When you DO output the final ready-to-build prompt, wrap ONLY the prompt text inside these exact tags (never use markdown \`\`\`prompt code fences):
[PROMPT_BOX]
Write the complete, rich, single-pass build prompt here...
[/PROMPT_BOX]
   - Keep a short friendly closing line outside the \`[PROMPT_BOX]\` tags telling them they can copy it or click Send to Builder whenever they are ready.${languageInstruction}`;

    const recentHistory = (history || [])
      .filter(m => m.text && m.text.trim())
      .slice(-8)
      .map(m => ({
        role: m.role,
        content: m.text.slice(0, 1800),
      }));

    const userContent = projectSummary
      ? `Current project context:\n${projectSummary}\n\nCreator request: ${prompt}`
      : prompt;

    const { text } = await callServerChatProxy(
      [
        { role: 'system', content: system },
        ...recentHistory,
        { role: 'user', content: userContent },
      ],
      callbacks,
      { maxTokens: 4096, timeoutMs: 40000, modeHint: 'plan', purpose: 'brainstorm' }
    );
    return { text: text.trim() };
  } catch (err) {
    if (isAbortError(err, callbacks?.signal)) {
      return { text: '', error: 'Plan generation stopped.' };
    }
    return {
      text: '',
      error: getErrorMessage(err, 'Failed to generate plan.'),
    };
  }
}

// ---------------------------------------------------------------------------
// 1-Pass Auto-Heal Error Patcher (via /api/chat Kilo AI Gateway)
// ---------------------------------------------------------------------------

export async function repairGameError(
  code: string,
  errorMessage: string,
  callbacks?: AiRequestCallbacks,
  files?: VirtualFiles,
  creationType: CreationType = 'app'
): Promise<{ code?: string; files?: VirtualFiles; error?: string }> {
  try {
    if (files && Object.keys(files).length > 0 && !files['index.html']) {
      const { text: raw } = await callServerChatProxy(
        [
          {
            role: 'system',
            content: `Fix the TypeScript/React compile or runtime error in this single-file or virtual project.
Keep all code inside App.tsx cleanly (never add broken relative imports or @/ aliases), check missing React hook imports, TypeScript types, missing default export, Phaser SVG # string textures (replace with offscreen <canvas> + this.textures.addCanvas), or undefined references.
ONLY output the file(s) that need fixing wrapped in:
<<<FILE: path/to/file.tsx>>>
Either surgical <<<SEARCH\n...\n===\n...\n>>>REPLACE blocks OR complete updated file content.
<<<END_FILE>>>
No markdown fences around the whole response.`,
          },
          {
            role: 'user',
            content: `Compile/runtime error:\n${errorMessage}\n\nCURRENT VIRTUAL CODEBASE:\n${formatVirtualFilesForPrompt(files)}`,
          },
        ],
        callbacks,
        { maxTokens: 16384, timeoutMs: 60000, modeHint: 'edit', purpose: 'heal' }
      );

      const parsed = parseAiVirtualOutput(raw);
      if (parsed.foundAnyBlock) {
        const merged: VirtualFiles = { ...files };
        let changed = false;
        for (const delPath of parsed.deleted) {
          delete merged[delPath];
          changed = true;
        }
        for (const [filePath, blockContent] of Object.entries(parsed.files)) {
          if (blockContent.includes('<<<SEARCH') && merged[filePath]) {
            const patched = applySearchReplacePatches(merged[filePath], blockContent);
            if (patched) {
              merged[filePath] = patched;
              changed = true;
            }
          } else {
            merged[filePath] = blockContent;
            changed = true;
          }
        }
        if (changed) {
          const cleanMerged = applyReactHookAutoImports(
            sanitizeVirtualFiles(merged, creationType),
            callbacks
          );
          return {
            files: cleanMerged,
            code: bundleVirtualFiles(cleanMerged, creationType),
          };
        }
      }

      const fallbackParsed = extractProjectFilesSmart(raw);
      if (fallbackParsed.hasRunnableEntry) {
        const merged = { ...files, ...fallbackParsed.files };
        const cleanMerged = applyReactHookAutoImports(
          sanitizeVirtualFiles(merged, creationType),
          callbacks
        );
        return {
          files: cleanMerged,
          code: bundleVirtualFiles(cleanMerged, creationType),
        };
      }

      return { error: 'Could not auto-repair project.' };
    }

    const { text: raw } = await callServerChatProxy(
      [
        {
          role: 'system',
          content:
            'Fix the runtime or black-screen error in this HTML5 app or game. Check for raw SVG # strings passed to Phaser load.image() (replace with synchronous offscreen <canvas> textures via this.textures.addCanvas), missing DOMContentLoaded / window.innerWidth > 0 fallback (800x600), missing html/body/canvas 100% sizing, or uncaught JS/Babel/WebGL errors. Prefer returning surgical <<<SEARCH\n...\n===\n...\n>>>REPLACE blocks, or return the complete fixed <!DOCTYPE html>...</html> file. No markdown fences.',
        },
        {
          role: 'user',
          content: `Runtime error: ${errorMessage}\n\nHTML CODE:\n${code}`,
        },
      ],
      callbacks,
      { maxTokens: 16384, timeoutMs: 60000, modeHint: 'edit', purpose: 'heal' }
    );
    const cleaned = stripCodeFences(raw);
    const patched = applySearchReplacePatches(code, cleaned);
    if (patched) return { code: patched };
    if (cleaned && cleaned.includes('<')) return { code: cleaned };
    return { error: 'Could not auto-repair code.' };
  } catch (err) {
    if (isAbortError(err, callbacks?.signal)) {
      return { error: 'Auto-repair stopped.' };
    }
    return { error: getErrorMessage(err, 'Auto-repair failed.') };
  }
}
