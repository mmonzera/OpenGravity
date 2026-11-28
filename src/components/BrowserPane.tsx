import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  ArrowLeft,
  ArrowRight,
  RotateCw,
  Globe,
  Camera,
  ExternalLink,
  Loader2,
} from 'lucide-react';
import { AttachmentItem, BrowserAgentCommand } from '../types';

interface BrowserPaneProps {
  pendingCommand?: BrowserAgentCommand | null;
  onClearPendingCommand?: () => void;
  onCaptureToChat: (attachments: AttachmentItem[], hintPrompt?: string) => void;
  onClose: () => void;
}

const BOOKMARKS = [
  { label: 'DuckDuckGo', url: 'https://duckduckgo.com' },
  { label: 'GitHub', url: 'https://github.com/mmonzera/OpenGravity' },
  { label: 'MDN Docs', url: 'https://developer.mozilla.org' },
  { label: 'localhost:5173', url: 'http://localhost:5173' },
];

export const BrowserPane: React.FC<BrowserPaneProps> = ({
  pendingCommand,
  onClearPendingCommand,
  onCaptureToChat,
  onClose,
}) => {
  const webviewRef = useRef<any>(null);
  const [urlInput, setUrlInput] = useState('https://duckduckgo.com');
  const [currentUrl, setCurrentUrl] = useState('https://duckduckgo.com');
  const [pageTitle, setPageTitle] = useState('Browser Pane');
  const [loading, setLoading] = useState(false);

  const normalizeUrl = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return 'https://duckduckgo.com';
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (trimmed.includes(' ') || !trimmed.includes('.')) {
      return `https://duckduckgo.com/?q=${encodeURIComponent(trimmed)}`;
    }
    return `https://${trimmed}`;
  };

  const navigateTo = (rawUrl: string) => {
    const next = normalizeUrl(rawUrl);
    setUrlInput(next);
    setCurrentUrl(next);
    try {
      webviewRef.current?.loadURL?.(next);
    } catch {}
  };

  useEffect(() => {
    const wv = webviewRef.current;
    if (!wv) return;

    const onStart = () => setLoading(true);
    const onStop = () => setLoading(false);
    const onNav = (e: any) => {
      if (e?.url) {
        setUrlInput(e.url);
        setCurrentUrl(e.url);
      }
    };
    const onTitle = (e: any) => {
      if (e?.title) setPageTitle(e.title);
    };

    wv.addEventListener('did-start-loading', onStart);
    wv.addEventListener('did-stop-loading', onStop);
    wv.addEventListener('did-navigate', onNav);
    wv.addEventListener('did-navigate-in-page', onNav);
    wv.addEventListener('page-title-updated', onTitle);

    return () => {
      wv.removeEventListener('did-start-loading', onStart);
      wv.removeEventListener('did-stop-loading', onStop);
      wv.removeEventListener('did-navigate', onNav);
      wv.removeEventListener('did-navigate-in-page', onNav);
      wv.removeEventListener('page-title-updated', onTitle);
    };
  }, []);

  const executeAgentCommand = async (cmd: BrowserAgentCommand) => {
    const wv = webviewRef.current;
    if (!wv) {
      await window.openGravity.sendBrowserAgentResult({
        requestId: cmd.requestId,
        ok: false,
        output: 'Browser webview not mounted yet.',
      });
      return;
    }

    try {
      if (cmd.action === 'navigate' && cmd.url) {
        const target = normalizeUrl(cmd.url);
        setUrlInput(target);
        setCurrentUrl(target);
        await new Promise<void>((resolve) => {
          const timer = setTimeout(() => resolve(), 9000);
          const done = () => {
            clearTimeout(timer);
            wv.removeEventListener('did-stop-loading', done);
            resolve();
          };
          wv.addEventListener('did-stop-loading', done);
          wv.loadURL(target);
        });
        const text = await wv.executeJavaScript(
          'JSON.stringify({ url: location.href, title: document.title, text: (document.body?.innerText || "").slice(0, 6000) })'
        );
        await window.openGravity.sendBrowserAgentResult({
          requestId: cmd.requestId,
          ok: true,
          output: String(text || `Navigated to ${target}`),
        });
        return;
      }

      if (cmd.action === 'read_page') {
        const resJson = await wv.executeJavaScript(
          'JSON.stringify({ url: location.href, title: document.title, text: (document.body?.innerText || "").slice(0, 12000) })'
        );
        let shotDataUrl: string | undefined;
        try {
          const img = await wv.capturePage();
          shotDataUrl = img?.toDataURL?.();
        } catch {}
        await window.openGravity.sendBrowserAgentResult({
          requestId: cmd.requestId,
          ok: true,
          output: String(resJson || ''),
          imageDataUrl: shotDataUrl,
        });
        return;
      }

      if (cmd.action === 'click' && cmd.selector) {
        const sel = JSON.stringify(cmd.selector);
        const clicked = await wv.executeJavaScript(
          `(() => { const el = document.querySelector(${sel}); if (!el) return "Selector not found"; el.click(); return "Clicked " + (${sel}); })()`
        );
        await window.openGravity.sendBrowserAgentResult({
          requestId: cmd.requestId,
          ok: !String(clicked).includes('not found'),
          output: String(clicked),
        });
        return;
      }

      if (cmd.action === 'type' && cmd.selector) {
        const sel = JSON.stringify(cmd.selector);
        const txt = JSON.stringify(cmd.text || '');
        const typed = await wv.executeJavaScript(
          `(() => { const el = document.querySelector(${sel}); if (!el) return "Selector not found"; el.focus(); el.value = ${txt}; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); return "Typed into " + (${sel}); })()`
        );
        await window.openGravity.sendBrowserAgentResult({
          requestId: cmd.requestId,
          ok: !String(typed).includes('not found'),
          output: String(typed),
        });
      }
    } catch (err: any) {
      await window.openGravity.sendBrowserAgentResult({
        requestId: cmd.requestId,
        ok: false,
        output: err?.message || String(err),
      });
    }
  };

  useEffect(() => {
    if (pendingCommand) {
      const cmd = pendingCommand;
      onClearPendingCommand?.();
      executeAgentCommand(cmd);
    }
  }, [pendingCommand]);

  const handleCapturePageToChat = async () => {
    const wv = webviewRef.current;
    if (!wv) return;
    const atts: AttachmentItem[] = [];
    try {
      const img = await wv.capturePage();
      const dataUrl = img?.toDataURL?.();
      if (dataUrl) {
        atts.push({
          id: `browser-img-${Date.now()}`,
          name: `browser-${new URL(currentUrl).hostname}.png`,
          mimeType: 'image/png',
          size: dataUrl.length,
          dataUrl,
        });
      }
    } catch {}

    try {
      const extracted = await wv.executeJavaScript(
        '(document.body?.innerText || "").slice(0, 12000)'
      );
      if (extracted) {
        atts.push({
          id: `browser-txt-${Date.now()}`,
          name: `${pageTitle || 'page'}.txt`,
          mimeType: 'text/plain',
          size: String(extracted).length,
          textContent: `URL: ${currentUrl}\nTitle: ${pageTitle}\n\n${extracted}`,
          docMeta: { format: 'WEB' },
        });
      }
    } catch {}

    if (atts.length > 0) {
      onCaptureToChat(atts, `Analyze this web page (${currentUrl}): `);
    }
  };

  return (
    <aside className="flex h-full w-[45%] min-w-[380px] max-w-[56%] shrink-0 flex-col border-l border-claude-border bg-claude-sidebar">
      {/* Toolbar */}
      <div className="flex items-center gap-1.5 border-b border-claude-border px-3 py-2">
        <button
          type="button"
          onClick={() => webviewRef.current?.goBack?.()}
          aria-label="Browser back"
          className="rounded-lg p-1.5 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => webviewRef.current?.goForward?.()}
          aria-label="Browser forward"
          className="rounded-lg p-1.5 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
        >
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => webviewRef.current?.reload?.()}
          aria-label="Reload page"
          className="rounded-lg p-1.5 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin text-claude-accent" /> : <RotateCw className="h-3.5 w-3.5" />}
        </button>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            navigateTo(urlInput);
          }}
          className="flex min-w-0 flex-1 items-center gap-1.5 rounded-lg border border-claude-border bg-claude-input px-2.5 py-1"
        >
          <Globe className="h-3.5 w-3.5 shrink-0 text-claude-textMuted" />
          <input
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            aria-label="Browser URL"
            className="min-w-0 flex-1 bg-transparent font-mono text-xs text-claude-text focus:outline-none"
          />
        </form>

        <button
          type="button"
          onClick={handleCapturePageToChat}
          aria-label="Capture page screenshot and text to chat"
          className="inline-flex items-center gap-1 rounded-lg border border-claude-border bg-claude-surface px-2 py-1 text-[11px] font-medium text-claude-accent hover:bg-claude-surfaceHover"
        >
          <Camera className="h-3.5 w-3.5" />
          <span className="hidden xl:inline">Capture</span>
        </button>
        <button
          type="button"
          onClick={() => window.openGravity.openExternalUrl(currentUrl)}
          aria-label="Open in system browser"
          className="rounded-lg p-1.5 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
        >
          <ExternalLink className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close browser pane"
          className="rounded-lg p-1.5 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Quick Bookmarks */}
      <div className="flex items-center gap-1.5 overflow-x-auto border-b border-claude-border bg-claude-bg/40 px-3 py-1.5 text-[11px]">
        {BOOKMARKS.map((bm) => (
          <button
            key={bm.url}
            type="button"
            onClick={() => navigateTo(bm.url)}
            className="shrink-0 rounded-md border border-claude-border bg-claude-surface px-2 py-0.5 text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text"
          >
            {bm.label}
          </button>
        ))}
      </div>

      {/* Webview Canvas */}
      <div className="relative flex-1 bg-white">
        <webview
          ref={webviewRef}
          src="https://duckduckgo.com"
          allowpopups
          className="h-full w-full"
        />
      </div>
    </aside>
  );
};
