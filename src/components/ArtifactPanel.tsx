import React, { useMemo, useState } from 'react';
import {
  X,
  Code2,
  Eye,
  Copy,
  Check,
  Download,
  RefreshCw,
  Maximize2,
  Minimize2,
  Layers,
} from 'lucide-react';
import { marked } from 'marked';
import { ArtifactItem } from '../types';

interface ArtifactPanelProps {
  artifacts: ArtifactItem[];
  activeArtifactId: string | null;
  onSelectArtifact: (id: string) => void;
  onClose: () => void;
}

export const ArtifactPanel: React.FC<ArtifactPanelProps> = ({
  artifacts,
  activeArtifactId,
  onSelectArtifact,
  onClose,
}) => {
  const [tab, setTab] = useState<'preview' | 'code'>('preview');
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const active = useMemo(
    () => artifacts.find((a) => a.id === activeArtifactId) || artifacts[artifacts.length - 1],
    [artifacts, activeArtifactId]
  );

  const iframeSrcDoc = useMemo(() => {
    if (!active) return '';
    if (active.type === 'html') {
      if (active.content.toLowerCase().includes('<html')) {
        return active.content;
      }
      return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<script src="https://cdn.tailwindcss.com"></script>
<style>body{font-family:Inter,system-ui,sans-serif;padding:20px;background:#ffffff;color:#18181b;}</style>
</head>
<body>${active.content}</body>
</html>`;
    }

    if (active.type === 'svg') {
      return `<!doctype html><html><body style="margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#181817;">${active.content}</body></html>`;
    }

    if (active.type === 'mermaid') {
      const escaped = active.content.replace(/</g, '&lt;').replace(/>/g, '&gt;');
      return `<!doctype html>
<html>
<head>
<script type="module">
  import mermaid from 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs';
  mermaid.initialize({ startOnLoad: true, theme: 'dark' });
</script>
</head>
<body style="margin:0;padding:24px;background:#191918;display:flex;justify-content:center;">
  <div class="mermaid">${escaped}</div>
</body>
</html>`;
    }

    if (active.type === 'react') {
      const sanitizedCode = active.content
        .replace(/export\s+default\s+/g, 'const __DefaultExport = ')
        .replace(/import\s+[\s\S]*?from\s+['"][^'"]+['"];?/g, '');
      return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<script src="https://cdn.tailwindcss.com"></script>
<script crossorigin src="https://unpkg.com/react@18/umd/react.development.js"></script>
<script crossorigin src="https://unpkg.com/react-dom@18/umd/react-dom.development.js"></script>
<script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>
<style>body{margin:0;background:#ffffff;font-family:Inter,system-ui,sans-serif;}</style>
</head>
<body>
<div id="root"></div>
<script type="text/babel">
const { useState, useEffect, useMemo, useRef, useCallback } = React;
${sanitizedCode}
const TargetComp = typeof __DefaultExport !== 'undefined' ? __DefaultExport : (typeof App !== 'undefined' ? App : () => React.createElement('div', {className:'p-6 text-red-600'}, 'No default export or App component found'));
ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(TargetComp));
</script>
</body>
</html>`;
    }

    return '';
  }, [active]);

  if (!active) return null;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(active.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleDownload = async () => {
    const ext =
      active.type === 'html'
        ? 'html'
        : active.type === 'react'
        ? 'tsx'
        : active.type === 'svg'
        ? 'svg'
        : active.type === 'mermaid'
        ? 'mmd'
        : active.type === 'markdown'
        ? 'md'
        : active.language || 'txt';
    const filename = `${active.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${ext}`;
    await window.openGravity.saveArtifactToFile(filename, active.content);
  };

  const canVisualPreview = ['html', 'react', 'svg', 'mermaid', 'markdown'].includes(active.type);

  return (
    <aside
      className={`flex h-full min-w-0 shrink-0 flex-col border-l border-claude-border bg-claude-sidebar transition-all duration-200 ${
        expanded ? 'w-[60%]' : 'w-[45%] min-w-[340px] max-w-[55%]'
      }`}
    >
      {/* Artifact Header */}
      <div className="flex items-center justify-between border-b border-claude-border px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-claude-accentSoft text-claude-accent">
            <Layers className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-medium text-claude-text">{active.title}</div>
            <div className="flex items-center gap-2 text-[11px] text-claude-textMuted">
              <span className="uppercase">{active.type}</span>
              <span>•</span>
              <span>v{active.version}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {canVisualPreview && (
            <div className="mr-2 flex rounded-lg border border-claude-border bg-claude-bg p-0.5">
              <button
                type="button"
                onClick={() => setTab('preview')}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  tab === 'preview'
                    ? 'bg-claude-surface text-claude-text shadow-sm'
                    : 'text-claude-textMuted hover:text-claude-text'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                Preview
              </button>
              <button
                type="button"
                onClick={() => setTab('code')}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  tab === 'code'
                    ? 'bg-claude-surface text-claude-text shadow-sm'
                    : 'text-claude-textMuted hover:text-claude-text'
                }`}
              >
                <Code2 className="h-3.5 w-3.5" />
                Code
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            title="Reload preview"
            className="rounded-lg p-1.5 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleCopy}
            title="Copy code"
            className="rounded-lg p-1.5 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
          >
            {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            title="Save to disk"
            className="rounded-lg p-1.5 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
          >
            <Download className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            title="Toggle width"
            className="rounded-lg p-1.5 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
          >
            {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close panel"
            className="rounded-lg p-1.5 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Artifact Switcher Strip if multiple */}
      {artifacts.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-claude-border bg-claude-bg/40 px-3 py-1.5">
          {artifacts.map((art) => (
            <button
              key={art.id}
              type="button"
              onClick={() => onSelectArtifact(art.id)}
              className={`shrink-0 rounded-md px-2.5 py-1 text-xs transition ${
                art.id === active.id
                  ? 'bg-claude-accentSoft font-medium text-claude-accent'
                  : 'text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text'
              }`}
            >
              {art.title} (v{art.version})
            </button>
          ))}
        </div>
      )}

      {/* Body */}
      <div className="flex-1 overflow-auto bg-claude-bg">
        {tab === 'preview' && canVisualPreview ? (
          active.type === 'markdown' ? (
            <div
              className="claude-prose mx-auto max-w-2xl p-6"
              dangerouslySetInnerHTML={{ __html: marked.parse(active.content) as string }}
            />
          ) : (
            <iframe
              key={`${active.id}-${reloadNonce}`}
              title={active.title}
              sandbox="allow-scripts"
              srcDoc={iframeSrcDoc}
              className="h-full w-full border-0 bg-white"
            />
          )
        ) : (
          <pre className="h-full overflow-auto p-4 font-mono text-xs leading-relaxed text-claude-text">
            <code>{active.content}</code>
          </pre>
        )}
      </div>
    </aside>
  );
};
