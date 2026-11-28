import { ArtifactItem, ToolCallItem } from '../types';

export interface ParsedMessageSegments {
  cleanMarkdown: string;
  artifacts: ArtifactItem[];
}

const VALID_VIEWPORTS = new Set(['desktop', 'tablet', 'mobile', 'square', 'auto']);

function normalizeIdentifier(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9/_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeViewport(
  rawViewport: string | undefined,
  type: ArtifactItem['type'],
  title: string,
  attrStr = ''
): ArtifactItem['viewport'] {
  const lower = (rawViewport || '').toLowerCase().trim();
  if (VALID_VIEWPORTS.has(lower)) {
    return lower as ArtifactItem['viewport'];
  }
  if (type === 'svg') return 'square';
  if (type === 'html' || type === 'react') {
    const hint = `${title} ${attrStr}`.toLowerCase();
    if (/\b(mobile|ios|android|phone|iphone|390px|375px)\b/.test(hint)) {
      return 'mobile';
    }
    if (/\b(tablet|ipad|768px)\b/.test(hint)) {
      return 'tablet';
    }
    return 'desktop';
  }
  return 'auto';
}

function mapMimeToArtifactType(
  mimeOrLang: string
): { type: ArtifactItem['type']; language?: string } {
  const lower = (mimeOrLang || '').toLowerCase();
  if (lower.includes('html') || lower === 'htm') return { type: 'html', language: 'html' };
  if (lower.includes('react') || lower === 'jsx' || lower === 'tsx') {
    return { type: 'react', language: 'tsx' };
  }
  if (lower.includes('svg')) return { type: 'svg', language: 'svg' };
  if (lower.includes('mermaid') || lower === 'mmd') return { type: 'mermaid', language: 'mermaid' };
  if (lower.includes('markdown') || lower === 'md') {
    return { type: 'markdown', language: 'markdown' };
  }
  return { type: 'code', language: lower || 'text' };
}

function nextVersionFor(
  existingArtifacts: ArtifactItem[],
  identifier: string,
  title: string
): number {
  const count = existingArtifacts.filter(
    (a) =>
      (identifier && a.identifier === identifier) ||
      a.id.startsWith(`${identifier}-v`) ||
      a.title === title
  ).length;
  return count + 1;
}

export function extractArtifactsFromText(
  rawText: string,
  messageId: string,
  existingArtifacts: ArtifactItem[] = []
): ParsedMessageSegments {
  const artifacts: ArtifactItem[] = [];
  const runningHistory = [...existingArtifacts];
  let cleanMarkdown = rawText || '';

  // 1. Parse <antArtifact ...>...</antArtifact> (including unclosed while streaming)
  const antRegex = /<antArtifact\s+([^>]*)>([\s\S]*?)(?:<\/antArtifact>|$)/gi;

  let index = 0;
  cleanMarkdown = cleanMarkdown.replace(antRegex, (fullMatch: string, attrStr: string, body: string) => {
    index += 1;
    const isClosed = /<\/antArtifact>\s*$/i.test(fullMatch);
    const idMatch = attrStr.match(/identifier=["']([^"']+)["']/i);
    const titleMatch = attrStr.match(/title=["']([^"']+)["']/i);
    const typeMatch = attrStr.match(/type=["']([^"']+)["']/i);
    const langMatch = attrStr.match(/language=["']([^"']+)["']/i);
    const viewportMatch = attrStr.match(/viewport=["']([^"']+)["']/i);

    const title = titleMatch?.[1] || `Artifact ${index}`;
    const identifier = idMatch?.[1]
      ? normalizeIdentifier(idMatch[1]) || `${messageId}-art-${index}`
      : normalizeIdentifier(title) || `${messageId}-art-${index}`;
    const rawType = typeMatch?.[1] || langMatch?.[1] || 'text/html';
    const mapped = mapMimeToArtifactType(rawType);
    const trimmedBody = body.trim();
    const lineCount = trimmedBody ? trimmedBody.split(/\r?\n/).length : 0;
    const version = nextVersionFor(runningHistory, identifier, title);
    const viewport = normalizeViewport(viewportMatch?.[1], mapped.type, title, attrStr);

    const art: ArtifactItem = {
      id: `${identifier}-v${version}`,
      identifier,
      title,
      type: mapped.type,
      viewport,
      language: langMatch?.[1] || mapped.language,
      content: trimmedBody,
      version,
      createdAt: Date.now(),
      messageId,
      isStreaming: !isClosed,
      lineCount,
    };
    artifacts.push(art);
    runningHistory.push(art);
    return `\n\n:::artifact[${art.id}|${art.title}|${art.type}|${isClosed ? 'done' : 'streaming'}|${lineCount}]:::\n\n`;
  });

  // 2. Also detect large standalone fenced code blocks for html / svg / mermaid / jsx if no <antArtifact> was emitted
  if (artifacts.length === 0) {
    const fencedRegex = /```(html|svg|mermaid|jsx|tsx)\n([\s\S]*?)```/gi;
    cleanMarkdown = cleanMarkdown.replace(fencedRegex, (full, lang: string, code: string) => {
      if (code.trim().length < 180 && lang !== 'mermaid' && lang !== 'svg') {
        return full;
      }
      index += 1;
      const mapped = mapMimeToArtifactType(lang);
      const trimmedCode = code.trim();
      const lineCount = trimmedCode ? trimmedCode.split(/\r?\n/).length : 0;
      const title =
        lang === 'mermaid'
          ? 'Architecture Diagram'
          : lang === 'svg'
          ? 'Vector Graphic'
          : lang === 'html'
          ? 'Interactive HTML Preview'
          : 'React Component';
      const identifier = `${messageId}-blk-${index}`;
      const version = nextVersionFor(runningHistory, identifier, title);

      const art: ArtifactItem = {
        id: `${identifier}-v${version}`,
        identifier,
        title,
        type: mapped.type,
        viewport: normalizeViewport(undefined, mapped.type, title),
        language: mapped.language,
        content: trimmedCode,
        version,
        createdAt: Date.now(),
        messageId,
        isStreaming: false,
        lineCount,
      };
      artifacts.push(art);
      runningHistory.push(art);
      return `${full}\n\n:::artifact[${art.id}|${art.title}|${art.type}|done|${lineCount}]:::\n\n`;
    });
  }

  return { cleanMarkdown, artifacts };
}

const SKIP_UI_FILE_REGEX = /(?:^|[\\/])(main\.tsx?|index\.tsx?|vite-env\.d\.ts|preload\.ts|types\.ts|app\.test\.[tj]sx?|.*\.spec\.[tj]sx?|electron[\\/]|node_modules[\\/]|dist[\\/]|dist-electron[\\/])/i;

function looksLikeRenderableUiCode(ext: string, content: string): boolean {
  if (!content || !content.trim()) return false;
  if (['.html', '.htm', '.svg', '.mmd', '.mermaid'].includes(ext)) return true;
  if (ext === '.jsx' || ext === '.tsx') {
    const hasExportOrComponent =
      /export\s+default\b|function\s+[A-Z]\w*\s*\(|const\s+[A-Z]\w*\s*=/.test(content);
    const hasJsxMarkup = /<(div|section|main|header|nav|button|svg|aside|article|span|form|table|h1|ul|ResponsiveContainer)\b/.test(
      content
    );
    return hasExportOrComponent && hasJsxMarkup;
  }
  return false;
}

function getFileExtension(filePath: string): string {
  const clean = filePath.split('?')[0].split('#')[0];
  const dot = clean.lastIndexOf('.');
  return dot >= 0 ? clean.slice(dot).toLowerCase() : '';
}

function getFileBaseTitle(filePath: string): string {
  const parts = filePath.replace(/\\/g, '/').split('/').filter(Boolean);
  return parts[parts.length - 1] || 'Design File';
}

export function extractArtifactsFromToolCalls(
  toolCalls: ToolCallItem[] | undefined,
  messageId: string,
  existingArtifacts: ArtifactItem[] = []
): ArtifactItem[] {
  if (!toolCalls || toolCalls.length === 0) return [];
  const extracted: ArtifactItem[] = [];
  const runningHistory = [...existingArtifacts];

  for (let i = 0; i < toolCalls.length; i++) {
    const tc = toolCalls[i];
    if (tc.status !== 'completed' && tc.status !== 'running') continue;
    const rawToolName = (tc.name || '').trim();
    const toolName = rawToolName.toLowerCase();

    // 0. Rescue malformed XML-style <antArtifact ...> accidentally emitted as a tool call (e.g. GLM)
    if (/^<?antartifact\b/i.test(rawToolName)) {
      let synthetic = rawToolName.startsWith('<') ? rawToolName : `<${rawToolName}`;
      if (!/<\/antArtifact>\s*$/i.test(synthetic)) {
        synthetic += '\n</antArtifact>';
      }
      const rescued = extractArtifactsFromText(synthetic, messageId, runningHistory);
      for (const art of rescued.artifacts) {
        extracted.push({ ...art, isStreaming: tc.status === 'running' });
        runningHistory.push(art);
      }
      continue;
    }

    // 1. Dedicated Stitch Canvas tool: render_canvas({ frames: [...] })
    if (toolName === 'render_canvas' || toolName.endsWith('__render_canvas')) {
      const frames = Array.isArray(tc.args?.frames) ? tc.args.frames : [];
      frames.forEach((frame: any, idx: number) => {
        const content = String(frame?.content || '').trim();
        if (!content) return;
        const title = String(frame?.title || `Canvas Frame ${idx + 1}`);
        const mapped = mapMimeToArtifactType(String(frame?.type || 'html'));
        const identifier =
          normalizeIdentifier(String(frame?.identifier || title)) || `${messageId}-canvas-${i}-${idx}`;
        const version = nextVersionFor(runningHistory, identifier, title);
        const lineCount = content.split(/\r?\n/).length;
        const art: ArtifactItem = {
          id: `${identifier}-v${version}`,
          identifier,
          title,
          type: mapped.type,
          viewport: normalizeViewport(frame?.viewport, mapped.type, title),
          language: mapped.language,
          content,
          version,
          createdAt: tc.finishedAt || tc.startedAt || Date.now(),
          messageId,
          isStreaming: tc.status === 'running',
          lineCount,
        };
        extracted.push(art);
        runningHistory.push(art);
      });
      continue;
    }

    // 2. Auto-capture agent file writes/edits for UI artifacts (.html, .svg, .mmd, .jsx, .tsx)
    const isFileMutation =
      toolName === 'write_file' ||
      toolName === 'edit_file' ||
      toolName === 'write' ||
      toolName === 'edit' ||
      toolName === 'patch' ||
      toolName.endsWith('__write_file') ||
      toolName.endsWith('__edit_file');

    if (!isFileMutation) continue;

    const rawPath = String(
      tc.diff?.path || tc.args?.path || tc.args?.filePath || tc.args?.file_path || ''
    ).trim();
    if (!rawPath || SKIP_UI_FILE_REGEX.test(rawPath)) continue;

    const ext = getFileExtension(rawPath);
    const content = String(tc.diff?.after ?? tc.args?.content ?? tc.args?.newText ?? '').trim();
    if (!looksLikeRenderableUiCode(ext, content)) continue;

    const mapped = mapMimeToArtifactType(ext.replace('.', ''));
    const title = getFileBaseTitle(rawPath);
    const identifier = `file-${normalizeIdentifier(rawPath.replace(/^[a-zA-Z]:[\\/]/, '')) || i}`;
    const version = nextVersionFor(runningHistory, identifier, title);
    const lineCount = content.split(/\r?\n/).length;

    const art: ArtifactItem = {
      id: `${identifier}-v${version}`,
      identifier,
      sourceFile: rawPath,
      title,
      type: mapped.type,
      viewport: normalizeViewport(undefined, mapped.type, title),
      language: mapped.language,
      content,
      version,
      createdAt: tc.finishedAt || tc.startedAt || Date.now(),
      messageId,
      isStreaming: tc.status === 'running',
      lineCount,
    };
    extracted.push(art);
    runningHistory.push(art);
  }

  return extracted;
}

export function applyArtifactOverrides(
  parsed: ArtifactItem[],
  overrides?: ArtifactItem[]
): ArtifactItem[] {
  if (!overrides || overrides.length === 0) return parsed;
  const byId = new Map(overrides.map((o) => [o.id, o]));
  return parsed.map((art) => {
    const ov = byId.get(art.id);
    if (!ov) return art;
    return {
      ...art,
      content: ov.content,
      version: Math.max(art.version, ov.version),
      viewport: ov.viewport || art.viewport,
      lineCount: ov.content ? ov.content.split(/\r?\n/).length : art.lineCount,
    };
  });
}
