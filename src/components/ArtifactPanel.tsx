import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Pencil,
  Save,
  Share2,
  TerminalSquare,
  Globe,
} from 'lucide-react';
import { marked } from 'marked';
import { ArtifactItem } from '../types';

interface ArtifactPanelProps {
  artifacts: ArtifactItem[];
  activeArtifactId: string | null;
  activeModel?: string;
  onSelectArtifact: (id: string) => void;
  onUpdateArtifact?: (artifactId: string, newContent: string) => void;
  onRunInSandbox?: (language: 'javascript' | 'python', code: string) => void;
  onNotify?: (kind: 'success' | 'error' | 'info', title: string, desc?: string) => void;
  onClose: () => void;
}

function buildBridgeScript(artifactId: string): string {
  const safeId = JSON.stringify(artifactId);
  return `<script>
(function(){
  const AID = ${safeId};
  const pending = new Map();
  let seq = 1;
  window.addEventListener('message', function(ev){
    const d = ev.data;
    if (!d || d.channel !== 'opengravity-artifact-res') return;
    const p = pending.get(d.reqId);
    if (!p) return;
    pending.delete(d.reqId);
    if (d.ok) p.resolve(d.data); else p.reject(new Error(d.error || 'Artifact bridge error'));
  });
  function rpc(op, payload) {
    return new Promise(function(resolve, reject){
      const reqId = 'ar-' + (seq++) + '-' + Date.now();
      pending.set(reqId, { resolve: resolve, reject: reject });
      window.parent.postMessage({ channel: 'opengravity-artifact', artifactId: AID, reqId: reqId, op: op, payload: payload }, '*');
    });
  }
  window.storage = {
    get: function(key){ return rpc('storage:get', { key: key }); },
    set: function(key, value){ return rpc('storage:set', { key: key, value: typeof value === 'string' ? value : JSON.stringify(value) }); },
    delete: function(key){ return rpc('storage:delete', { key: key }); },
    list: function(prefix){ return rpc('storage:list', { prefix: prefix || '' }); }
  };
  window.openGravityAI = {
    complete: function(prompt){ return rpc('ai:complete', { prompt: prompt }); }
  };
})();
</script>`;
}

export const ArtifactPanel: React.FC<ArtifactPanelProps> = ({
  artifacts,
  activeArtifactId,
  activeModel,
  onSelectArtifact,
  onUpdateArtifact,
  onRunInSandbox,
  onNotify,
  onClose,
}) => {
  const [tab, setTab] = useState<'preview' | 'code' | 'edit'>('preview');
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [draftCode, setDraftCode] = useState('');
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const active = useMemo(
    () => artifacts.find((a) => a.id === activeArtifactId) || artifacts[artifacts.length - 1],
    [artifacts, activeArtifactId]
  );

  useEffect(() => {
    if (active) {
      setDraftCode(active.content);
    }
  }, [active?.id, active?.content]);

  // PostMessage bridge for window.storage & window.openGravityAI inside HTML/React artifacts
  useEffect(() => {
    const onMessage = async (ev: MessageEvent) => {
      const msg = ev.data;
      if (!msg || msg.channel !== 'opengravity-artifact') return;
      const targetWin = ev.source as Window | null;
      const reply = (ok: boolean, data?: any, error?: string) => {
        targetWin?.postMessage(
          { channel: 'opengravity-artifact-res', reqId: msg.reqId, ok, data, error },
          '*'
        );
      };
      try {
        const aid = String(msg.artifactId || active?.id || 'default');
        if (msg.op === 'storage:get') {
          reply(true, await window.openGravity.artifactStorageGet(aid, String(msg.payload?.key || '')));
        } else if (msg.op === 'storage:set') {
          reply(
            true,
            await window.openGravity.artifactStorageSet(
              aid,
              String(msg.payload?.key || ''),
              String(msg.payload?.value ?? '')
            )
          );
        } else if (msg.op === 'storage:delete') {
          reply(true, await window.openGravity.artifactStorageDelete(aid, String(msg.payload?.key || '')));
        } else if (msg.op === 'storage:list') {
          reply(true, await window.openGravity.artifactStorageList(aid, String(msg.payload?.prefix || '')));
        } else if (msg.op === 'ai:complete') {
          const out = await window.openGravity.artifactAiComplete({
            prompt: String(msg.payload?.prompt || ''),
            model: activeModel,
          });
          reply(true, out);
        }
      } catch (err: any) {
        reply(false, undefined, err?.message || String(err));
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [active?.id, activeModel]);

  const buildArtifactHtml = (includeBridge: boolean) => {
    if (!active) return '';
    const bridgeTag = includeBridge ? buildBridgeScript(active.id) : '';
    if (active.type === 'html') {
      if (active.content.toLowerCase().includes('<html')) {
        if (!bridgeTag) return active.content;
        return active.content.replace(/<head[^>]*>/i, (m) => `${m}\n${bridgeTag}`);
      }
      return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
${bridgeTag}
<script src="https://cdn.tailwindcss.com"></script>
<style>body{font-family:Inter,system-ui,sans-serif;padding:20px;background:#ffffff;color:#141413;}</style>
</head>
<body>${active.content}</body>
</html>`;
    }

    if (active.type === 'svg') {
      return `<!doctype html><html><body style="margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#262624;">${active.content}</body></html>`;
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
<body style="margin:0;padding:24px;background:#262624;display:flex;justify-content:center;">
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
${bridgeTag}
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
  };

  const iframeSrcDoc = useMemo(() => buildArtifactHtml(true), [active]);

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
  const sandboxLang: 'javascript' | 'python' | null =
    active.type === 'code'
      ? active.language?.toLowerCase().includes('py')
        ? 'python'
        : active.language?.toLowerCase().includes('js') || active.language?.toLowerCase().includes('javascript')
        ? 'javascript'
        : null
      : null;

  const handleExportStandalone = async () => {
    setShowShareMenu(false);
    const html = canVisualPreview
      ? active.type === 'markdown'
        ? `<!doctype html><html><body style="font-family:system-ui;max-width:760px;margin:40px auto;padding:0 20px">${marked.parse(active.content)}</body></html>`
        : buildArtifactHtml(false)
      : `<!doctype html><html><body><pre>${active.content.replace(/</g, '&lt;')}</pre></body></html>`;
    const slug = active.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const saved = await window.openGravity.artifactExportStandalone({
      defaultName: `${slug}.html`,
      html,
    });
    if (saved) onNotify?.('success', 'Exported standalone HTML', saved);
  };

  const handlePublishGist = async () => {
    setShowShareMenu(false);
    setPublishing(true);
    try {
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
      const res = await window.openGravity.artifactPublishGist({
        filename,
        content: active.content,
        description: `${active.title} — Created in OpenGravity`,
        isPublic: false,
      });
      if (res?.url) {
        await navigator.clipboard.writeText(res.url);
        onNotify?.('success', 'Published secret Gist (URL copied)', res.url);
        window.openGravity.openExternalUrl(res.url);
      } else {
        onNotify?.('error', 'Publish failed', res?.error || 'Check GitHub Gist token in Settings');
      }
    } finally {
      setPublishing(false);
    }
  };

  return (
    <aside
      className={`flex h-full min-w-0 shrink-0 flex-col border-l border-claude-border bg-claude-sidebar transition-all duration-150 ${
        expanded ? 'w-[60%]' : 'w-[45%] min-w-[360px] max-w-[55%]'
      }`}
    >
      {/* Artifact Header */}
      <div className="flex items-center justify-between gap-2 border-b border-claude-border px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-claude-accentSoft text-claude-accent">
            <Layers className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-medium text-claude-text">{active.title}</div>
            <div className="flex items-center gap-2 text-[11px] text-claude-textMuted">
              <span className="uppercase">{active.type}</span>
              <span>•</span>
              {artifacts.length > 1 ? (
                <select
                  aria-label="Select artifact version"
                  value={active.id}
                  onChange={(e) => onSelectArtifact(e.target.value)}
                  className="rounded border border-claude-border bg-claude-surface px-1.5 py-0.5 text-[10px] text-claude-text"
                >
                  {artifacts.map((art) => (
                    <option key={art.id} value={art.id}>
                      v{art.version} — {art.title}
                    </option>
                  ))}
                </select>
              ) : (
                <span>v{active.version}</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <div className="mr-1.5 flex rounded-lg border border-claude-border bg-claude-bg p-0.5">
            {canVisualPreview && (
              <button
                type="button"
                onClick={() => setTab('preview')}
                aria-label="Preview artifact"
                className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  tab === 'preview'
                    ? 'bg-claude-surface text-claude-text'
                    : 'text-claude-textMuted hover:text-claude-text'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                Preview
              </button>
            )}
            <button
              type="button"
              onClick={() => setTab('code')}
              aria-label="View artifact code"
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                tab === 'code'
                  ? 'bg-claude-surface text-claude-text'
                  : 'text-claude-textMuted hover:text-claude-text'
              }`}
            >
              <Code2 className="h-3.5 w-3.5" />
              Code
            </button>
            {onUpdateArtifact && (
              <button
                type="button"
                onClick={() => {
                  setDraftCode(active.content);
                  setTab('edit');
                }}
                aria-label="Edit artifact code inline"
                className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  tab === 'edit'
                    ? 'bg-claude-surface text-claude-text'
                    : 'text-claude-textMuted hover:text-claude-text'
                }`}
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </button>
            )}
          </div>

          {sandboxLang && onRunInSandbox && (
            <button
              type="button"
              onClick={() => onRunInSandbox(sandboxLang, active.content)}
              aria-label="Run artifact code in sandbox"
              className="inline-flex items-center gap-1 rounded-lg border border-claude-border px-2 py-1 text-xs text-claude-accent hover:bg-claude-surfaceHover"
            >
              <TerminalSquare className="h-3.5 w-3.5" />
              Run
            </button>
          )}
          <div className="relative">
            <button
              type="button"
              disabled={publishing}
              onClick={() => setShowShareMenu((v) => !v)}
              aria-label="Share or publish artifact"
              className="rounded-lg p-1.5 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
            >
              <Share2 className="h-4 w-4" />
            </button>
            {showShareMenu && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowShareMenu(false)} />
                <div className="absolute right-0 top-full z-50 mt-1 w-52 rounded-xl border border-claude-borderStrong bg-claude-sidebar p-1.5 text-xs shadow-xl">
                  <button
                    type="button"
                    onClick={handleExportStandalone}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export Standalone HTML
                  </button>
                  <button
                    type="button"
                    onClick={handlePublishGist}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text"
                  >
                    <Globe className="h-3.5 w-3.5 text-claude-accent" />
                    Publish to GitHub Gist
                  </button>
                </div>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            aria-label="Reload preview"
            className="rounded-lg p-1.5 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleCopy}
            aria-label="Copy artifact content"
            className="rounded-lg p-1.5 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
          >
            {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            aria-label="Download artifact"
            className="rounded-lg p-1.5 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
          >
            <Download className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            aria-label="Toggle panel width"
            className="rounded-lg p-1.5 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
          >
            {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close artifacts panel"
            className="rounded-lg p-1.5 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-auto bg-claude-bg">
        {tab === 'edit' && onUpdateArtifact ? (
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between border-b border-claude-border bg-claude-surface/50 px-4 py-2 text-xs">
              <span className="text-claude-textMuted">
                Inline edit • Saving updates live preview to v{active.version + 1}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDraftCode(active.content)}
                  className="rounded-lg border border-claude-border px-2.5 py-1 text-claude-textSecondary hover:bg-claude-surfaceHover"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateArtifact(active.id, draftCode);
                    setTab(canVisualPreview ? 'preview' : 'code');
                    setReloadNonce((n) => n + 1);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-claude-accent px-3 py-1 font-medium text-white hover:bg-claude-accentHover"
                >
                  <Save className="h-3.5 w-3.5" />
                  Save &amp; Preview
                </button>
              </div>
            </div>
            <textarea
              value={draftCode}
              onChange={(e) => setDraftCode(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Tab') {
                  e.preventDefault();
                  const start = e.currentTarget.selectionStart;
                  const end = e.currentTarget.selectionEnd;
                  const next = draftCode.slice(0, start) + '  ' + draftCode.slice(end);
                  setDraftCode(next);
                  window.requestAnimationFrame(() => {
                    e.currentTarget.selectionStart = e.currentTarget.selectionEnd = start + 2;
                  });
                }
              }}
              spellCheck={false}
              className="flex-1 resize-none bg-claude-code p-4 font-mono text-xs leading-relaxed text-claude-text focus:outline-none"
            />
          </div>
        ) : tab === 'preview' && canVisualPreview ? (
          active.type === 'markdown' ? (
            <div
              className="claude-prose mx-auto max-w-2xl p-6"
              dangerouslySetInnerHTML={{ __html: marked.parse(active.content) as string }}
            />
          ) : (
            <iframe
              ref={iframeRef}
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
