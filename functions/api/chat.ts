// ---------------------------------------------------------------------------
// Cloudflare Worker + Assets Handler for Kilo AI Gateway (/api/chat)
// - Intercepts /api/chat with identical Kilo AI Gateway routing as api/chat.ts
// - Validates x-user-email
// - Rotates across free Kilo models without browser CORS
// - Falls back to env.ASSETS.fetch(request) for all static site & SPA routes
// ---------------------------------------------------------------------------

const KILO_GATEWAY_URL = 'https://api.kilo.ai/api/gateway/chat/completions';

const KILO_MODELS = [
  'kilo-auto/free',
  'qwen/qwen3-coder:free',
  'google/gemma-4-26b-a4b-it:free',
] as const;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_BODY_BYTES = 10 * 1024 * 1024;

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

export interface Env {
  ASSETS?: {
    fetch: (request: Request) => Promise<Response>;
  };
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, x-user-email',
  'Access-Control-Max-Age': '86400',
};

function jsonResponse(
  status: number,
  payload: unknown,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

function parseUpstreamErrorDetail(rawText: string): string {
  const trimmed = rawText.trim();
  if (!trimmed) return '';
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
    if (!/^\s*(?:<!DOCTYPE|<html)/i.test(trimmed) && !/<body[\s>]/i.test(trimmed)) {
      return trimmed.slice(0, 180).replace(/\s+/g, ' ').trim();
    }
  }
  return '';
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

  if (
    contentType.includes('text/event-stream') ||
    trimmed.startsWith('data:')
  ) {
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

async function handleApiChat(request: Request): Promise<Response> {
  const method = request.method.toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: CORS_HEADERS,
    });
  }

  const rawEmail = (request.headers.get('x-user-email') || '').trim().toLowerCase();

  if (!rawEmail || rawEmail.length > 254 || !EMAIL_REGEX.test(rawEmail)) {
    return jsonResponse(400, {
      error: 'Please unlock with a valid email address before using AI builds.',
    });
  }

  if (method === 'GET') {
    return jsonResponse(200, { email: rawEmail, ok: true });
  }

  if (method !== 'POST') {
    return jsonResponse(
      405,
      { error: 'Method not allowed' },
      { Allow: 'GET, POST, OPTIONS' }
    );
  }

  let body: ChatRequestBody;
  try {
    const contentLengthHeader = request.headers.get('content-length');
    if (contentLengthHeader) {
      const len = Number.parseInt(contentLengthHeader, 10);
      if (Number.isFinite(len) && len > MAX_BODY_BYTES) {
        return jsonResponse(400, { error: 'Request payload too large' });
      }
    }
    const rawText = (await request.text()).trim();
    if (rawText.length > MAX_BODY_BYTES) {
      return jsonResponse(400, { error: 'Request payload too large' });
    }
    body = rawText ? (JSON.parse(rawText) as ChatRequestBody) : {};
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid JSON request body';
    return jsonResponse(400, { error: msg });
  }

  if (!isValidMessagesArray(body.messages)) {
    return jsonResponse(400, {
      error: 'Request body must include a valid non-empty messages array.',
    });
  }

  const messages = body.messages;
  const rawMaxTokens =
    typeof body.max_tokens === 'number' && Number.isFinite(body.max_tokens)
      ? Math.floor(body.max_tokens)
      : 16384;
  const maxTokens = Math.max(128, Math.min(32768, rawMaxTokens));

  let lastErrorStatus = 502;
  let lastErrorMessage = 'All Kilo AI Gateway models are temporarily unavailable.';

  try {
    for (const model of KILO_MODELS) {
      if (request.signal.aborted) break;

      const sendUpstream = (msgPayload: unknown, includeReasoningHint: boolean) =>
        fetch(KILO_GATEWAY_URL, {
          method: 'POST',
          signal: request.signal,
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
          detail = parseUpstreamErrorDetail(await upstreamRes.text());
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

      return jsonResponse(
        200,
        {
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
        },
        {
          'X-Kilo-Model': model,
          'Cache-Control': 'no-cache, no-transform',
        }
      );
    }

    return jsonResponse(
      lastErrorStatus >= 400 && lastErrorStatus < 600 ? lastErrorStatus : 502,
      { error: lastErrorMessage }
    );
  } catch (err) {
    if (request.signal.aborted) {
      return new Response(null, { status: 499, headers: CORS_HEADERS });
    }
    const message = err instanceof Error ? err.message : 'Upstream Kilo AI Gateway error';
    return jsonResponse(502, { error: message });
  }
}

function isApiChatRoute(pathname: string): boolean {
  return (
    pathname === '/api/chat' ||
    pathname.startsWith('/api/chat/') ||
    pathname === '/api/completions' ||
    /^\/api\/.*chat/i.test(pathname)
  );
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (isApiChatRoute(url.pathname)) {
      return handleApiChat(request);
    }

    if (url.pathname.startsWith('/api/')) {
      if (request.method.toUpperCase() === 'OPTIONS') {
        return new Response(null, { status: 204, headers: CORS_HEADERS });
      }
      return jsonResponse(404, { error: `API route not found: ${url.pathname}` });
    }

    if (env?.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Not found', { status: 404 });
  },
};
