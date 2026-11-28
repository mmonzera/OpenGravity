import { ArtifactItem } from '../types';

export type ViewportPreset = 'desktop' | 'tablet' | 'mobile' | 'square';

export const VIEWPORT_DIMENSIONS: Record<
  ViewportPreset,
  { width: number; height: number; label: string; shortLabel: string }
> = {
  desktop: { width: 1200, height: 800, label: 'Desktop · 1200×800', shortLabel: '1200×800' },
  tablet: { width: 768, height: 1024, label: 'Tablet · 768×1024', shortLabel: '768×1024' },
  mobile: { width: 390, height: 844, label: 'Mobile · 390×844', shortLabel: '390×844' },
  square: { width: 560, height: 560, label: 'Square · 560×560', shortLabel: '560×560' },
};

export function resolveArtboardDimensions(
  viewport?: ArtifactItem['viewport'],
  type?: ArtifactItem['type']
): { width: number; height: number; label: string; shortLabel: string; preset: ViewportPreset } {
  if (viewport && viewport !== 'auto' && viewport in VIEWPORT_DIMENSIONS) {
    const preset = viewport as ViewportPreset;
    return { ...VIEWPORT_DIMENSIONS[preset], preset };
  }
  const fallback: ViewportPreset = type === 'svg' ? 'square' : 'desktop';
  return { ...VIEWPORT_DIMENSIONS[fallback], preset: fallback };
}

export interface InspectedElementInfo {
  artifactId: string;
  artifactTitle: string;
  tagName: string;
  id?: string;
  className?: string;
  textPreview: string;
  selectorPath: string;
  outerHTMLSnippet: string;
}

export function buildBridgeAndInspectorScript(
  artifactId: string,
  artifactTitle: string,
  initialInspect = false
): string {
  const safeId = JSON.stringify(artifactId);
  const safeTitle = JSON.stringify(artifactTitle || 'Artifact');
  return `<script>
(function(){
  const AID = ${safeId};
  const ATITLE = ${safeTitle};
  const pending = new Map();
  let seq = 1;
  let inspectEnabled = ${Boolean(initialInspect)};
  let hoveredEl = null;
  let overlayBox = null;
  let overlayTag = null;
  let errBannerShown = false;

  function ensureOverlay() {
    if (overlayBox) return;
    overlayBox = document.createElement('div');
    overlayBox.setAttribute('data-og-inspector', 'box');
    overlayBox.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483646;border:2px solid #7C5CFF;background:rgba(124,92,255,0.10);border-radius:4px;transition:all 60ms ease;display:none;box-shadow:0 0 0 1px rgba(34,211,238,0.35);';
    overlayTag = document.createElement('div');
    overlayTag.setAttribute('data-og-inspector', 'tag');
    overlayTag.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483647;background:#070B14;color:#E8ECF5;border:1px solid #7C5CFF;font:600 10px/1.2 ui-monospace,monospace;padding:3px 6px;border-radius:4px;white-space:nowrap;display:none;box-shadow:0 4px 12px rgba(0,0,0,0.4);';
    (document.body || document.documentElement).appendChild(overlayBox);
    (document.body || document.documentElement).appendChild(overlayTag);
  }

  function hideOverlay() {
    if (overlayBox) overlayBox.style.display = 'none';
    if (overlayTag) overlayTag.style.display = 'none';
  }

  function buildSelectorPath(el) {
    const parts = [];
    let cur = el;
    let depth = 0;
    while (cur && cur.nodeType === 1 && depth < 5 && cur.tagName.toLowerCase() !== 'html') {
      let part = cur.tagName.toLowerCase();
      if (cur.id) {
        parts.unshift('#' + cur.id);
        break;
      }
      if (typeof cur.className === 'string' && cur.className.trim()) {
        const cls = cur.className.trim().split(/\\s+/).slice(0, 2).join('.');
        if (cls) part += '.' + cls;
      }
      parts.unshift(part);
      cur = cur.parentElement;
      depth += 1;
    }
    return parts.join(' > ');
  }

  function updateCursor() {
    if (!document.documentElement) return;
    document.documentElement.style.cursor = inspectEnabled ? 'crosshair' : '';
    if (!inspectEnabled) hideOverlay();
  }

  window.addEventListener('message', function(ev){
    const d = ev.data;
    if (!d) return;
    if (d.channel === 'opengravity-canvas-cmd' && d.cmd === 'set-inspect') {
      inspectEnabled = Boolean(d.enabled);
      updateCursor();
      return;
    }
    if (d.channel === 'opengravity-artifact-res') {
      const p = pending.get(d.reqId);
      if (!p) return;
      pending.delete(d.reqId);
      if (d.ok) p.resolve(d.data); else p.reject(new Error(d.error || 'Artifact bridge error'));
    }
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

  document.addEventListener('mousemove', function(e){
    if (!inspectEnabled) return;
    const target = document.elementFromPoint(e.clientX, e.clientY);
    if (!target || (target.getAttribute && target.getAttribute('data-og-inspector'))) {
      hideOverlay();
      return;
    }
    hoveredEl = target;
    ensureOverlay();
    const r = target.getBoundingClientRect();
    overlayBox.style.display = 'block';
    overlayBox.style.left = r.left + 'px';
    overlayBox.style.top = r.top + 'px';
    overlayBox.style.width = Math.max(4, r.width) + 'px';
    overlayBox.style.height = Math.max(4, r.height) + 'px';
    const cls = typeof target.className === 'string' && target.className.trim()
      ? '.' + target.className.trim().split(/\\s+/).slice(0, 2).join('.')
      : '';
    overlayTag.textContent = '<' + target.tagName.toLowerCase() + cls + '>';
    overlayTag.style.display = 'block';
    overlayTag.style.left = Math.max(4, r.left) + 'px';
    overlayTag.style.top = Math.max(4, r.top > 24 ? r.top - 22 : r.bottom + 4) + 'px';
  }, true);

  document.addEventListener('click', function(e){
    if (!inspectEnabled) return;
    const target = hoveredEl || document.elementFromPoint(e.clientX, e.clientY);
    if (!target || (target.getAttribute && target.getAttribute('data-og-inspector'))) return;
    e.preventDefault();
    e.stopPropagation();
    ensureOverlay();
    overlayBox.style.borderColor = '#22D3EE';
    setTimeout(function(){ if (overlayBox) overlayBox.style.borderColor = '#7C5CFF'; }, 400);
    const outerHtml = (target.outerHTML || '').slice(0, 500);
    const textPreview = (target.innerText || target.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 120);
    window.parent.postMessage({
      channel: 'opengravity-artifact',
      artifactId: AID,
      op: 'inspect:select',
      payload: {
        artifactId: AID,
        artifactTitle: ATITLE,
        tagName: target.tagName.toLowerCase(),
        id: target.id || undefined,
        className: typeof target.className === 'string' ? target.className : undefined,
        textPreview: textPreview,
        selectorPath: buildSelectorPath(target),
        outerHTMLSnippet: outerHtml
      }
    }, '*');
  }, true);

  function showRuntimeError(msg) {
    if (errBannerShown || !msg) return;
    errBannerShown = true;
    const mount = document.body || document.documentElement;
    if (!mount) return;
    const bar = document.createElement('div');
    bar.setAttribute('data-og-inspector', 'error');
    bar.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483647;background:#1A1416;border:1px solid rgba(248,113,113,0.45);color:#FECACA;border-radius:10px;padding:10px 12px;font:12px/1.4 ui-sans-serif,system-ui,sans-serif;display:flex;align-items:center;justify-content:space-between;gap:10px;box-shadow:0 12px 32px rgba(0,0,0,0.45);';
    const textSpan = document.createElement('span');
    textSpan.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;min-width:0;';
    textSpan.textContent = 'Preview error: ' + String(msg).slice(0, 180);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Ask AI to Fix';
    btn.style.cssText = 'background:#7C5CFF;color:#fff;border:0;border-radius:6px;padding:5px 10px;font-weight:600;cursor:pointer;flex-shrink:0;font-size:11px;';
    btn.onclick = function(){
      window.parent.postMessage({
        channel: 'opengravity-artifact',
        artifactId: AID,
        op: 'ai:fix-error',
        payload: { artifactId: AID, title: ATITLE, error: String(msg) }
      }, '*');
    };
    bar.appendChild(textSpan);
    bar.appendChild(btn);
    mount.appendChild(bar);
  }

  window.addEventListener('wheel', function(e){
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      window.parent.postMessage({
        channel: 'opengravity-artifact',
        artifactId: AID,
        op: 'canvas:wheel',
        payload: {
          deltaX: e.deltaX,
          deltaY: e.deltaY,
          deltaMode: e.deltaMode,
          ctrlKey: true,
          clientX: e.clientX,
          clientY: e.clientY
        }
      }, '*');
    }
  }, { passive: false, capture: true });

  window.addEventListener('error', function(ev){
    if (ev && ev.message) showRuntimeError(ev.message);
  });
  window.addEventListener('unhandledrejection', function(ev){
    const r = ev && ev.reason;
    showRuntimeError(r && r.message ? r.message : String(r || 'Unhandled promise rejection'));
  });
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', updateCursor);
  } else {
    updateCursor();
  }
})();
</script>`;
}

const IMPORT_MAP_KEYS = new Set([
  'react',
  'react-dom',
  'react-dom/client',
  'react/jsx-runtime',
  'lucide-react',
  'framer-motion',
  'recharts',
  'clsx',
]);

function prepareReactModuleSource(rawCode: string): string {
  // 1. Strip CSS imports that cannot be fetched inside srcdoc sandbox
  let code = rawCode.replace(/^\s*import\s+['"][^'"]+\.(css|scss|sass|less)['"];?\s*$/gm, '');

  // 2. Rewrite non-importmap bare package imports (e.g. canvas-confetti, date-fns) -> https://esm.sh/...
  code = code.replace(
    /(\bfrom\s+['"]|\bimport\s+['"])([^'"./][^'"]*)(['"])/g,
    (full, prefix, pkg, suffix) => {
      if (pkg.startsWith('http://') || pkg.startsWith('https://') || IMPORT_MAP_KEYS.has(pkg)) {
        return full;
      }
      return `${prefix}https://esm.sh/${pkg}?deps=react@18.3.1,react-dom@18.3.1${suffix}`;
    }
  );

  // 3. Collect what is already imported from 'react' to avoid duplicate identifier declarations
  let reactImportSection = '';
  const reactImportMatches = code.matchAll(/import\s+([^;]+?)\s+from\s+['"]react['"]\s*;?/g);
  for (const m of reactImportMatches) {
    reactImportSection += ' ' + m[1];
  }
  const hasReactDefault = /\bimport\s+React\b|\bimport\s+\*\s+as\s+React\b/.test(code);
  const missingHooks = [
    'useState',
    'useEffect',
    'useMemo',
    'useRef',
    'useCallback',
    'useReducer',
    'useContext',
    'createContext',
    'forwardRef',
  ].filter((h) => !new RegExp(`\\b${h}\\b`).test(reactImportSection));

  const headerLines: string[] = [];
  if (!hasReactDefault) {
    headerLines.push(`import React from 'react';`);
  }
  if (missingHooks.length > 0) {
    headerLines.push(`const { ${missingHooks.join(', ')} } = React;`);
  }

  // 4. Rewrite `export default` safely to a local variable and mount via ErrorBoundary
  const hasExportDefault = /\bexport\s+default\b/.test(code);
  if (hasExportDefault) {
    // Handle `export default function Foo()` or `export default class Foo` or `export default () => ...`
    code = code.replace(/\bexport\s+default\s+/, 'const __OG_DEFAULT_EXPORT__ = ');
  }

  const footer = `
import { createRoot as __ogCreateRoot } from 'react-dom/client';
class __OGErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    if (this.state.error) {
      return React.createElement('div', {
        style: { padding: 24, fontFamily: 'Inter, system-ui, sans-serif', color: '#FECACA', background: '#1A1416', minHeight: '100vh' }
      }, React.createElement('h3', { style: { margin: '0 0 8px', fontSize: 15, fontWeight: 600 } }, 'Component Render Error'),
         React.createElement('pre', { style: { whiteSpace: 'pre-wrap', fontSize: 12, opacity: 0.9 } }, String(this.state.error && this.state.error.message || this.state.error)));
    }
    return this.props.children;
  }
}
const __OGTargetComp = typeof __OG_DEFAULT_EXPORT__ !== 'undefined'
  ? __OG_DEFAULT_EXPORT__
  : (typeof App !== 'undefined' ? App : (typeof Component !== 'undefined' ? Component : () => React.createElement('div', { className: 'p-6 text-red-600' }, 'No default export or App component found')));
const __ogRootEl = document.getElementById('root');
if (__ogRootEl) {
  __ogCreateRoot(__ogRootEl).render(React.createElement(__OGErrorBoundary, null, React.createElement(__OGTargetComp)));
}
`;

  return [...headerLines, code, footer].join('\n');
}

export function buildArtifactHtml(
  active: ArtifactItem,
  options: { includeBridge?: boolean; inspectMode?: boolean } = {}
): string {
  const includeBridge = options.includeBridge !== false;
  const inspectMode = Boolean(options.inspectMode);
  const bridgeTag = includeBridge
    ? buildBridgeAndInspectorScript(active.id, active.title, inspectMode)
    : '';

  if (active.type === 'html') {
    if (active.content.toLowerCase().includes('<html')) {
      if (!bridgeTag) return active.content;
      if (/<head[^>]*>/i.test(active.content)) {
        return active.content.replace(/<head[^>]*>/i, (m) => `${m}\n${bridgeTag}`);
      }
      return active.content.replace(/<html[^>]*>/i, (m) => `${m}\n<head>${bridgeTag}</head>`);
    }
    return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
${bridgeTag}
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700&display=swap" rel="stylesheet" />
<script src="https://cdn.tailwindcss.com"></script>
<style>body{font-family:'Inter',system-ui,sans-serif;margin:0;background:#ffffff;color:#141413;}</style>
</head>
<body>${active.content}</body>
</html>`;
  }

  if (active.type === 'svg') {
    return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
${bridgeTag}
<style>
  html,body{margin:0;height:100%;width:100%;}
  body{display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 50% 45%,#202229 0%,#141519 100%);padding:24px;box-sizing:border-box;}
  svg{max-width:92%;max-height:92%;width:auto;height:auto;filter:drop-shadow(0 18px 38px rgba(0,0,0,0.45));}
</style>
</head>
<body>${active.content}</body>
</html>`;
  }

  if (active.type === 'mermaid') {
    const escaped = active.content.replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
${bridgeTag}
<script type="module">
  import mermaid from 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs';
  mermaid.initialize({ startOnLoad: true, theme: 'dark' });
</script>
</head>
<body style="margin:0;padding:24px;background:#1E1F24;min-height:100vh;display:flex;align-items:center;justify-content:center;box-sizing:border-box;">
  <div class="mermaid">${escaped}</div>
</body>
</html>`;
  }

  if (active.type === 'react') {
    const preparedModule = prepareReactModuleSource(active.content);
    const safeSourceJson = JSON.stringify(preparedModule).replace(/<\//g, '<\\/');

    return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
${bridgeTag}
<script type="importmap">
{
  "imports": {
    "react": "https://esm.sh/react@18.3.1",
    "react-dom": "https://esm.sh/react-dom@18.3.1",
    "react-dom/client": "https://esm.sh/react-dom@18.3.1/client",
    "react/jsx-runtime": "https://esm.sh/react@18.3.1/jsx-runtime",
    "lucide-react": "https://esm.sh/lucide-react@0.468.0?deps=react@18.3.1",
    "framer-motion": "https://esm.sh/framer-motion@11.15.0?deps=react@18.3.1,react-dom@18.3.1",
    "recharts": "https://esm.sh/recharts@2.15.0?deps=react@18.3.1,react-dom@18.3.1",
    "clsx": "https://esm.sh/clsx@2.1.1"
  }
}
</script>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700&display=swap" rel="stylesheet" />
<script src="https://cdn.tailwindcss.com"></script>
<script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>
<style>body{margin:0;background:#ffffff;font-family:'Inter',system-ui,sans-serif;}</style>
</head>
<body>
<div id="root"></div>
<script>
(function(){
  try {
    var src = ${safeSourceJson};
    if (typeof Babel === 'undefined') {
      throw new Error('Babel compiler failed to load. Check internet connectivity for CDN preview.');
    }
    var compiled = Babel.transform(src, {
      filename: 'App.tsx',
      presets: [['react', { runtime: 'classic' }], 'typescript']
    }).code;
    var mod = document.createElement('script');
    mod.type = 'module';
    mod.textContent = compiled;
    document.body.appendChild(mod);
  } catch (err) {
    window.dispatchEvent(new ErrorEvent('error', { message: err && err.message ? err.message : String(err) }));
    var rootEl = document.getElementById('root');
    if (rootEl) {
      rootEl.innerHTML = '<pre style="padding:20px;color:#FCA5A5;background:#1A1416;min-height:100vh;margin:0;font-family:ui-monospace,monospace;font-size:12px;white-space:pre-wrap;">' +
        String(err && err.stack || err).replace(/</g, '&lt;') + '</pre>';
    }
  }
})();
</script>
</body>
</html>`;
  }

  return '';
}

export function buildStitchBoardExportHtml(title: string, frames: ArtifactItem[]): string {
  const safeTitle = title.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const cards = frames
    .map((f) => {
      const dims = resolveArtboardDimensions(f.viewport, f.type);
      const htmlDoc = buildArtifactHtml(f, { includeBridge: false, inspectMode: false })
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;');
      const escTitle = f.title.replace(/</g, '&lt;').replace(/>/g, '&gt;');
      return `<section class="frame">
        <header class="frame-head">
          <span class="title">${escTitle}</span>
          <span class="meta">${f.type.toUpperCase()} · v${f.version} · ${dims.width}×${dims.height}</span>
        </header>
        <iframe sandbox="allow-scripts" srcdoc="${htmlDoc}" style="width:${dims.width}px;height:${dims.height}px;"></iframe>
      </section>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${safeTitle} — OpenGravity Stitch Canvas</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;background:#0A0D14;background-image:radial-gradient(rgba(168,178,200,0.12) 1px,transparent 1px);background-size:20px 20px;color:#ECF0F8;font-family:Inter,system-ui,sans-serif;min-height:100vh}
  .topbar{position:sticky;top:0;z-index:20;display:flex;align-items:center;justify-content:space-between;padding:12px 20px;background:rgba(10,13,20,0.88);backdrop-filter:blur(10px);border-bottom:1px solid rgba(255,255,255,0.08)}
  .board{display:flex;align-items:flex-start;gap:48px;padding:40px;overflow-x:auto}
  .frame{flex:0 0 auto;display:flex;flex-direction:column;gap:10px}
  .frame-head{display:flex;align-items:center;justify-content:space-between;font-size:12px;color:#A1A8B8}
  .frame-head .title{font-weight:600;color:#F1F5F9}
  .frame-head .meta{font-family:ui-monospace,monospace;font-size:11px;opacity:0.8}
  iframe{border:1px solid rgba(255,255,255,0.12);border-radius:14px;background:#fff;box-shadow:0 24px 60px rgba(0,0,0,0.45)}
</style>
</head>
<body>
  <div class="topbar">
    <strong>${safeTitle}</strong>
    <span style="font-size:12px;color:#94A3B8">${frames.length} Artboard(s) · Exported from OpenGravity Canvas</span>
  </div>
  <main class="board">${cards}</main>
</body>
</html>`;
}
