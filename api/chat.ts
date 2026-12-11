import type { IncomingMessage, ServerResponse } from 'node:http';

// ---------------------------------------------------------------------------
// Serverless + Express Proxy for Kilo AI Gateway (/api/chat)
// - Validates x-user-email
// - Rotates server-to-server across free Kilo models without browser CORS
// - Forwards upstream HTTP status (including 429) cleanly without a 25/day cap
// ---------------------------------------------------------------------------

const KILO_GATEWAY_URL = 'https://api.kilo.ai/api/gateway/chat/completions';

const KILO_MODELS = [
  'kilo-auto/free',
  'qwen/qwen3-coder:free',
  'google/gemma-4-26b-a4b-it:free',
] as const;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

interface IncomingChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: unknown;
}

interface ChatRequestBody {
  messages?: unknown;
  max_tokens?: unknown;
  stream?: unknown;
  purpose?: unknown;
}

interface ReqLike extends IncomingMessage {
  body?: ChatRequestBody;
}

interface ResLike extends ServerResponse {
  status?: (code: number) => ResLike;
  json?: (payload: unknown) => void;
}

function sendJson(res: ResLike, statusCode: number, payload: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (typeof res.json === 'function' && typeof res.status === 'function') {
    const statusRes = res.status(statusCode);
    if (typeof statusRes?.json === 'function') {
      statusRes.json(payload);
      return;
    }
  }
  res.end(JSON.stringify(payload));
}

function extractHeaderValue(req: ReqLike, name: string): string {
  const raw = req.headers?.[name.toLowerCase()];
  if (Array.isArray(raw)) return (raw[0] || '').trim();
  return typeof raw === 'string' ? raw.trim() : '';
}

async function readJsonBody(req: ReqLike): Promise<ChatRequestBody> {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  const maxBytes = 10 * 1024 * 1024;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > maxBytes) {
      throw new Error('Request payload too large');
    }
    chunks.push(buf);
  }
  const rawText = Buffer.concat(chunks).toString('utf8').trim();
  if (!rawText) return {};
  return JSON.parse(rawText) as ChatRequestBody;
}

function isValidMessagesArray(raw: unknown): raw is IncomingChatMessage[] {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 50) return false;
  return raw.every(item => {
    if (!item || typeof item !== 'object') return false;
    const msg = item as { role?: unknown; content?: unknown };
    if (msg.role !== 'system' && msg.role !== 'user' && msg.role !== 'assistant') {
      return false;
    }
    return typeof msg.content === 'string' || Array.isArray(msg.content);
  });
}

function flattenMultimodalMessages(messages: IncomingChatMessage[]): Array<{
  role: 'system' | 'user' | 'assistant';
  content: string;
}> {
  return messages.map(m => {
    if (typeof m.content === 'string') {
      return { role: m.role, content: m.content };
    }
    if (Array.isArray(m.content)) {
      const text = m.content
        .map(part => {
          if (part && typeof part === 'object' && 'type' in part) {
            const p = part as { type?: unknown; text?: unknown };
            if (p.type === 'text' && typeof p.text === 'string') return p.text;
          }
          return '[Attached reference image]';
        })
        .join('\n');
      return { role: m.role, content: text };
    }
    return { role: m.role, content: '' };
  });
}

function hasImageContent(messages: IncomingChatMessage[]): boolean {
  return messages.some(
    m =>
      Array.isArray(m.content) &&
      m.content.some(
        part =>
          part &&
          typeof part === 'object' &&
          (part as { type?: unknown }).type === 'image_url'
      )
  );
}

function extractAssistantContentFromPayload(
  rawText: string,
  contentType: string
): { content: string; id?: string; finishReason?: string } {
  const trimmed = rawText.trim();
  if (!trimmed) return { content: '' };

  if (contentType.includes('text/event-stream') || trimmed.startsWith('data:')) {
    let accumulated = '';
    let id: string | undefined;
    let finishReason: string | undefined;
    const frames = trimmed.split(/\r?\n|(?=data:\s*\{)/);
    for (const line of frames) {
      const t = line.trim();
      if (!t.startsWith('data:')) continue;
      const dataStr = t.slice(5).trim();
      if (!dataStr || dataStr === '[DONE]') continue;
      try {
        const chunk = JSON.parse(dataStr) as {
          id?: string;
          choices?: Array<{
            finish_reason?: string | null;
            delta?: { content?: string; text?: string };
            message?: { content?: unknown };
            text?: string;
          }>;
        };
        if (chunk.id) id = chunk.id;
        const c0 = chunk.choices?.[0];
        if (c0?.finish_reason) finishReason = c0.finish_reason;
        const deltaText =
          c0?.delta?.content ??
          c0?.delta?.text ??
          (typeof c0?.message?.content === 'string' ? c0.message.content : '') ??
          c0?.text ??
          '';
        if (deltaText) accumulated += deltaText;
      } catch {
        // ignore partial SSE frame
      }
    }
    return { content: accumulated.trim(), id, finishReason };
  }

  try {
    const parsed = JSON.parse(trimmed) as {
      id?: string;
      choices?: Array<{
        finish_reason?: string | null;
        message?: { content?: unknown };
        text?: unknown;
      }>;
      content?: unknown;
      text?: unknown;
      response?: unknown;
      output?: unknown;
    };
    const choice0 = parsed.choices?.[0];
    let rawContent = choice0?.message?.content;
    if (Array.isArray(rawContent)) {
      rawContent = rawContent
        .map(part => {
          if (typeof part === 'string') return part;
          if (part && typeof part === 'object' && 'text' in part) {
            const txt = (part as { text?: unknown }).text;
            return typeof txt === 'string' ? txt : '';
          }
          return '';
        })
        .join('');
    }
    const content =
      (typeof rawContent === 'string' && rawContent.trim()) ||
      (typeof choice0?.text === 'string' && choice0.text.trim()) ||
      (typeof parsed.content === 'string' && parsed.content.trim()) ||
      (typeof parsed.text === 'string' && parsed.text.trim()) ||
      (typeof parsed.response === 'string' && parsed.response.trim()) ||
      (typeof parsed.output === 'string' && parsed.output.trim()) ||
      '';
    return {
      content,
      id: typeof parsed.id === 'string' ? parsed.id : undefined,
      finishReason:
        typeof choice0?.finish_reason === 'string' ? choice0.finish_reason : undefined,
    };
  } catch {
    return { content: '' };
  }
}

export default async function handler(req: ReqLike, res: ResLike): Promise<void> {
  const method = (req.method || 'GET').toUpperCase();
  if (method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-user-email');
    res.end();
    return;
  }

  const rawEmail = extractHeaderValue(req, 'x-user-email').toLowerCase();

  if (!rawEmail || rawEmail.length > 254 || !EMAIL_REGEX.test(rawEmail)) {
    sendJson(res, 400, {
      error: 'Please unlock with a valid email address before using AI builds.',
    });
    return;
  }

  if (method === 'GET') {
    sendJson(res, 200, { email: rawEmail, ok: true });
    return;
  }

  if (method !== 'POST') {
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  let body: ChatRequestBody;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid JSON request body';
    sendJson(res, 400, { error: msg });
    return;
  }

  if (!isValidMessagesArray(body.messages)) {
    sendJson(res, 400, { error: 'Request body must include a valid non-empty messages array.' });
    return;
  }

  const messages = body.messages;

  const rawMaxTokens =
    typeof body.max_tokens === 'number' && Number.isFinite(body.max_tokens)
      ? Math.floor(body.max_tokens)
      : 16384;
  const maxTokens = Math.max(128, Math.min(32768, rawMaxTokens));

  const abortController = new AbortController();
  const onClientClose = () => {
    abortController.abort();
  };
  req.on('close', onClientClose);

  let lastErrorStatus = 502;
  let lastErrorMessage = 'All Kilo AI Gateway models are temporarily unavailable.';

  try {
    for (const model of KILO_MODELS) {
      if (abortController.signal.aborted) break;

      const sendUpstream = (msgPayload: unknown, includeReasoningHint: boolean) =>
        fetch(KILO_GATEWAY_URL, {
          method: 'POST',
          signal: abortController.signal,
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer anonymous',
          },
          body: JSON.stringify({
            model,
            messages: msgPayload,
            max_tokens: maxTokens,
            stream: false,
            ...(includeReasoningHint && model === 'kilo-auto/free'
              ? { reasoning: { effort: 'low' } }
              : {}),
          }),
        });

      let upstreamRes = await sendUpstream(messages, true);

      if (upstreamRes.status === 400 || upstreamRes.status === 422) {
        upstreamRes = await sendUpstream(
          hasImageContent(messages) ? flattenMultimodalMessages(messages) : messages,
          false
        );
      }

      if (!upstreamRes.ok) {
        lastErrorStatus = upstreamRes.status || 502;
        let detail = '';
        try {
          const rawErr = (await upstreamRes.text()).trim();
          if (rawErr) {
            try {
              const parsed = JSON.parse(rawErr) as {
                error?: string | { message?: string };
                message?: string;
              };
              if (typeof parsed.error === 'string') detail = parsed.error.trim();
              else if (parsed.error && typeof parsed.error === 'object' && typeof parsed.error.message === 'string') {
                detail = parsed.error.message.trim();
              } else if (typeof parsed.message === 'string') detail = parsed.message.trim();
            } catch {
              if (!/^\s*(?:<!DOCTYPE|<html)/i.test(rawErr)) {
                detail = rawErr.slice(0, 180).replace(/\s+/g, ' ').trim();
              }
            }
          }
        } catch {
          // ignore body read error
        }
        lastErrorMessage = detail
          ? `${model} returned HTTP ${upstreamRes.status}: ${detail}`
          : `${model} returned HTTP ${upstreamRes.status}`;
        continue;
      }

      const contentType = (upstreamRes.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/html')) {
        lastErrorStatus = 502;
        lastErrorMessage = `${model} returned unexpected HTML instead of API completion.`;
        continue;
      }

      const payloadText = await upstreamRes.text();
      if (!payloadText.trim() || /^\s*(?:<!DOCTYPE\s+html|<html)/i.test(payloadText)) {
        lastErrorStatus = 502;
        lastErrorMessage = `${model} returned an empty or invalid response.`;
        continue;
      }

      const extracted = extractAssistantContentFromPayload(payloadText, contentType);
      if (!extracted.content) {
        lastErrorStatus = 502;
        lastErrorMessage = `${model} returned empty assistant content.`;
        continue;
      }

      res.setHeader('X-Kilo-Model', model);
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      sendJson(res, 200, {
        id: extracted.id || `chatcmpl-${Date.now()}`,
        object: 'chat.completion',
        model,
        choices: [
          {
            index: 0,
            message: {
              role: 'assistant',
              content: extracted.content,
            },
            finish_reason: extracted.finishReason || 'stop',
          },
        ],
      });
      return;
    }

    sendJson(res, lastErrorStatus >= 400 && lastErrorStatus < 600 ? lastErrorStatus : 502, {
      error: lastErrorMessage,
    });
  } catch (err) {
    if (abortController.signal.aborted) {
      if (!res.writableEnded) res.end();
      return;
    }
    const message = err instanceof Error ? err.message : 'Upstream Kilo AI Gateway error';
    if (!res.headersSent) {
      sendJson(res, 502, { error: message });
    } else if (!res.writableEnded) {
      res.end();
    }
  } finally {
    req.off('close', onClientClose);
  }
}
