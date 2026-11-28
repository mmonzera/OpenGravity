import { ArtifactItem } from '../types';

export interface ParsedMessageSegments {
  cleanMarkdown: string;
  artifacts: ArtifactItem[];
}

function mapMimeToArtifactType(
  mimeOrLang: string
): { type: ArtifactItem['type']; language?: string } {
  const lower = (mimeOrLang || '').toLowerCase();
  if (lower.includes('html')) return { type: 'html', language: 'html' };
  if (lower.includes('react') || lower === 'jsx' || lower === 'tsx') {
    return { type: 'react', language: 'tsx' };
  }
  if (lower.includes('svg')) return { type: 'svg', language: 'svg' };
  if (lower.includes('mermaid')) return { type: 'mermaid', language: 'mermaid' };
  if (lower.includes('markdown') || lower === 'md') {
    return { type: 'markdown', language: 'markdown' };
  }
  return { type: 'code', language: lower || 'text' };
}

export function extractArtifactsFromText(
  rawText: string,
  messageId: string,
  existingArtifacts: ArtifactItem[] = []
): ParsedMessageSegments {
  const artifacts: ArtifactItem[] = [];
  let cleanMarkdown = rawText || '';

  // 1. Parse <antArtifact ...>...</antArtifact> (including unclosed while streaming)
  const antRegex =
    /<antArtifact\s+([^>]*)>([\s\S]*?)(?:<\/antArtifact>|$)/gi;

  let index = 0;
  cleanMarkdown = cleanMarkdown.replace(antRegex, (_, attrStr: string, body: string) => {
    index += 1;
    const idMatch = attrStr.match(/identifier=["']([^"']+)["']/i);
    const titleMatch = attrStr.match(/title=["']([^"']+)["']/i);
    const typeMatch = attrStr.match(/type=["']([^"']+)["']/i);
    const langMatch = attrStr.match(/language=["']([^"']+)["']/i);

    const identifier = idMatch?.[1] || `${messageId}-art-${index}`;
    const title = titleMatch?.[1] || `Artifact ${index}`;
    const rawType = typeMatch?.[1] || langMatch?.[1] || 'text/html';
    const mapped = mapMimeToArtifactType(rawType);

    const prevVersionCount = existingArtifacts.filter(
      (a) => a.title === title || a.id.startsWith(identifier)
    ).length;

    const art: ArtifactItem = {
      id: `${identifier}-v${prevVersionCount + 1}`,
      title,
      type: mapped.type,
      language: langMatch?.[1] || mapped.language,
      content: body.trim(),
      version: prevVersionCount + 1,
      createdAt: Date.now(),
      messageId,
    };
    artifacts.push(art);
    return `\n\n:::artifact[${art.id}|${art.title}|${art.type}]:::\n\n`;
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
      const title =
        lang === 'mermaid'
          ? 'Architecture Diagram'
          : lang === 'svg'
          ? 'Vector Graphic'
          : lang === 'html'
          ? 'Interactive HTML Preview'
          : 'React Component';

      const art: ArtifactItem = {
        id: `${messageId}-blk-${index}`,
        title,
        type: mapped.type,
        language: mapped.language,
        content: code.trim(),
        version: 1,
        createdAt: Date.now(),
        messageId,
      };
      artifacts.push(art);
      return `${full}\n\n:::artifact[${art.id}|${art.title}|${art.type}]:::\n\n`;
    });
  }

  return { cleanMarkdown, artifacts };
}
