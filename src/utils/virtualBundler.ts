import type { CreationType, VirtualFiles } from '@/types';
import { ENGINE_HELPERS_SOURCE } from '@/utils/engineHelpersTemplate';

export function normalizeVirtualPath(path: string): string {
  return path.trim().replace(/^\.\//, '').replace(/^\/+/, '');
}

export function stripDelimiterArtifacts(text: string): string {
  return text
    .replace(/^[ \t]*<{2,}\s*(?:END(?:_FILE|_REPLY)?|\/FILE|\/REPLY|REPLY|FILE:[^\r\n>]*)\s*>{2,}[ \t]*\r?\n?/gim, '')
    .replace(/<{2,}\s*>{2,}/g, '')
    .trim();
}

export function stripStyleTagsFromCss(css: string): string {
  return stripDelimiterArtifacts(css)
    .replace(/^\s*```(?:css)?\s*\n?/i, '')
    .replace(/\n?```\s*$/i, '')
    .replace(/<\/?style[^>]*>/gi, '')
    .trim();
}

export interface ParsedAiVirtualOutput {
  files: VirtualFiles;
  deleted: string[];
  foundFiles: boolean;
  foundAnyBlock: boolean;
  extractedReply: string | null;
}

const RESERVED_TAG_NAMES = new Set([
  'REPLY',
  'END_REPLY',
  'END',
  'END_FILE',
  'SEARCH',
  'REPLACE',
]);

function inferFilePathFromCodeBlock(
  lang: string,
  hint: string,
  body: string,
  usedPaths: Set<string>,
  hasOtherCodeFiles: boolean
): string {
  const cleanHint = normalizeVirtualPath(
    hint
      .replace(/^\/\/\s*/, '')
      .replace(/^\/\*\s*/, '')
      .replace(/\*\/\s*$/, '')
      .replace(/^#+\s*/, '')
      .replace(/^file:\s*/i, '')
      .replace(/[*`"'<>]/g, '')
      .trim()
  );

  if (cleanHint && /\.(tsx?|jsx?|css|html?|json|md|txt)$/i.test(cleanHint)) {
    return cleanHint;
  }

  const lowerLang = lang.toLowerCase();
  if (lowerLang === 'css') {
    return usedPaths.has('styles.css') ? 'index.css' : 'styles.css';
  }
  if ((lowerLang === 'html' || lowerLang === 'htm') && !hasOtherCodeFiles) {
    return 'index.html';
  }
  if (lowerLang === 'json') {
    return 'data.json';
  }
  if (lowerLang === 'tsx' || lowerLang === 'jsx' || lowerLang === 'ts' || lowerLang === 'js' || lowerLang === 'typescript' || lowerLang === 'javascript') {
    const isTsx = lowerLang === 'tsx' || lowerLang === 'jsx' || /<[A-Za-z]/.test(body);
    const ext = isTsx ? 'tsx' : 'ts';
    if (
      !usedPaths.has('App.tsx') &&
      (/\bexport\s+default\s+(?:async\s+)?function\s+App\b/.test(body) ||
        /\bfunction\s+App\b/.test(body) ||
        /\bconst\s+App\b/.test(body))
    ) {
      return 'App.tsx';
    }
    const compMatch = body.match(/\bexport\s+(?:default\s+)?(?:function|const|class)\s+([A-Z][A-Za-z0-9_]*)/);
    if (compMatch && compMatch[1] !== 'App') {
      const candidate = `components/${compMatch[1]}.${ext}`;
      if (!usedPaths.has(candidate)) return candidate;
    }
    if (!usedPaths.has('App.tsx') && isTsx) {
      return 'App.tsx';
    }
    let idx = 1;
    while (usedPaths.has(`utils/module${idx}.${ext}`)) idx++;
    return `utils/module${idx}.${ext}`;
  }

  return '';
}

export function parseAiVirtualOutput(raw: string): ParsedAiVirtualOutput {
  const files: VirtualFiles = {};
  const deleted: string[] = [];
  let foundFiles = false;
  let foundAnyBlock = false;
  let working = raw;
  let extractedReply: string | null = null;

  // 1. Extract explicit <<REPLY>> / <<<REPLY>>> ... <<END_REPLY>> / <<<END>>> block
  const replyRegex = /<{2,}\s*REPLY\s*>{2,}\s*([\s\S]*?)<{2,}\s*(?:END_?REPLY|END|\/REPLY)\s*>{2,}/i;
  const replyMatch = working.match(replyRegex);
  if (replyMatch) {
    extractedReply = replyMatch[1].trim();
    working = working.replace(replyMatch[0], '\n').trim();
  }

  // 2. Parse deleted file markers (<<DELETE_FILE: ...>> or <<<DELETE_FILE: ...>>>)
  const delRegex = /<{2,}\s*DELETE_FILE:\s*([^\r\n>]+?)\s*>{2,}/gi;
  let delMatch: RegExpExecArray | null;
  while ((delMatch = delRegex.exec(working)) !== null) {
    const filePath = normalizeVirtualPath(delMatch[1]);
    if (filePath) {
      deleted.push(filePath);
      foundAnyBlock = true;
    }
  }
  working = working.replace(delRegex, '\n');

  // 3. Parse delimited file blocks supporting:
  //    - <<<FILE: path>>> ... <<<END_FILE>>>
  //    - <<<FILE: path>>> ... <<<END>>>
  //    - <<FILE: path>> ... <<END>> / <<END_FILE>>
  //    - <<path.tsx>> ... <<END>>
  //    - Even unclosed blocks terminated by next file header or EOF
  const headerRegex =
    /(?:^|\n)[ \t]*<{2,}\s*(?:FILE:\s*)?([^\r\n<>]+?)\s*>{2,}[ \t]*(?:\r?\n|$)/gi;
  const headers: Array<{ path: string; headerStart: number; bodyStart: number }> = [];
  let hMatch: RegExpExecArray | null;
  while ((hMatch = headerRegex.exec(working)) !== null) {
    const candidate = hMatch[1].trim();
    const upper = candidate.toUpperCase();
    if (RESERVED_TAG_NAMES.has(upper) || upper.startsWith('/')) continue;
    // Must look like a filename/path or explicitly prefixed with FILE:
    const isExplicitFile = /<{2,}\s*FILE:/i.test(hMatch[0]);
    if (!isExplicitFile && !/\.[a-zA-Z0-9]{1,8}$/.test(candidate)) continue;
    const normalized = normalizeVirtualPath(candidate);
    if (!normalized) continue;
    headers.push({
      path: normalized,
      headerStart: hMatch.index,
      bodyStart: hMatch.index + hMatch[0].length,
    });
  }

  if (headers.length > 0) {
    const proseParts: string[] = [];
    if (headers[0].headerStart > 0) {
      const lead = stripDelimiterArtifacts(working.slice(0, headers[0].headerStart)).trim();
      if (lead) proseParts.push(lead);
    }

    for (let i = 0; i < headers.length; i++) {
      const current = headers[i];
      const nextBoundary = i + 1 < headers.length ? headers[i + 1].headerStart : working.length;
      let segment = working.slice(current.bodyStart, nextBoundary);

      // Trim explicit closing delimiter inside this segment and keep any trailing prose
      const endMarkerMatch = segment.match(
        /\r?\n?[ \t]*<{2,}\s*(?:END_?FILE|END|\/FILE)\s*>{2,}[ \t]*(?:\r?\n|$)/i
      );
      if (endMarkerMatch && endMarkerMatch.index !== undefined) {
        const afterEnd = stripDelimiterArtifacts(
          segment.slice(endMarkerMatch.index + endMarkerMatch[0].length)
        ).trim();
        if (afterEnd) proseParts.push(afterEnd);
        segment = segment.slice(0, endMarkerMatch.index);
      }

      let body = segment.trim();
      const fenceMatch = body.match(/^```(?:[a-zA-Z0-9_-]+)?\s*\n([\s\S]*?)```$/);
      if (fenceMatch) body = fenceMatch[1].trim();
      body = stripDelimiterArtifacts(body);

      if (/\.css$/i.test(current.path)) {
        body = stripStyleTagsFromCss(body);
      }

      if (body || current.path) {
        files[current.path] = body;
        foundFiles = true;
        foundAnyBlock = true;
      }
    }

    if (!extractedReply && proseParts.length > 0) {
      const combinedProse = proseParts.join('\n\n').trim();
      if (combinedProse && combinedProse.length <= 2000) {
        extractedReply = combinedProse;
      }
    }

    return { files, deleted, foundFiles, foundAnyBlock, extractedReply };
  }

  // 4. Fallback: Extract standard markdown code blocks (```tsx, ```css, ```ts, ```html)
  //    separated from conversational prose!
  const codeBlockRegex = /```([a-zA-Z0-9_-]*)(?:[ \t]+([^\r\n`]+))?\s*\n([\s\S]*?)```/g;
  const codeBlocks: Array<{
    lang: string;
    inlineHint: string;
    precedingText: string;
    body: string;
    start: number;
    end: number;
  }> = [];
  let cbMatch: RegExpExecArray | null;
  let lastEnd = 0;

  while ((cbMatch = codeBlockRegex.exec(working)) !== null) {
    const precedingText = working.slice(lastEnd, cbMatch.index);
    codeBlocks.push({
      lang: cbMatch[1] || '',
      inlineHint: cbMatch[2] || '',
      precedingText,
      body: cbMatch[3].trim(),
      start: cbMatch.index,
      end: cbMatch.index + cbMatch[0].length,
    });
    lastEnd = cbMatch.index + cbMatch[0].length;
  }

  if (codeBlocks.length > 0) {
    const hasReactOrTsBlocks = codeBlocks.some(b =>
      /^(tsx|jsx|ts|js|typescript|javascript|css)$/i.test(b.lang)
    );
    const usedPaths = new Set<string>();
    const proseChunks: string[] = [];

    for (const block of codeBlocks) {
      const cleanedPreceding = stripDelimiterArtifacts(block.precedingText).trim();
      const lines = cleanedPreceding.split('\n');
      const lastLine = lines[lines.length - 1]?.trim() || '';
      const firstBodyLine = block.body.split('\n')[0]?.trim() || '';
      const firstLineHint = /^(\/\/|\/\*)/.test(firstBodyLine) ? firstBodyLine : '';
      const headerHint = /\.(tsx?|jsx?|css|html?|json)\b/i.test(lastLine) ? lastLine : '';
      const hint = block.inlineHint || firstLineHint || headerHint;

      const resolvedPath = inferFilePathFromCodeBlock(
        block.lang,
        hint,
        block.body,
        usedPaths,
        hasReactOrTsBlocks
      );

      if (resolvedPath) {
        usedPaths.add(resolvedPath);
        const body = /\.css$/i.test(resolvedPath)
          ? stripStyleTagsFromCss(block.body)
          : stripDelimiterArtifacts(block.body);
        files[resolvedPath] = body;
        foundFiles = true;
        foundAnyBlock = true;
      }

      // Collect non-header prose for conversational reply
      const proseText = headerHint
        ? lines.slice(0, -1).join('\n').trim()
        : cleanedPreceding;
      if (proseText) proseChunks.push(proseText);
    }

    const trailingProse = stripDelimiterArtifacts(working.slice(lastEnd)).trim();
    if (trailingProse) proseChunks.push(trailingProse);

    if (!extractedReply && proseChunks.length > 0) {
      const combinedProse = proseChunks.join('\n\n').trim();
      if (combinedProse && combinedProse.length <= 2000) {
        extractedReply = combinedProse;
      }
    }
  }

  return { files, deleted, foundFiles, foundAnyBlock, extractedReply };
}

function extractLeadingStrayCssFromTsx(source: string): { cleanTsx: string; extractedCss: string } {
  // Check if raw CSS (@import url(...) or :root { ... } / * { ... }) leaked before JS/TS code
  const trimmed = source.trimStart();
  if (!/^(@import\s+url\(|:root\s*\{|\*\s*\{|(?:html|body)\s*\{)/i.test(trimmed)) {
    return { cleanTsx: source, extractedCss: '' };
  }

  const firstCodeMatch = trimmed.match(
    /^(?:import\s+|export\s+|type\s+|interface\s+|declare\s+|const\s+|let\s+|var\s+|function\s+|class\s+|\/\/|\/\*)/m
  );
  if (!firstCodeMatch || firstCodeMatch.index === undefined || firstCodeMatch.index === 0) {
    return { cleanTsx: source, extractedCss: '' };
  }

  const candidateCss = trimmed.slice(0, firstCodeMatch.index).trim();
  const restCode = trimmed.slice(firstCodeMatch.index);
  if (/[{}]/.test(candidateCss) || /@import\s+url\(/i.test(candidateCss)) {
    return {
      cleanTsx: restCode,
      extractedCss: stripStyleTagsFromCss(candidateCss),
    };
  }
  return { cleanTsx: source, extractedCss: '' };
}

function moveBodyCssTextToStyleTag(segment: string): { cleanedSegment: string; movedCss: string[] } {
  const movedCss: string[] = [];
  // Match raw CSS blocks sitting in plain HTML text (outside tags): e.g. `@import url(...); :root { ... } ...`
  const strayCssRegex =
    /(?:@import\s+url\([^)]+\)\s*;?\s*)?(?:(?::root|\*|html|body|#[a-zA-Z0-9_-]+|\.[a-zA-Z0-9_-]+|@keyframes\s+[a-zA-Z0-9_-]+|@media\s+[^{]+)\s*\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}\s*)+/gi;

  const cleanedSegment = segment.replace(strayCssRegex, (matched) => {
    // Guard against touching legitimate prose: require CSS property syntax (`prop: val;`) or `@import url(`
    if (/@import\s+url\(/i.test(matched) || /[a-z-]+\s*:\s*[^;{}]+;/i.test(matched)) {
      movedCss.push(matched.trim());
      return '\n';
    }
    return matched;
  });

  return { cleanedSegment, movedCss };
}

export function sanitizeHtmlPreview(rawHtml: string): string {
  let html = stripDelimiterArtifacts(rawHtml);
  const collectedCss: string[] = [];

  // 1. If a <style> tag was left unclosed before </head> or <body>, close it cleanly
  const headMatch = html.match(/<head[^>]*>([\s\S]*?)<\/head>/i);
  if (headMatch) {
    const headInner = headMatch[1];
    const openCount = (headInner.match(/<style\b[^>]*>/gi) || []).length;
    const closeCount = (headInner.match(/<\/style>/gi) || []).length;
    if (openCount > closeCount) {
      html = html.replace(/<\/head>/i, '</style>\n</head>');
    }
  }

  // 2. Scan HTML text segments outside <style>, <script>, and HTML tags for leaked raw CSS
  const protectedBlocks: string[] = [];
  const placeholderPrefix = '__ENDLOCK_PROTECTED_BLOCK_';
  const masked = html.replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi, (full) => {
    const idx = protectedBlocks.length;
    protectedBlocks.push(full);
    return `${placeholderPrefix}${idx}__`;
  });

  // Split by HTML tags so we only inspect text nodes
  const parts = masked.split(/(<[^>]+>)/g);
  const rebuiltParts = parts.map((part) => {
    if (!part || part.startsWith('<') || part.includes(placeholderPrefix)) {
      return part;
    }
    const { cleanedSegment, movedCss } = moveBodyCssTextToStyleTag(part);
    if (movedCss.length > 0) {
      collectedCss.push(...movedCss);
    }
    return cleanedSegment;
  });

  html = rebuiltParts.join('').replace(
    new RegExp(`${placeholderPrefix}(\\d+)__`, 'g'),
    (_m, idxStr: string) => protectedBlocks[Number(idxStr)] || ''
  );

  // 3. Inject extracted stray CSS strictly inside <style>...</style> in <head>
  if (collectedCss.length > 0) {
    const styleBlock = `<style>\n${collectedCss.join('\n\n')}\n</style>`;
    if (/<\/head>/i.test(html)) {
      html = html.replace(/<\/head>/i, `${styleBlock}\n</head>`);
    } else if (/<body[^>]*>/i.test(html)) {
      html = html.replace(/<body[^>]*>/i, (m) => `${styleBlock}\n${m}`);
    } else {
      html = `${styleBlock}\n${html}`;
    }
  }

  return html;
}

const REACT_HOOK_NAMES = [
  'useState',
  'useEffect',
  'useRef',
  'useMemo',
  'useCallback',
  'useContext',
  'useReducer',
  'useLayoutEffect',
  'useId',
] as const;

const CORE_AUTO_IMPORT_HOOKS = [
  'useState',
  'useEffect',
  'useRef',
  'useMemo',
  'useCallback',
] as const;

export function ensureReactHookImports(source: string): string {
  if (!source || !source.trim()) return source;

  const usedHooks = REACT_HOOK_NAMES.filter(hook =>
    new RegExp(`(?<![.\\w$])\\b${hook}\\s*(?:<[^\\n;{}]+>)?\\s*\\(`).test(source)
  );
  const usesReactNamespace = /\bReact\.[A-Za-z_]/.test(source);

  if (usedHooks.length === 0 && !usesReactNamespace) {
    return source;
  }

  const reactImportRegex = /^([ \t]*import\s+)([^;\n]+?)(\s+from\s+['"]react['"]\s*;?)/m;
  const reactImportMatch = source.match(reactImportRegex);

  if (!reactImportMatch) {
    const extraHooks = usedHooks.filter(
      h => !(CORE_AUTO_IMPORT_HOOKS as readonly string[]).includes(h)
    );
    const allHooks = [...CORE_AUTO_IMPORT_HOOKS, ...extraHooks];
    const importLine = `import React, { ${allHooks.join(', ')} } from 'react';`;
    const useClientMatch = source.match(/^([ \t]*['"]use client['"]\s*;?\s*\n+)/);
    if (useClientMatch) {
      return `${useClientMatch[1]}${importLine}\n${source.slice(useClientMatch[1].length)}`;
    }
    return `${importLine}\n${source}`;
  }

  const clause = reactImportMatch[2].trim();
  const isNamespaceImport = /^\*\s+as\s+React\b/.test(clause);
  if (isNamespaceImport) return source;

  const namedBlockMatch = clause.match(/\{([^}]*)\}/);
  const existingNamed = namedBlockMatch
    ? namedBlockMatch[1]
        .split(',')
        .map(s => s.trim().split(/\s+as\s+/)[0].trim())
        .filter(Boolean)
    : [];
  const missingHooks = usedHooks.filter(h => !existingNamed.includes(h));

  const hasDefaultReact =
    /^React\b/.test(clause) || (usesReactNamespace && /\bReact\b/.test(clause.split('{')[0] || ''));
  const needDefaultReact = usesReactNamespace && !hasDefaultReact;

  if (missingHooks.length === 0 && !needDefaultReact) {
    return source;
  }

  let nextClause = clause;
  if (namedBlockMatch) {
    const mergedNamed = Array.from(new Set([...existingNamed, ...missingHooks]));
    nextClause = nextClause.replace(/\{[^}]*\}/, `{ ${mergedNamed.join(', ')} }`);
    if (needDefaultReact) {
      nextClause = `React, ${nextClause}`;
    }
  } else if (missingHooks.length > 0) {
    nextClause = `${clause}, { ${missingHooks.join(', ')} }`;
  }

  return source.replace(reactImportRegex, `$1${nextClause}$3`);
}

export function ensureDefaultExportInApp(code: string): string {
  if (/\bexport\s+default\b/.test(code)) return code;
  const appMatch =
    code.match(/\b(?:export\s+)?(?:async\s+)?function\s+(App)\s*\(/) ||
    code.match(/\b(?:export\s+)?const\s+(App)\s*(?::[^=]+)?=/) ||
    code.match(/\b(?:export\s+)?(?:async\s+)?function\s+([A-Z][A-Za-z0-9_]*)\s*\(/) ||
    code.match(/\b(?:export\s+)?const\s+([A-Z][A-Za-z0-9_]*)\s*(?::[^=]+)?=\s*(?:\([^)]*\)|[A-Za-z_]\w*)\s*=>/);
  if (appMatch && appMatch[1]) {
    return `${code.trimEnd()}\n\nexport default ${appMatch[1]};`;
  }
  return code;
}

export function stripIncompleteTrailingLine(source: string): string {
  if (!source || !source.trim()) return source;
  const trimmed = source.trimEnd();
  const lines = trimmed.split(/\r?\n/);
  if (lines.length <= 1) return trimmed;

  while (lines.length > 1) {
    const lastLine = lines[lines.length - 1].trim();
    if (!lastLine) {
      lines.pop();
      continue;
    }
    if (/[};]\s*$/.test(lastLine)) {
      break;
    }
    if (/^export\s+default\s+[A-Za-z_$][\w$]*\s*$/.test(lastLine)) {
      break;
    }
    lines.pop();
  }

  return lines.join('\n').trimEnd();
}

export function repairTruncatedTsx(code: string): string {
  const src = stripIncompleteTrailingLine(code);
  if (!src) return src;

  type Scope =
    | { kind: 'delim'; ch: '{' | '(' | '['; isJsxExpr?: boolean }
    | { kind: 'jsx'; tag: string; opening?: boolean };

  const scopes: Scope[] = [];
  let quote: '"' | "'" | '`' | null = null;
  let inLineComment = false;
  let inBlockComment = false;
  let inOpeningTag = false;
  let templateExprDepth = 0;

  const isIdentChar = (c: string | undefined) => Boolean(c && /[A-Za-z0-9_$]/.test(c));

  const canStartJsxAt = (idx: number): boolean => {
    let j = idx - 1;
    while (j >= 0 && /\s/.test(src[j])) j--;
    if (j < 0) return true;
    const prev = src[j];
    if ('({[,:?;!&|=<>'.includes(prev)) {
      return true;
    }
    if (src.slice(Math.max(0, j - 5), j + 1) === 'return' && !isIdentChar(src[j - 6])) {
      return true;
    }
    return false;
  };

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    const next = src[i + 1];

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
        scopes.push({ kind: 'delim', ch: '{' });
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
        const top = scopes[scopes.length - 1];
        if (top && top.kind === 'jsx') scopes.pop();
        i++;
        continue;
      }
      if (ch === '>') {
        inOpeningTag = false;
        const top = scopes[scopes.length - 1];
        if (top && top.kind === 'jsx') {
          top.opening = false;
          if (/^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/i.test(top.tag)) {
            scopes.pop();
          }
        }
        continue;
      }
      if (ch === '{') {
        scopes.push({ kind: 'delim', ch: '{', isJsxExpr: true });
        inOpeningTag = false;
        continue;
      }
      continue;
    }

    if (ch === '<' && next === '/') {
      const closeMatch = src.slice(i).match(/^<\/\s*([A-Za-z0-9_$.]*)\s*>/);
      if (closeMatch) {
        const closeTag = closeMatch[1] || '';
        for (let k = scopes.length - 1; k >= 0; k--) {
          const s = scopes[k];
          if (s.kind === 'jsx' && (s.tag === closeTag || closeTag === '')) {
            scopes.splice(k);
            break;
          }
          if (s.kind === 'delim') break;
        }
        i += closeMatch[0].length - 1;
        continue;
      }
    }

    if (ch === '<' && canStartJsxAt(i)) {
      const openFrag = src.slice(i).startsWith('<>');
      if (openFrag) {
        scopes.push({ kind: 'jsx', tag: '', opening: false });
        i += 1;
        continue;
      }
      const openMatch = src.slice(i).match(/^<([A-Za-z][A-Za-z0-9_$.]*)(?=[\s/>]|$)/);
      if (openMatch) {
        scopes.push({ kind: 'jsx', tag: openMatch[1], opening: true });
        inOpeningTag = true;
        i += openMatch[1].length;
        continue;
      }
    }

    if (ch === '{' || ch === '(' || ch === '[') {
      const top = scopes[scopes.length - 1];
      const insideJsxChildren = top && top.kind === 'jsx' && ch === '{';
      scopes.push({ kind: 'delim', ch, isJsxExpr: Boolean(insideJsxChildren) });
      continue;
    }

    if (ch === '}' || ch === ')' || ch === ']') {
      const matchOpen = ch === '}' ? '{' : ch === ')' ? '(' : '[';
      for (let k = scopes.length - 1; k >= 0; k--) {
        const s = scopes[k];
        if (s.kind === 'delim' && s.ch === matchOpen) {
          scopes.splice(k, 1);
          if (ch === '}' && templateExprDepth > 0 && !s.isJsxExpr) {
            templateExprDepth--;
            quote = '`';
          }
          break;
        }
      }
      if (ch === '}') {
        const top = scopes[scopes.length - 1];
        if (top && top.kind === 'jsx' && top.opening) {
          inOpeningTag = true;
        }
      }
    }
  }

  const needsRepair =
    Boolean(quote) || inBlockComment || inOpeningTag || scopes.length > 0;
  if (!needsRepair) {
    return ensureDefaultExportInApp(src);
  }

  let repaired = src;

  if (inBlockComment) {
    repaired += ' */';
  }
  if (quote) {
    const trailingBackslashes = repaired.match(/\\+$/)?.[0].length ?? 0;
    if (trailingBackslashes % 2 === 1) {
      repaired = repaired.slice(0, -1);
    }
    repaired += quote;
  }

  if (inOpeningTag && /=[ \t]*$/.test(repaired)) {
    repaired += '""';
  } else {
    const openDelimsCount = scopes.filter(s => s.kind === 'delim').length;
    if (openDelimsCount > 0 && /(=>|=[ \t]*|[+\-*/:?&|,(.][ \t]*)$/.test(repaired)) {
      if (/=>\s*$/.test(repaired)) {
        repaired += ' undefined';
      } else if (/=\s*$/.test(repaired)) {
        repaired += ' null';
      } else if (/[+\-*/]\s*$/.test(repaired)) {
        repaired += ' 0';
      } else if (/\.\s*$/.test(repaired)) {
        repaired = repaired.replace(/\.\s*$/, '');
      } else if (/[,(]\s*$/.test(repaired)) {
        repaired = repaired.replace(/,\s*$/, '');
      }
    }
  }

  if (inOpeningTag) {
    repaired += ' />';
    const top = scopes[scopes.length - 1];
    if (top && top.kind === 'jsx') scopes.pop();
  }

  for (let k = scopes.length - 1; k >= 0; k--) {
    const scope = scopes[k];
    if (scope.kind === 'jsx') {
      repaired += scope.tag ? `</${scope.tag}>` : '</>';
    } else {
      repaired += scope.ch === '{' ? '}' : scope.ch === '(' ? ')' : ']';
    }
  }

  return ensureDefaultExportInApp(repaired);
}

export function sanitizeVirtualFiles(files: VirtualFiles, creationType: CreationType = 'app'): VirtualFiles {
  let working: VirtualFiles = { ...files };

  // Rescue projects where an earlier raw response containing <<FILE: ...>> / <<<FILE: ...>>> / ```tsx
  // got stuffed into index.html!
  const rawHtml = working['index.html'];
  if (
    rawHtml &&
    Object.keys(working).length === 1 &&
    (/<{2,}\s*(?:FILE:|[a-zA-Z0-9_./-]+\.(?:tsx?|jsx?|css))\s*>{2,}/i.test(rawHtml) ||
      /```(?:tsx|jsx|typescript|css)\s*\n/i.test(rawHtml))
  ) {
    const rescued = parseAiVirtualOutput(rawHtml);
    if (rescued.foundFiles && Object.keys(rescued.files).length > 0) {
      working = rescued.files;
    }
  }

  const normalized: VirtualFiles = {};
  for (const [rawKey, val] of Object.entries(working)) {
    const cleanKey = normalizeVirtualPath(rawKey);
    if (cleanKey && typeof val === 'string') {
      normalized[cleanKey] = val;
    }
  }

  const keys = Object.keys(normalized);
  if (keys.length === 0) return {};

  const hasCodeFiles = keys.some(k => /\.(tsx?|jsx?)$/i.test(k));
  const extraCssChunks: string[] = [];

  for (const key of keys) {
    if (/\.css$/i.test(key)) {
      normalized[key] = stripStyleTagsFromCss(normalized[key]);
    } else if (/\.(tsx?|jsx?)$/i.test(key)) {
      let cleanedCode = stripDelimiterArtifacts(normalized[key]);
      const { cleanTsx, extractedCss } = extractLeadingStrayCssFromTsx(cleanedCode);
      cleanedCode = cleanTsx;
      if (extractedCss) extraCssChunks.push(extractedCss);

      if (/\.(tsx|jsx)$/i.test(key)) {
        cleanedCode = ensureReactHookImports(
          repairTruncatedTsx(stripIncompleteTrailingLine(cleanedCode))
        );
      } else {
        cleanedCode = stripIncompleteTrailingLine(cleanedCode);
      }

      // Ensure App.tsx has a default export
      if (/^(src\/)?App\.(tsx?|jsx?)$/i.test(key) && !/\bexport\s+default\b/.test(cleanedCode)) {
        cleanedCode = ensureDefaultExportInApp(cleanedCode);
      }
      normalized[key] = cleanedCode;
    }
  }

  if (hasCodeFiles) {
    // Extract any <style>...</style> from redundant index.html into styles.css and remove index.html
    const htmlKey = keys.find(k => /^index\.html?$/i.test(k));
    if (htmlKey) {
      const styleMatches = [...normalized[htmlKey].matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)];
      for (const m of styleMatches) {
        if (m[1]?.trim()) extraCssChunks.push(stripStyleTagsFromCss(m[1]));
      }
      delete normalized[htmlKey];
    }

    if (extraCssChunks.length > 0) {
      const cssKey = Object.keys(normalized).find(k => /^(src\/)?styles\.css$/i.test(k)) || 'styles.css';
      const existingCss = normalized[cssKey] || '';
      const toAppend = extraCssChunks.filter(chunk => chunk && !existingCss.includes(chunk));
      if (toAppend.length > 0) {
        normalized[cssKey] = existingCss
          ? `${existingCss}\n\n${toAppend.join('\n\n')}`
          : toAppend.join('\n\n');
      }
    }
  } else {
    const htmlKey = keys.find(k => /^index\.html?$/i.test(k));
    if (htmlKey) {
      normalized[htmlKey] = sanitizeHtmlPreview(normalized[htmlKey]);
    }
  }

  if (hasCodeFiles && creationType === 'app') {
    const cssKey = Object.keys(normalized).find(k => /^(src\/)?styles\.css$/i.test(k));
    if (cssKey && normalized[cssKey]) {
      normalized[cssKey] = stripStyleTagsFromCss(normalized[cssKey]);
    }
  }

  return normalized;
}

function getFileTier(path: string): number {
  const lower = path.toLowerCase();
  if (/\.css$/i.test(lower)) return 0;
  if (/(^|\/)(types|constants|config)\b/.test(lower)) return 1;
  if (/(^|\/)(utils|lib|helpers|hooks|services|data|store)\//.test(lower)) return 2;
  if (/(^|\/)(components|views|pages|scenes|ui)\//.test(lower)) return 3;
  if (/^(src\/)?(app|main|index)\.(tsx?|jsx?)$/i.test(lower)) return 5;
  return 4;
}

export function sortVirtualPaths(paths: string[]): string[] {
  return [...paths].sort((a, b) => {
    const tierDiff = getFileTier(a) - getFileTier(b);
    if (tierDiff !== 0) return tierDiff;
    return a.localeCompare(b);
  });
}

function inferIdentifierFromPath(filePath: string): string {
  const base = filePath.split('/').pop() || 'Component';
  const name = base.replace(/\.(tsx?|jsx?)$/i, '').replace(/[^a-zA-Z0-9_$]/g, '');
  return name || 'Component';
}

function transformVirtualSourceForSharedScope(
  filePath: string,
  source: string,
  isEntryApp: boolean
): { code: string; defaultSymbol: string | null } {
  let code = source;
  let defaultSymbol: string | null = null;

  // 1. Handle side-effect imports: import './styles.css';
  code = code.replace(/^\s*import\s+['"][^'"]+['"];?(?:\s*\/\/[^\n]*)?\s*$/gm, '');

  // 2. Rewrite external library imports to idempotent `var` destructuring/bindings
  code = code.replace(
    /^\s*import\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"];?(?:\s*\/\/[^\n]*)?\s*$/gm,
    (_full, clause: string, pkg: string) => {
      const trimmedPkg = pkg.trim();
      const trimmedClause = clause.trim();

      if (trimmedClause.startsWith('type ')) {
        return '';
      }

      // Relative or @/ local imports: strip because all files share scope in dependency order
      if (trimmedPkg.startsWith('.') || trimmedPkg.startsWith('@/')) {
        return '';
      }

      const emitBindings = (globalExpr: string): string => {
        const lines: string[] = [];
        const rest = trimmedClause;
        const nsMatch = rest.match(/^\*\s+as\s+([A-Za-z_$][\w$]*)$/);
        if (nsMatch) {
          return `var ${nsMatch[1]} = ${globalExpr};`;
        }

        const braceIdx = rest.indexOf('{');
        if (braceIdx !== -1) {
          const beforeBrace = rest.slice(0, braceIdx).replace(/,\s*$/, '').trim();
          const insideBrace = rest.slice(braceIdx + 1, rest.lastIndexOf('}')).trim();
          if (beforeBrace) {
            lines.push(`var ${beforeBrace} = ${globalExpr};`);
          }
          if (insideBrace) {
            const mapped = insideBrace
              .split(',')
              .map(s => s.trim())
              .filter(s => s && !s.startsWith('type '))
              .map(s => s.replace(/\s+as\s+/g, ': '))
              .join(', ');
            if (mapped) {
              lines.push(`var { ${mapped} } = ${globalExpr};`);
            }
          }
          return lines.join('\n');
        }

        // Default import only
        return `var ${rest} = ${globalExpr};`;
      };

      if (trimmedPkg === 'react') {
        return emitBindings('window.React');
      }
      if (trimmedPkg === 'react-dom' || trimmedPkg === 'react-dom/client') {
        return emitBindings('window.ReactDOM');
      }
      if (trimmedPkg === 'lucide-react') {
        return emitBindings('window.__LUCIDE_REACT__');
      }
      if (trimmedPkg === 'framer-motion' || trimmedPkg === 'motion/react' || trimmedPkg === 'motion') {
        return emitBindings('window.__FRAMER_MOTION__');
      }
      if (trimmedPkg === 'zustand' || trimmedPkg === 'zustand/middleware') {
        return emitBindings('window.__ZUSTAND__');
      }
      if (trimmedPkg === 'canvas-confetti') {
        return emitBindings('window.__CONFETTI__');
      }
      if (trimmedPkg === 'date-fns') {
        return emitBindings('window.__DATE_FNS__');
      }
      if (trimmedPkg === 'recharts') {
        return emitBindings('window.__RECHARTS__');
      }
      if (trimmedPkg === '@tanstack/react-table') {
        return emitBindings('window.__TANSTACK_TABLE__');
      }
      if (trimmedPkg === 'phaser') {
        return emitBindings('window.Phaser');
      }
      if (trimmedPkg === 'three' || trimmedPkg === 'three-stdlib') {
        return emitBindings('window.THREE');
      }
      if (trimmedPkg === 'howler') {
        return emitBindings('({ Howl: window.Howl, Howler: window.Howler, default: { Howl: window.Howl, Howler: window.Howler } })');
      }
      if (trimmedPkg === 'peerjs') {
        return emitBindings('({ Peer: window.Peer, default: window.Peer })');
      }
      if (trimmedPkg === 'chart.js' || trimmedPkg === 'chart.js/auto') {
        return emitBindings('({ Chart: window.Chart, default: window.Chart, registerables: [] })');
      }

      return emitBindings('window.__UNKNOWN_PKG__');
    }
  );

  // 3. Rewrite export default declarations
  const fallbackName = inferIdentifierFromPath(filePath);

  code = code.replace(
    /^\s*export\s+default\s+(async\s+)?function\s*([A-Za-z_$][\w$]*)?/gm,
    (_m, asyncKw: string | undefined, fnName: string | undefined) => {
      const resolved = fnName || (isEntryApp ? 'App' : fallbackName);
      defaultSymbol = resolved;
      return `${asyncKw || ''}function ${resolved}`;
    }
  );

  code = code.replace(
    /^\s*export\s+default\s+class\s*([A-Za-z_$][\w$]*)?/gm,
    (_m, clsName: string | undefined) => {
      const resolved = clsName || (isEntryApp ? 'App' : fallbackName);
      defaultSymbol = resolved;
      return `class ${resolved}`;
    }
  );

  code = code.replace(
    /^\s*export\s+default\s+([A-Za-z_$][\w$]*)\s*;?\s*$/gm,
    (_m, sym: string) => {
      defaultSymbol = sym;
      return '';
    }
  );

  // Anonymous arrow/expression export default (e.g. export default () => ...)
  code = code.replace(
    /^\s*export\s+default\s+/gm,
    () => {
      const resolved = isEntryApp ? 'App' : fallbackName;
      defaultSymbol = resolved;
      return `var ${resolved} = `;
    }
  );

  // 4. Strip named `export` modifiers while keeping declarations intact
  code = code.replace(
    /^\s*export\s+(?=(?:async\s+)?(?:function|const|let|var|class|interface|type|enum)\b)/gm,
    ''
  );
  code = code.replace(/^\s*export\s+(?:type\s+)?\{[^}]*\};?\s*$/gm, '');
  code = code.replace(/^\s*export\s+\*\s+from\s+['"][^'"]+['"];?\s*$/gm, '');

  return { code, defaultSymbol };
}

export function bundleVirtualFiles(files: VirtualFiles, creationType: CreationType = 'app'): string {
  const normalized = sanitizeVirtualFiles(files, creationType);

  const keys = Object.keys(normalized);
  if (keys.length === 0) return '';

  const codeFiles = sortVirtualPaths(keys.filter(k => /\.(tsx?|jsx?)$/i.test(k)));
  const htmlKey = keys.find(k => /^index\.html?$/i.test(k));

  // Pure HTML project (imported .html or single-file HTML fallback)
  if (htmlKey && codeFiles.length === 0) {
    let html = sanitizeHtmlPreview(normalized[htmlKey]);
    const cssText = keys
      .filter(k => /\.css$/i.test(k))
      .map(k => stripStyleTagsFromCss(normalized[k]))
      .filter(Boolean)
      .join('\n\n');
    if (cssText.trim() && !html.includes(cssText.trim())) {
      const styleTag = `<style>\n${cssText}\n</style>`;
      html = html.includes('</head>') ? html.replace('</head>', `${styleTag}\n</head>`) : `${styleTag}\n${html}`;
    }
    return html;
  }

  const allSource = Object.values(normalized).join('\n');
  const hasEngineHelpersFile = codeFiles.some(k =>
    /^(?:src\/)?engineHelpers\.(tsx?|jsx?)$/i.test(k)
  );
  if (
    !hasEngineHelpersFile &&
    (creationType === 'game' || /engineHelpers/i.test(allSource))
  ) {
    normalized['engineHelpers.ts'] = ENGINE_HELPERS_SOURCE;
    codeFiles.unshift('engineHelpers.ts');
  }
  const needsPhaser = /from\s+['"]phaser['"]|\bPhaser\./.test(allSource);
  const needsThree = /from\s+['"]three(?:-stdlib|\/[^'"]*)?['"]|\bTHREE\./.test(allSource);
  const needsHowler = /from\s+['"]howler['"]|\bnew\s+Howl\b|\bHowler\./.test(allSource);
  const needsPeerJs = /from\s+['"]peerjs['"]|\bnew\s+Peer\b/.test(allSource);
  const needsChartJs = /from\s+['"]chart\.js(?:\/auto)?['"]|\bnew\s+Chart\b/.test(allSource);

  const cssContent = keys
    .filter(k => /\.css$/i.test(k))
    .map(k => stripStyleTagsFromCss(normalized[k]))
    .filter(Boolean)
    .join('\n\n')
    .replace(/<\/style/gi, '<\\/style');

  const entryKey =
    codeFiles.find(k => /^(src\/)?App\.(tsx?|jsx?)$/i.test(k)) ||
    codeFiles.find(k => /^(src\/)?main\.(tsx?|jsx?)$/i.test(k)) ||
    codeFiles[codeFiles.length - 1];

  let detectedRootSymbol: string | null = null;
  const combinedSections: string[] = [];

  for (const filePath of codeFiles) {
    const isEntry = filePath === entryKey;
    const transformed = transformVirtualSourceForSharedScope(filePath, normalized[filePath], isEntry);
    if (isEntry && transformed.defaultSymbol) {
      detectedRootSymbol = transformed.defaultSymbol;
    }
    combinedSections.push(`// ===== FILE: ${filePath} =====\n${transformed.code}`);
  }

  const rootCandidate = detectedRootSymbol || 'App';
  const combinedTsx = `var React = window.React;
var ReactDOM = window.ReactDOM;

${combinedSections.join('\n\n')}

// ===== MOUNT ROOT =====
(function __mountVirtualRoot__() {
  var ReactLib = window.React;
  var rootEl = document.getElementById('root');
  var RootComp = typeof ${rootCandidate} !== 'undefined' ? ${rootCandidate} : (typeof App !== 'undefined' ? App : null);

  function PreviewErrorBoundary(props) {
    ReactLib.Component.call(this, props);
    this.state = { errorMessage: null };
  }
  PreviewErrorBoundary.prototype = Object.create(ReactLib.Component.prototype);
  PreviewErrorBoundary.prototype.constructor = PreviewErrorBoundary;
  PreviewErrorBoundary.getDerivedStateFromError = function(err) {
    var msg = (err && typeof err === 'object' && 'message' in err && err.message) ? String(err.message) : String(err || 'Render error');
    return { errorMessage: msg };
  };
  PreviewErrorBoundary.prototype.componentDidCatch = function(err) {
    var msg = (err && typeof err === 'object' && 'message' in err && err.message) ? String(err.message) : String(err || 'Render error');
    try { window.parent.postMessage({ __gameError: true, message: String(msg).slice(0, 500) }, '*'); } catch (e) {}
  };
  PreviewErrorBoundary.prototype.render = function() {
    if (this.state.errorMessage) {
      return ReactLib.createElement(
        'div',
        { style: { fontFamily: 'system-ui, sans-serif', padding: '24px', background: '#f8fafc', minHeight: '100vh', color: '#0f172a' } },
        ReactLib.createElement(
          'div',
          { style: { maxWidth: '520px', margin: '32px auto', padding: '20px', borderRadius: '16px', border: '1px solid #fecaca', background: '#fef2f2', color: '#991b1b' } },
          ReactLib.createElement('div', { style: { fontWeight: 700, fontSize: '14px', marginBottom: '6px' } }, 'Preview Error — Auto-healing...'),
          ReactLib.createElement('pre', { style: { margin: 0, fontSize: '12px', whiteSpace: 'pre-wrap' } }, this.state.errorMessage)
        )
      );
    }
    return this.props.children;
  };

  if (!window.__ENDLOCK_MOUNTED__ && rootEl && !rootEl.innerHTML.trim() && RootComp && ReactLib && window.ReactDOM && window.ReactDOM.createRoot) {
    window.__ENDLOCK_MOUNTED__ = true;
    window.ReactDOM.createRoot(rootEl).render(
      ReactLib.createElement(PreviewErrorBoundary, null, ReactLib.createElement(RootComp))
    );
    try {
      window.parent.postMessage({ __previewReady: true }, '*');
    } catch (e) {}
  }
})();
`;

  // Safely embed source inside a non-executable script tag so HTML/JSX tags never clash
  const safeCombinedTsx = combinedTsx.replace(/<\/script/gi, '<\\/script');
  const defaultBg = creationType === 'game' ? '#0f172a' : '#f8fafc';

  const extraScripts = [
    needsPhaser ? '<script src="https://cdn.jsdelivr.net/npm/phaser@3.80.1/dist/phaser.min.js"></script>' : '',
    needsThree ? '<script src="https://cdn.jsdelivr.net/npm/three@0.169.0/dist/three.min.js"></script>' : '',
    needsHowler ? '<script src="https://cdn.jsdelivr.net/npm/howler@2.2.4/dist/howler.min.js"></script>' : '',
    needsPeerJs ? '<script src="https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js"></script>' : '',
    needsChartJs ? '<script src="https://cdn.jsdelivr.net/npm/chart.js"></script>' : '',
  ]
    .filter(Boolean)
    .join('\n    ');

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Endlock Preview</title>
    <script>
      (function () {
        var reported = 0;
        function toSafeMsg(err, fallback) {
          if (err && typeof err === 'object' && 'message' in err && err.message) {
            return String(err.message);
          }
          return String(err || fallback || 'Unknown preview error');
        }
        function emitError(raw) {
          var clean = String(raw || '').trim();
          if (!clean || reported >= 3) return;
          if (/cdn\\.tailwindcss\\.com should not be used in production/i.test(clean)) return;
          if (/Download the React DevTools/i.test(clean)) return;
          reported++;
          try {
            window.parent.postMessage({ __gameError: true, message: clean.slice(0, 500) }, '*');
          } catch (e) {}
        }
        window.__ENDLOCK_REPORT_ERROR__ = emitError;
        window.__ENDLOCK_SAFE_MSG__ = toSafeMsg;
        window.onerror = function (m, s, l) {
          emitError(String(m || 'Script error') + (s ? ' (' + s + ':' + l + ')' : ''));
        };
        window.addEventListener('unhandledrejection', function (e) {
          emitError('Unhandled promise rejection: ' + toSafeMsg(e && e.reason, 'Unknown rejection'));
        });
        var origErr = console.error;
        console.error = function () {
          try {
            var args = Array.prototype.slice.call(arguments);
            var text = args.map(function (a) { return toSafeMsg(a, ''); }).filter(Boolean).join(' ');
            if (text && !/^Warning:/i.test(text)) {
              emitError('console.error: ' + text);
            }
          } catch (e) {}
          if (origErr) return origErr.apply(console, arguments);
        };
      })();
    </script>
    <script src="https://cdn.tailwindcss.com"></script>
    <script crossorigin src="https://unpkg.com/react@18/umd/react.production.min.js"></script>
    <script crossorigin src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js"></script>
    <script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>
    ${extraScripts}
    <style>
      html, body, #root {
        margin: 0;
        padding: 0;
        width: 100%;
        min-height: 100%;
        background: ${defaultBg};
      }
      #game-container, canvas {
        margin: 0;
        padding: 0;
        display: block;
      }
      ${creationType === 'game' ? 'html, body, #root, #game-container, canvas { overflow: hidden; width: 100%; height: 100%; }' : ''}
      ${cssContent}
    </style>
  </head>
  <body>
    <div id="root"></div>
    <script type="text/plain" id="__endlock_virtual_source__">${safeCombinedTsx}</script>
    <script>
      (function () {
        function reportBootError(err) {
          var toSafeMsg = window.__ENDLOCK_SAFE_MSG__ || function (e, fb) {
            return (e && typeof e === 'object' && 'message' in e && e.message) ? String(e.message) : String(e || fb || 'Unknown preview error');
          };
          var msg = toSafeMsg(err, 'Unknown preview error');
          if (window.__ENDLOCK_REPORT_ERROR__) {
            window.__ENDLOCK_REPORT_ERROR__(msg);
          } else {
            try {
              window.parent.postMessage({ __gameError: true, message: String(msg).slice(0, 500) }, '*');
            } catch (e) {}
          }
          try {
            window.parent.postMessage({ __previewReady: true }, '*');
          } catch (e) {}
          var rootEl = document.getElementById('root');
          if (rootEl && !window.__ENDLOCK_MOUNTED__) {
            rootEl.innerHTML =
              '<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:40px auto;padding:20px 24px;border-radius:16px;border:1px solid #fecaca;background:#fef2f2;color:#991b1b;box-shadow:0 4px 20px rgba(0,0,0,0.06);">' +
              '<div style="font-weight:700;font-size:14px;margin-bottom:6px;">Preview Runtime Error — Auto-healing...</div>' +
              '<pre style="white-space:pre-wrap;word-break:break-word;font-size:12px;line-height:1.5;margin:0;color:#b91c1c;">' +
              String(msg).replace(/</g, '&lt;').replace(/>/g, '&gt;') +
              '</pre></div>';
          }
        }

        // Self-contained lightweight Lucide SVG icon proxy (zero external npm requests)
        var ICON_PATHS = {
          Shirt: ['M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z'],
          Heart: ['M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z'],
          Shuffle: ['M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.1-8.6c.7-1.1 2-1.7 3.3-1.7H22', 'm18 2 4 4-4 4', 'M2 6h1.9c1.5 0 2.9.9 3.6 2.2', 'M22 18h-5.9c-1.3 0-2.6-.7-3.3-1.8l-.5-.8', 'm18 14 4 4-4 4'],
          Sparkles: ['M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z', 'M20 3v4', 'M22 5h-4'],
          Star: ['M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z'],
          Plus: ['M5 12h14', 'M12 5v14'],
          Minus: ['M5 12h14'],
          Check: ['M20 6 9 17l-5-5'],
          X: ['M18 6 6 18', 'M6 6l12 12'],
          Search: ['M11 3a8 8 0 1 0 0 16 8 8 0 1 0 0-16z', 'm21 21-4.3-4.3'],
          Trash2: ['M3 6h18', 'M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6', 'M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2', 'M10 11v6', 'M14 11v6'],
          Trash: ['M3 6h18', 'M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6', 'M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2'],
          Edit: ['M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7', 'M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4Z'],
          Pencil: ['M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'],
          Settings: ['M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6z', 'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z'],
          Home: ['m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', 'M9 22V12h6v10'],
          User: ['M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2', 'M12 3a4 4 0 1 0 0 8 4 4 0 1 0 0-8z'],
          Users: ['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M9 3a4 4 0 1 0 0 8 4 4 0 1 0 0-8z', 'M22 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'],
          Play: ['M6 3l14 9-14 9V3z'],
          Pause: ['M6 4h4v16H6z', 'M14 4h4v16h-4z'],
          RotateCcw: ['M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8', 'M3 3v5h5'],
          RefreshCw: ['M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8', 'M21 3v5h-5', 'M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16', 'M8 16H3v5'],
          ArrowRight: ['M5 12h14', 'm12 5 7 7-7 7'],
          ArrowLeft: ['m12 19-7-7 7-7', 'M19 12H5'],
          ArrowUp: ['m5 12 7-7 7 7', 'M12 19V5'],
          ArrowDown: ['M12 5v14', 'm19 12-7 7-7-7'],
          ChevronRight: ['m9 18 6-6-6-6'],
          ChevronLeft: ['m15 18-6-6 6-6'],
          ChevronDown: ['m6 9 6 6 6-6'],
          ChevronUp: ['m18 15-6-6-6 6'],
          Calendar: ['M8 2v4', 'M16 2v4', 'M3 6h18v16H3z', 'M3 10h18'],
          Clock: ['M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20z', 'M12 6v6l4 2'],
          Bell: ['M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9', 'M10.3 21a1.94 1.94 0 0 0 3.4 0'],
          Mail: ['M2 4h20v16H2z', 'm22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7'],
          Send: ['m22 2-7 20-4-9-9-4Z', 'M22 2 11 13'],
          Lock: ['M3 11h18v11H3z', 'M7 11V7a5 5 0 0 1 10 0v4'],
          Unlock: ['M3 11h18v11H3z', 'M7 11V7a5 5 0 0 1 9.9-1'],
          Eye: ['M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z', 'M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6z'],
          Download: ['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'm7 10 5 5 5-5', 'M12 15V3'],
          Upload: ['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'm17 8-5-5-5 5', 'M12 3v12'],
          Share2: ['M18 5a3 3 0 1 0 0 6 3 3 0 1 0 0-6z', 'M6 12a3 3 0 1 0 0 6 3 3 0 1 0 0-6z', 'M18 19a3 3 0 1 0 0-6 3 3 0 1 0 0 6z', 'm8.59 13.51 6.83 3.98', 'm15.41 6.51-6.82 3.98'],
          Copy: ['M8 8h14v14H8z', 'M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2'],
          Sun: ['M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8z', 'M12 2v2', 'M12 20v2', 'm4.93 4.93 1.41 1.41', 'm17.66 17.66 1.41 1.41', 'M2 12h2', 'M20 12h2', 'm6.34 17.66-1.41 1.41', 'm19.07 4.93-1.41 1.41'],
          Moon: ['M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z'],
          Menu: ['M4 12h16', 'M4 6h16', 'M4 18h16'],
          Filter: ['M22 3H2l8 9.46V19l4 2v-8.54L22 3z'],
          Bookmark: ['m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z'],
          Tag: ['M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2Z', 'M7 7h.01'],
          Trophy: ['M6 9H4.5a2.5 2.5 0 0 1 0-5H6', 'M18 9h1.5a2.5 2.5 0 0 0 0-5H18', 'M4 22h16', 'M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22', 'M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22', 'M18 2H6v7a6 6 0 0 0 12 0V2Z'],
          Zap: ['M13 2 3 14h9l-1 8 10-12h-9l1-8z'],
          Flame: ['M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z'],
          Palette: ['M12 2a10 10 0 0 0 0 20c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c2.76 0 5-2.24 5-5 0-4.42-4.03-8-9-8z'],
          Music: ['M9 18V5l12-2v13', 'M6 15a3 3 0 1 0 0 6 3 3 0 1 0 0-6z', 'M18 13a3 3 0 1 0 0 6 3 3 0 1 0 0-6z'],
          Camera: ['M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z', 'M12 10a3 3 0 1 0 0 6 3 3 0 1 0 0-6z'],
          Image: ['M3 3h18v18H3z', 'M9 7a2 2 0 1 0 0 4 2 2 0 1 0 0-4z', 'm21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21'],
          ShoppingBag: ['M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z', 'M3 6h18', 'M16 10a4 4 0 0 1-8 0'],
          ShoppingCart: ['M8 20a1 1 0 1 0 0 2 1 1 0 1 0 0-2z', 'M19 20a1 1 0 1 0 0 2 1 1 0 1 0 0-2z', 'M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12'],
          TrendingUp: ['m22 7-8.5 8.5-5-5L2 17', 'M16 7h6v6'],
          DollarSign: ['M12 2v20', 'M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6'],
          CheckCircle2: ['M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20z', 'm9 12 2 2 4-4'],
          CheckCircle: ['M22 11.08V12a10 10 0 1 1-5.93-9.14', 'm9 11 3 3L22 4'],
          AlertCircle: ['M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20z', 'M12 8v4', 'M12 16h.01'],
          Info: ['M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20z', 'M12 16v-4', 'M12 8h.01'],
          MapPin: ['M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z', 'M12 7a3 3 0 1 0 0 6 3 3 0 1 0 0-6z'],
          Globe: ['M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20z', 'M2 12h20', 'M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z'],
          Layers: ['m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z', 'm22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65', 'm22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65'],
          Layout: ['M3 3h18v18H3z', 'M3 9h18', 'M9 21V9'],
          Rocket: ['M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z', 'm12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z'],
          Wand2: ['m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72', 'm14 7 3 3'],
          Crown: ['m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7zm3 16h14'],
          Award: ['M12 2a6 6 0 1 0 0 12 6 6 0 1 0 0-12z', 'M15.477 12.89 17 22l-5-3-5 3 1.523-9.11'],
          BarChart2: ['M18 20V10', 'M12 20V4', 'M6 20v-6'],
          BarChart3: ['M3 3v18h18', 'M18 17V9', 'M13 17V5', 'M8 17v-3'],
          MessageSquare: ['M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'],
          ThumbsUp: ['M7 10v12', 'M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z'],
          Grid: ['M3 3h7v7H3z', 'M14 3h7v7h-7z', 'M14 14h7v7h-7z', 'M3 14h7v7H3z'],
          List: ['M8 6h13', 'M8 12h13', 'M8 18h13', 'M3 6h.01', 'M3 12h.01', 'M3 18h.01'],
          Save: ['M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z', 'M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7', 'M7 3v4a1 1 0 0 0 1 1h7'],
          SlidersHorizontal: ['M21 4h-7', 'M10 4H3', 'M21 12h-9', 'M8 12H3', 'M21 20h-5', 'M12 20H3', 'M14 2v4', 'M8 10v4', 'M16 18v4'],
          Coffee: ['M10 2v2', 'M14 2v2', 'M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1', 'M6 2v2'],
          Dumbbell: ['m6.5 6.5 11 11', 'm21 21-1-1', 'm3 3 1 1', 'm18 22 4-4', 'm2 6 4-4', 'm3 10 7-7', 'm14 21 7-7'],
          Gamepad2: ['M6 12h4', 'M8 10v4', 'M15 13h.01', 'M18 11h.01', 'M17.32 5H6.68a4 4 0 0 0-3.978 3.59c-.006.052-.01.101-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258-.007-.05-.011-.1-.017-.151A4 4 0 0 0 17.32 5z']
        };
        var ICON_ALIASES = {
          Edit2: 'Edit',
          Edit3: 'Pencil',
          XCircle: 'X',
          AlertTriangle: 'AlertCircle',
          HelpCircle: 'Info',
          Unlock: 'Lock',
          EyeOff: 'Eye',
          Volume2: 'Music',
          VolumeX: 'Music',
          BarChart: 'BarChart2',
          LineChart: 'TrendingUp',
          PieChart: 'Target',
          Shield: 'Award',
          Package: 'Layers',
          Monitor: 'Layout',
          Smartphone: 'Layout',
          UserPlus: 'Users'
        };

        function createLucideReactProxy() {
          var React = window.React;
          return new Proxy({}, {
            get: function (_target, prop) {
              if (prop === '__esModule') return true;
              if (typeof prop !== 'string') return undefined;
              var resolvedName = ICON_ALIASES[prop] || prop;
              var paths = ICON_PATHS[resolvedName];
              return function LucideIcon(props) {
                var p = props || {};
                var size = p.size || 18;
                var color = p.color || 'currentColor';
                var sw = p.strokeWidth || 2;
                var rest = {};
                for (var k in p) {
                  if (k !== 'size' && k !== 'color' && k !== 'strokeWidth') rest[k] = p[k];
                }
                var svgProps = Object.assign({
                  xmlns: 'http://www.w3.org/2000/svg',
                  width: size,
                  height: size,
                  viewBox: '0 0 24 24',
                  fill: 'none',
                  stroke: color,
                  strokeWidth: sw,
                  strokeLinecap: 'round',
                  strokeLinejoin: 'round',
                  'data-lucide': prop
                }, rest);
                if (Array.isArray(paths) && paths.length > 0) {
                  return React.createElement(
                    'svg',
                    svgProps,
                    paths.map(function (d, idx) {
                      return React.createElement('path', { key: idx, d: d });
                    })
                  );
                }
                return React.createElement(
                  'svg',
                  svgProps,
                  React.createElement('rect', { x: 4, y: 4, width: 16, height: 16, rx: 4 }),
                  React.createElement('path', { d: 'M9 12h6M12 9v6' })
                );
              };
            }
          });
        }

        function installRuntimeShims() {
          var React = window.React;
          var STRIP_MOTION_PROPS = {
            initial: 1, animate: 1, exit: 1, transition: 1, variants: 1,
            whileHover: 1, whileTap: 1, whileInView: 1, viewport: 1, layout: 1, layoutId: 1
          };
          var motionProxy = new Proxy({}, {
            get: function (_t, tag) {
              if (typeof tag !== 'string') return undefined;
              return function MotionEl(props) {
                var clean = {};
                for (var k in (props || {})) {
                  if (!STRIP_MOTION_PROPS[k]) clean[k] = props[k];
                }
                return React.createElement(tag, clean, props && props.children);
              };
            }
          });
          window.__FRAMER_MOTION__ = {
            motion: motionProxy,
            AnimatePresence: function (props) { return props && props.children ? props.children : null; },
            useAnimation: function () { return { start: function () {}, stop: function () {} }; },
            useScroll: function () { return { scrollY: { get: function () { return 0; } }, scrollYProgress: { get: function () { return 0; } } }; },
            useTransform: function (v) { return v; }
          };
          window.__ZUSTAND__ = {
            create: function (initializer) {
              var state = {};
              var listeners = new Set();
              var setState = function (partial) {
                var next = typeof partial === 'function' ? partial(state) : partial;
                state = Object.assign({}, state, next);
                listeners.forEach(function (l) { l(state); });
              };
              var getState = function () { return state; };
              state = initializer(setState, getState) || {};
              return function useStore(selector) {
                var _s = React.useState(function () { return selector ? selector(state) : state; });
                var setLocal = _s[1];
                React.useEffect(function () {
                  var sub = function (next) { setLocal(selector ? selector(next) : next); };
                  listeners.add(sub);
                  return function () { listeners.delete(sub); };
                }, []);
                return selector ? selector(state) : state;
              };
            }
          };
          var confettiFn = function () {};
          confettiFn.default = confettiFn;
          window.__CONFETTI__ = confettiFn;
          window.__DATE_FNS__ = {
            format: function (d) { return new Date(d).toLocaleDateString(); },
            formatDistanceToNow: function () { return 'just now'; },
            subDays: function (d, n) { return new Date(new Date(d).getTime() - n * 86400000); },
            addDays: function (d, n) { return new Date(new Date(d).getTime() + n * 86400000); },
            parseISO: function (s) { return new Date(s); }
          };
          var passthroughComp = function (tag) {
            return function (props) {
              return React.createElement(tag || 'div', { className: props && props.className, style: props && props.style }, props && props.children);
            };
          };
          window.__RECHARTS__ = new Proxy({
            ResponsiveContainer: function (props) {
              return React.createElement('div', { style: { width: props.width || '100%', height: props.height || 240 } }, props.children);
            }
          }, {
            get: function (target, prop) {
              return target[prop] || passthroughComp('div');
            }
          });
          window.__TANSTACK_TABLE__ = new Proxy({}, {
            get: function () { return function () { return {}; }; }
          });
          window.__UNKNOWN_PKG__ = new Proxy(function () { return null; }, {
            get: function (_t, prop) {
              if (prop === '__esModule') return true;
              return function () { return null; };
            }
          });
        }

        function boot() {
          try {
            if (!window.React || !window.ReactDOM || !window.Babel) {
              throw new Error('Preview runtime libraries (React/Babel) failed to load.');
            }
            window.__LUCIDE_REACT__ = createLucideReactProxy();
            installRuntimeShims();
            window.__GAME_WIDTH__ = window.innerWidth > 0 ? window.innerWidth : 800;
            window.__GAME_HEIGHT__ = window.innerHeight > 0 ? window.innerHeight : 600;

            var srcEl = document.getElementById('__endlock_virtual_source__');
            var rawSource = srcEl ? srcEl.textContent || '' : '';
            if (!rawSource.trim()) {
              throw new Error('No source code found to render.');
            }

            var compiled = window.Babel.transform(rawSource, {
              filename: 'App.tsx',
              presets: ['react', 'typescript']
            }).code;

            (0, eval)(compiled);

            var rootEl = document.getElementById('root');
            if (!window.__ENDLOCK_MOUNTED__ && rootEl && !rootEl.innerHTML.trim()) {
              throw new Error('App component did not mount into #root.');
            }
          } catch (err) {
            reportBootError(err);
          }
        }

        if (document.readyState === 'loading') {
          window.addEventListener('DOMContentLoaded', boot);
        } else {
          boot();
        }
      })();
    </script>
  </body>
</html>`;
}
