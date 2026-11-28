import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  LayoutGrid,
  Monitor,
  Tablet,
  Smartphone,
  Square as SquareIcon,
  MousePointer,
  MousePointerClick,
  Hand,
  ZoomIn,
  ZoomOut,
  Scan,
  Sparkles,
  Send,
  FileCode2,
  Columns3,
  History,
} from 'lucide-react';
import { marked } from 'marked';
import { ArtifactItem } from '../types';
import {
  buildArtifactHtml,
  buildStitchBoardExportHtml,
  InspectedElementInfo,
  resolveArtboardDimensions,
  VIEWPORT_DIMENSIONS,
  ViewportPreset,
} from '../utils/artifactRenderer';

export interface ArtifactPanelProps {
  artifacts: ArtifactItem[];
  activeArtifactId: string | null;
  activeModel?: string;
  isStreaming?: boolean;
  onSelectArtifact: (id: string) => void;
  onUpdateArtifact?: (artifactId: string, newContent: string) => void;
  onAskAi?: (prompt: string) => void;
  onRunInSandbox?: (language: 'javascript' | 'python', code: string) => void;
  onNotify?: (kind: 'success' | 'error' | 'info', title: string, desc?: string) => void;
  onClose: () => void;
}

type StudioTab = 'canvas' | 'preview' | 'code' | 'edit';
type CanvasLayoutMode = 'screens' | 'responsive' | 'iterations';
type PreviewWidthMode = 'fluid' | 'desktop' | 'tablet' | 'mobile';

const STARTER_DESIGN_CARDS = [
  {
    id: 'saas-flow',
    title: 'SaaS Analytics Flow (3 Screens)',
    badge: 'Multi-Screen',
    desc: 'Overview dashboard, team billing table & settings drawer side-by-side.',
    prompt:
      'Design a 3-screen SaaS Analytics web app flow in React + Tailwind with lucide-react icons (1: Overview Dashboard, 2: Billing & Usage, 3: Workspace Settings). Emit each screen as its own <antArtifact> with distinct identifier and viewport="desktop" so they render side-by-side on the Design Canvas.',
  },
  {
    id: 'mobile-fintech',
    title: 'Mobile Fintech Trio (iOS)',
    badge: 'Mobile 390px',
    desc: 'Wallet balance, instant transfer sheet & analytics card screens.',
    prompt:
      'Create a sleek 3-screen Mobile Fintech banking app (Home Wallet, Quick Transfer, Spending Insights) in React + Tailwind with dark/deep-slate aesthetic and realistic data. Emit 3 <antArtifact> blocks with viewport="mobile".',
  },
  {
    id: 'landing-variants',
    title: 'Landing Hero (3 Style Variants)',
    badge: '3 Options',
    desc: 'Minimal editorial, high-contrast dark neon & warm glassmorphism.',
    prompt:
      'Create 3 visually distinct Landing Hero options for a next-gen AI developer tool (Option A: Swiss Minimal Light, Option B: Deep Field Obsidian Gradient, Option C: Editorial Warm Paper). Emit 3 <antArtifact> HTML/Tailwind blocks with distinct identifiers and viewport="desktop".',
  },
  {
    id: 'brand-svgs',
    title: 'Brand Icon & Badge Explorations',
    badge: 'Vector SVG',
    desc: 'Compare crisp scalable geometric SVG marks side-by-side.',
    prompt:
      'Design 3 distinct geometric SVG brand logo concepts for an AI coding studio (Concept 1: Orbital Arc, Concept 2: Isometric Cube, Concept 3: Kinetic Monogram). Emit each as its own <antArtifact type="image/svg+xml" viewport="square">.',
  },
];

interface DraftingTelemetry {
  hasTokens: boolean;
  hasHeader: boolean;
  hasHeroOrMain: boolean;
  hasAssetsOrCards: boolean;
  hasLogic: boolean;
  phaseLabel: string;
  tailLines: string[];
  hasRenderableBody: boolean;
}

function deriveDraftingTelemetry(art: ArtifactItem): DraftingTelemetry {
  const content = art.content || '';
  const hasTokens = /<style|@import|tailwind|className=|viewBox=/i.test(content);
  const hasHeader = /<(nav|header)\b/i.test(content);
  const hasHeroOrMain = /<(main|section|h1|svg|path|g)\b/i.test(content);
  const hasAssetsOrCards = /<(img|grid|article|card|canvas|footer)\b|opengravity-asset:\/\//i.test(content);
  const hasLogic = /<script|useState|useEffect|addEventListener|onClick|transition/i.test(content);

  let phaseLabel = 'Drafting interface architecture...';
  if (hasLogic) phaseLabel = 'Wiring interactive states & motion...';
  else if (hasAssetsOrCards) phaseLabel = 'Composing visual cards & media assets...';
  else if (hasHeroOrMain) phaseLabel = 'Laying out hero & primary surfaces...';
  else if (hasHeader) phaseLabel = 'Structuring navigation & header chrome...';
  else if (hasTokens) phaseLabel = 'Establishing typography & color tokens...';

  const nonEmpty = content
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);
  const tailLines = nonEmpty.slice(-2).map((l) => (l.length > 74 ? `${l.slice(0, 71)}...` : l));

  const hasRenderableBody =
    art.type !== 'react' &&
    ((/<body[\s>]/i.test(content) && content.length > 260) ||
      (art.type === 'svg' && /<svg[\s>]/i.test(content) && content.length > 140));

  return {
    hasTokens,
    hasHeader,
    hasHeroOrMain,
    hasAssetsOrCards,
    hasLogic,
    phaseLabel,
    tailLines,
    hasRenderableBody,
  };
}

interface LiveDraftingOverlayProps {
  artifact: ArtifactItem;
  visible: boolean;
  fadingOut: boolean;
  canvasScale?: number;
}

const LiveDraftingOverlay: React.FC<LiveDraftingOverlayProps> = ({
  artifact,
  visible,
  fadingOut,
  canvasScale,
}) => {
  if (!visible) return null;
  const t = deriveDraftingTelemetry(artifact);
  const hudScale = canvasScale ? Math.min(1.35, Math.max(0.85, 0.72 / canvasScale)) : 1;
  const milestones = [
    { key: 'tokens', label: 'Tokens', done: t.hasTokens },
    { key: 'header', label: 'Header', done: t.hasHeader },
    { key: 'layout', label: 'Layout', done: t.hasHeroOrMain },
    { key: 'visuals', label: 'Visuals', done: t.hasAssetsOrCards },
    { key: 'logic', label: 'Logic', done: t.hasLogic },
  ];

  return (
    <div
      data-drafting-overlay="1"
      className={`pointer-events-none absolute inset-0 z-20 flex items-center justify-center overflow-hidden og-draft-veil ${
        t.hasRenderableBody
          ? 'bg-[#0A0D16]/48 backdrop-blur-[2px]'
          : 'bg-[#0A0D16]/90 backdrop-blur-md'
      } ${fadingOut ? 'scale-[0.985] opacity-0' : 'scale-100 opacity-100'}`}
      style={{
        backgroundImage: 'radial-gradient(rgba(168,178,200,0.10) 1px, transparent 1px)',
        backgroundSize: '18px 18px',
      }}
    >
      {/* Top laser sweep + vertical scanline */}
      <div className="agy-card-sweep absolute inset-0 pointer-events-none" />
      <div className="og-scanline" />

      {/* Centered Studio Blueprint HUD */}
      <div
        style={hudScale !== 1 ? { transform: `scale(${hudScale})` } : undefined}
        className="relative z-10 w-[min(88%,420px)] rounded-2xl border border-[#7C5CFF]/35 bg-[#0D101B]/95 p-4 text-left shadow-[0_24px_64px_rgba(0,0,0,0.68)] backdrop-blur-xl"
      >
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="agy-orbit-ring flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#7C5CFF]/15 text-[#A78BFA]">
              <Sparkles className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0">
              <div className="agy-shimmer-text truncate text-xs font-semibold">
                Drafting {artifact.title}
              </div>
              <div className="truncate text-[10.5px] text-[#94A3B8]">{t.phaseLabel}</div>
            </div>
          </div>
          <span className="shrink-0 rounded-md border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[10px] tabular-nums text-[#CBD5E1]">
            {artifact.lineCount || 1} lines
          </span>
        </div>

        {/* Live Miniature Blueprint Wireframe */}
        <div className="mt-3 space-y-2 rounded-xl border border-white/10 bg-[#080A12] p-3">
          {/* Header zone */}
          <div
            className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 transition-colors duration-200 ${
              t.hasHeader
                ? 'border-[#7C5CFF]/50 bg-[#7C5CFF]/12'
                : 'og-blueprint-bar border-white/10 bg-white/[0.03]'
            }`}
          >
            <div className="h-2 w-12 rounded-full bg-white/25" />
            <div className="flex gap-1.5">
              <div className="h-1.5 w-6 rounded-full bg-white/15" />
              <div className="h-1.5 w-6 rounded-full bg-white/15" />
              <div className="h-2 w-8 rounded-full bg-[#22D3EE]/40" />
            </div>
          </div>

          {/* Hero zone */}
          <div
            className={`rounded-lg border p-2.5 transition-colors duration-200 ${
              t.hasHeroOrMain
                ? 'border-[#22D3EE]/45 bg-[#22D3EE]/10'
                : 'og-blueprint-bar border-white/10 bg-white/[0.025]'
            }`}
            style={{ animationDelay: '80ms' }}
          >
            <div className="h-2.5 w-2/3 rounded-full bg-white/25" />
            <div className="mt-1.5 h-1.5 w-4/5 rounded-full bg-white/15" />
            <div className="mt-2.5 flex gap-2">
              <div className="h-3.5 w-14 rounded-full bg-gradient-to-r from-[#7C5CFF]/70 to-[#22D3EE]/70" />
              <div className="h-3.5 w-12 rounded-full border border-white/15 bg-white/5" />
            </div>
          </div>

          {/* 3-Column Feature / Asset Grid */}
          <div className="grid grid-cols-3 gap-2">
            {[0, 1, 2].map((colIdx) => (
              <div
                key={colIdx}
                className={`h-8 rounded-lg border transition-colors duration-200 ${
                  t.hasAssetsOrCards
                    ? 'border-[#7C5CFF]/40 bg-[#7C5CFF]/10'
                    : 'og-blueprint-bar border-white/10 bg-white/[0.02]'
                }`}
                style={{ animationDelay: `${(colIdx + 1) * 70}ms` }}
              />
            ))}
          </div>
        </div>

        {/* 5 Milestone Pills */}
        <div className="mt-2.5 flex flex-wrap items-center gap-1">
          {milestones.map((m) => (
            <span
              key={m.key}
              className={`rounded-md px-1.5 py-0.5 text-[9.5px] font-medium transition-colors duration-200 ${
                m.done
                  ? 'border border-[#22D3EE]/40 bg-[#22D3EE]/12 text-[#67E8F9]'
                  : 'border border-white/5 bg-white/[0.03] text-[#64748B]'
              }`}
            >
              {m.done ? '✓ ' : ''}
              {m.label}
            </span>
          ))}
        </div>

        {/* Live 2-Line Code Stream Strip */}
        <div className="mt-2.5 overflow-hidden rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 font-mono text-[10px] leading-relaxed text-[#94A3B8]">
          {t.tailLines.length > 0 ? (
            t.tailLines.map((line, idx) => (
              <div key={idx} className="truncate">
                {line}
                {idx === t.tailLines.length - 1 && (
                  <span className="agy-streaming-caret" aria-hidden="true" />
                )}
              </div>
            ))
          ) : (
            <div className="flex items-center">
              <span>Initializing canvas frame...</span>
              <span className="agy-streaming-caret" aria-hidden="true" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface ArtboardPreviewSurfaceProps {
  artifact: ArtifactItem;
  includeBridge: boolean;
  inspectMode: boolean;
  iframeKey: string;
  iframeRef: React.Ref<HTMLIFrameElement>;
  iframeClassName: string;
  canvasScale?: number;
  onSettledChange?: (settled: boolean) => void;
}

const ArtboardPreviewSurface: React.FC<ArtboardPreviewSurfaceProps> = ({
  artifact,
  includeBridge,
  inspectMode,
  iframeKey,
  iframeRef,
  iframeClassName,
  canvasScale,
  onSettledChange,
}) => {
  const streaming = Boolean(artifact.isStreaming);
  const [throttledHtml, setThrottledHtml] = useState<string>(() =>
    streaming && artifact.type === 'react'
      ? ''
      : buildArtifactHtml(artifact, { includeBridge, inspectMode })
  );
  const [overlayVisible, setOverlayVisible] = useState(streaming);
  const [overlayFading, setOverlayFading] = useState(false);
  const [settledRing, setSettledRing] = useState(false);

  const lastRenderAtRef = useRef(0);
  const throttleTimerRef = useRef<number | null>(null);
  const prevStreamingRef = useRef(streaming);

  useEffect(() => {
    if (!streaming) {
      if (throttleTimerRef.current) {
        window.clearTimeout(throttleTimerRef.current);
        throttleTimerRef.current = null;
      }
      setThrottledHtml(buildArtifactHtml(artifact, { includeBridge, inspectMode }));
      lastRenderAtRef.current = Date.now();
      return;
    }

    if (artifact.type === 'react') {
      // Wait for complete TSX/JSX before Babel compilation to avoid transient syntax error flashes
      setThrottledHtml('');
      return;
    }

    const elapsed = Date.now() - lastRenderAtRef.current;
    const renderNow = () => {
      lastRenderAtRef.current = Date.now();
      setThrottledHtml(buildArtifactHtml(artifact, { includeBridge, inspectMode }));
    };

    if (elapsed >= 550) {
      renderNow();
    } else if (!throttleTimerRef.current) {
      throttleTimerRef.current = window.setTimeout(() => {
        throttleTimerRef.current = null;
        renderNow();
      }, 550 - elapsed);
    }

    return () => {
      if (throttleTimerRef.current) {
        window.clearTimeout(throttleTimerRef.current);
        throttleTimerRef.current = null;
      }
    };
  }, [artifact.content, artifact.version, artifact.type, streaming, includeBridge, inspectMode]);

  useEffect(() => {
    const wasStreaming = prevStreamingRef.current;
    prevStreamingRef.current = streaming;

    if (streaming) {
      setOverlayVisible(true);
      setOverlayFading(false);
      setSettledRing(false);
      onSettledChange?.(false);
      return;
    }

    if (wasStreaming && !streaming) {
      setOverlayFading(true);
      setSettledRing(true);
      onSettledChange?.(true);
      const fadeTimer = window.setTimeout(() => {
        setOverlayVisible(false);
        setOverlayFading(false);
      }, 280);
      const settleTimer = window.setTimeout(() => {
        setSettledRing(false);
        onSettledChange?.(false);
      }, 1100);
      return () => {
        window.clearTimeout(fadeTimer);
        window.clearTimeout(settleTimer);
      };
    }

    setOverlayVisible(false);
    setOverlayFading(false);
  }, [streaming]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0B0E17]">
      {throttledHtml && (
        <iframe
          ref={iframeRef}
          key={iframeKey}
          title={artifact.title}
          sandbox="allow-scripts"
          srcDoc={throttledHtml}
          className={iframeClassName}
        />
      )}

      <LiveDraftingOverlay
        artifact={artifact}
        visible={overlayVisible}
        fadingOut={overlayFading}
        canvasScale={canvasScale}
      />

      {settledRing && (
        <div
          aria-hidden="true"
          className="og-settle-ring pointer-events-none absolute inset-0 z-30 rounded-[inherit]"
        />
      )}
    </div>
  );
};

export const ArtifactPanel: React.FC<ArtifactPanelProps> = ({
  artifacts,
  activeArtifactId,
  activeModel,
  isStreaming,
  onSelectArtifact,
  onUpdateArtifact,
  onAskAi,
  onRunInSandbox,
  onNotify,
  onClose,
}) => {
  const [tab, setTab] = useState<StudioTab>('preview');
  const [userPickedTab, setUserPickedTab] = useState(false);
  const [canvasLayout, setCanvasLayout] = useState<CanvasLayoutMode>('screens');
  const [previewWidth, setPreviewWidth] = useState<PreviewWidthMode>('fluid');
  const [panelWidthPx, setPanelWidthPx] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(false);

  const [copied, setCopied] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [draftCode, setDraftCode] = useState('');
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [publishing, setPublishing] = useState(false);

  // Canvas Pan & Zoom
  const [zoom, setZoom] = useState(0.55);
  const [pan, setPan] = useState({ x: 36, y: 28 });
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const panRef = useRef(pan);
  panRef.current = pan;
  const [panTool, setPanTool] = useState(false);
  const [spacePressed, setSpacePressed] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(null);
  const [interactiveFrameKey, setInteractiveFrameKey] = useState<string | null>(null);

  // Per-frame viewport overrides (keyed by artifact id)
  const [viewportOverrides, setViewportOverrides] = useState<Record<string, ViewportPreset>>({});
  const [settledArtIds, setSettledArtIds] = useState<Record<string, boolean>>({});

  // Point-to-Edit Inspector state
  const [inspectMode, setInspectMode] = useState(false);
  const [inspectedEl, setInspectedEl] = useState<InspectedElementInfo | null>(null);
  const [inspectPrompt, setInspectPrompt] = useState('');

  const panelRef = useRef<HTMLElement>(null);
  const canvasViewportRef = useRef<HTMLDivElement>(null);
  const iframeMapRef = useRef<Map<string, HTMLIFrameElement>>(new Map());
  const prevScreenCountRef = useRef(0);

  const registerIframe = useCallback(
    (key: string) => (el: HTMLIFrameElement | null) => {
      if (el) {
        iframeMapRef.current.set(key, el);
      } else {
        iframeMapRef.current.delete(key);
      }
    },
    []
  );

  const active = useMemo(
    () => artifacts.find((a) => a.id === activeArtifactId) || artifacts[artifacts.length - 1] || null,
    [artifacts, activeArtifactId]
  );

  const visualArtifacts = useMemo(
    () => artifacts.filter((a) => ['html', 'react', 'svg', 'mermaid'].includes(a.type)),
    [artifacts]
  );
  const canCanvasMode = visualArtifacts.length > 0;

  // Group by logical screen (identifier || title) and pick latest version for "Screens" mode
  const latestScreenFrames = useMemo(() => {
    const groups = new Map<string, { latest: ArtifactItem; versions: ArtifactItem[] }>();
    for (const art of visualArtifacts) {
      const key = (art.identifier || art.title || art.id).toLowerCase();
      const existing = groups.get(key);
      if (!existing) {
        groups.set(key, { latest: art, versions: [art] });
      } else {
        existing.versions.push(art);
        if (art.version >= existing.latest.version) {
          existing.latest = art;
        }
      }
    }
    return Array.from(groups.values());
  }, [visualArtifacts]);

  const activeVersions = useMemo(() => {
    if (!active) return [];
    const key = (active.identifier || active.title || active.id).toLowerCase();
    return visualArtifacts.filter(
      (a) => (a.identifier || a.title || a.id).toLowerCase() === key
    );
  }, [visualArtifacts, active]);

  // Auto-select Canvas mode when >= 2 visual screens exist and user hasn't manually forced another mode
  useEffect(() => {
    const count = latestScreenFrames.length;
    if (count >= 2 && prevScreenCountRef.current < 2 && !userPickedTab) {
      setTab('canvas');
      setExpanded(true);
    } else if (count === 1 && prevScreenCountRef.current === 0 && !userPickedTab) {
      setTab('preview');
    } else if (artifacts.length > 0 && visualArtifacts.length === 0 && !userPickedTab) {
      setTab(artifacts[artifacts.length - 1].type === 'markdown' ? 'preview' : 'code');
    }
    prevScreenCountRef.current = count;
  }, [latestScreenFrames.length, artifacts.length, visualArtifacts.length, userPickedTab]);

  // Reset user override if artifacts cleared completely
  useEffect(() => {
    if (artifacts.length === 0) {
      setUserPickedTab(false);
      setInspectedEl(null);
      setInspectMode(false);
    }
  }, [artifacts.length]);

  useEffect(() => {
    if (active) {
      setDraftCode(active.content);
    }
  }, [active?.id, active?.content]);

  // Keyboard Space-to-pan helper when inside canvas
  useEffect(() => {
    if (tab !== 'canvas') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === 'Space' &&
        !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName || '')
      ) {
        setSpacePressed(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [tab]);

  // Cursor-centered Stitch Canvas zoom (reads live refs so rapid wheel events never lag or drift)
  const applyCanvasZoomAtClientPoint = useCallback(
    (deltaY: number, deltaMode: number, clientX: number, clientY: number) => {
      const vp = canvasViewportRef.current;
      if (!vp) return;
      const rect = vp.getBoundingClientRect();
      const cx = clientX - rect.left;
      const cy = clientY - rect.top;
      const pixels = deltaMode === 1 ? deltaY * 24 : deltaMode === 2 ? deltaY * 300 : deltaY;
      const clamped = Math.max(-160, Math.min(160, pixels));
      const factor = Math.exp(-clamped * 0.0022);
      const prevZ = zoomRef.current;
      const nextZ = Math.max(0.18, Math.min(2.2, Number((prevZ * factor).toFixed(3))));
      if (nextZ === prevZ) return;
      const prevPan = panRef.current;
      const worldX = (cx - prevPan.x) / prevZ;
      const worldY = (cy - prevPan.y) / prevZ;
      const nextPan = {
        x: Math.round(cx - worldX * nextZ),
        y: Math.round(cy - worldY * nextZ),
      };
      zoomRef.current = nextZ;
      panRef.current = nextPan;
      setZoom(nextZ);
      setPan(nextPan);
    },
    []
  );

  // Sync inspectMode into all mounted iframes whenever toggled
  useEffect(() => {
    for (const iframe of iframeMapRef.current.values()) {
      try {
        iframe.contentWindow?.postMessage(
          { channel: 'opengravity-canvas-cmd', cmd: 'set-inspect', enabled: inspectMode },
          '*'
        );
      } catch {}
    }
  }, [inspectMode, tab, canvasLayout, reloadNonce]);

  // PostMessage bridge for window.storage, window.openGravityAI, Point-to-Edit & Fix-Error
  useEffect(() => {
    const onMessage = async (ev: MessageEvent) => {
      const msg = ev.data;
      if (!msg || msg.channel !== 'opengravity-artifact') return;

      if (msg.op === 'canvas:wheel' && msg.payload && tab === 'canvas') {
        const p = msg.payload;
        let globalX = Number(p.clientX || 0);
        let globalY = Number(p.clientY || 0);
        for (const iframe of iframeMapRef.current.values()) {
          if (iframe.contentWindow === ev.source) {
            const r = iframe.getBoundingClientRect();
            globalX = r.left + globalX * zoomRef.current;
            globalY = r.top + globalY * zoomRef.current;
            break;
          }
        }
        applyCanvasZoomAtClientPoint(
          Number(p.deltaY || 0),
          Number(p.deltaMode || 0),
          globalX,
          globalY
        );
        return;
      }

      if (msg.op === 'inspect:select' && msg.payload) {
        const info = msg.payload as InspectedElementInfo;
        setInspectedEl(info);
        if (info.artifactId) onSelectArtifact(info.artifactId);
        return;
      }

      if (msg.op === 'ai:fix-error' && msg.payload) {
        const errText = String(msg.payload.error || 'Unknown render error');
        const artTitle = String(msg.payload.title || active?.title || 'Artifact');
        const targetArt = artifacts.find((a) => a.id === msg.payload.artifactId) || active;
        const idHint = targetArt?.identifier ? ` (identifier="${targetArt.identifier}")` : '';
        onAskAi?.(
          `Fix the runtime error in artifact "${artTitle}"${idHint}:\n\`${errText}\`\nReturn the updated <antArtifact> keeping the exact same identifier.`
        );
        return;
      }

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
  }, [active?.id, active?.title, activeModel, artifacts, onAskAi, onSelectArtifact, tab, applyCanvasZoomAtClientPoint]);

  // Build canvas frames depending on sub-layout mode
  const canvasEntries = useMemo(() => {
    if (canvasLayout === 'responsive' && active && ['html', 'react', 'svg', 'mermaid'].includes(active.type)) {
      const trio: ViewportPreset[] = ['desktop', 'tablet', 'mobile'];
      return trio.map((preset) => ({
        key: `${active.id}-resp-${preset}`,
        artifact: active,
        preset,
        labelSuffix: VIEWPORT_DIMENSIONS[preset].label.split(' · ')[0],
        versions: activeVersions,
        lockedViewport: true,
      }));
    }
    if (canvasLayout === 'iterations' && activeVersions.length > 0) {
      return activeVersions.map((ver) => {
        const ov = viewportOverrides[ver.id];
        const resolved = resolveArtboardDimensions(ov || ver.viewport, ver.type);
        return {
          key: `${ver.id}-iter`,
          artifact: ver,
          preset: resolved.preset,
          labelSuffix: `v${ver.version}`,
          versions: [ver],
          lockedViewport: false,
        };
      });
    }
    return latestScreenFrames.map(({ latest, versions }) => {
      const ov = viewportOverrides[latest.id];
      const resolved = resolveArtboardDimensions(ov || latest.viewport, latest.type);
      return {
        key: latest.id,
        artifact: latest,
        preset: resolved.preset,
        labelSuffix: versions.length > 1 ? `v${latest.version}` : '',
        versions,
        lockedViewport: false,
      };
    });
  }, [canvasLayout, active, activeVersions, latestScreenFrames, viewportOverrides]);

  // Fit zoom to show all canvas frames cleanly
  const handleFitCanvas = useCallback(() => {
    const vp = canvasViewportRef.current;
    if (!vp || canvasEntries.length === 0) {
      setZoom(0.6);
      setPan({ x: 32, y: 24 });
      return;
    }
    const gap = 56;
    const totalW =
      canvasEntries.reduce((sum, entry) => sum + VIEWPORT_DIMENSIONS[entry.preset].width, 0) +
      Math.max(0, canvasEntries.length - 1) * gap;
    const maxH = Math.max(...canvasEntries.map((e) => VIEWPORT_DIMENSIONS[e.preset].height));
    const availW = Math.max(280, vp.clientWidth - 72);
    const availH = Math.max(240, vp.clientHeight - 100);
    const fitZ = Math.max(0.22, Math.min(1.0, Math.min(availW / totalW, availH / (maxH + 44))));
    setZoom(Number(fitZ.toFixed(2)));
    setPan({
      x: Math.max(24, Math.round((vp.clientWidth - totalW * fitZ) / 2)),
      y: 36,
    });
  }, [canvasEntries]);

  useEffect(() => {
    if (tab === 'canvas' && canvasEntries.length > 0) {
      const id = window.requestAnimationFrame(handleFitCanvas);
      return () => window.cancelAnimationFrame(id);
    }
  }, [tab, canvasLayout, canvasEntries.length]);

  const startResizeDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = panelRef.current?.getBoundingClientRect().width || 560;
    const onMove = (ev: MouseEvent) => {
      const delta = startX - ev.clientX;
      const maxW = Math.round(window.innerWidth * 0.78);
      const next = Math.max(380, Math.min(maxW, startW + delta));
      setPanelWidthPx(next);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const isMiddle = e.button === 1;
    const onBackground = e.target === e.currentTarget || (e.target as HTMLElement)?.dataset?.canvasBg === '1';
    if (onBackground) {
      setInteractiveFrameKey(null);
    }
    if (!panTool && !spacePressed && !isMiddle && !onBackground) return;
    e.preventDefault();
    setIsPanning(true);
    panStartRef.current = { x: e.clientX, y: e.clientY, origX: panRef.current.x, origY: panRef.current.y };
  };

  useEffect(() => {
    if (!isPanning) return;
    const onMove = (ev: MouseEvent) => {
      if (!panStartRef.current) return;
      const nextPan = {
        x: panStartRef.current.origX + (ev.clientX - panStartRef.current.x),
        y: panStartRef.current.origY + (ev.clientY - panStartRef.current.y),
      };
      panRef.current = nextPan;
      setPan(nextPan);
    };
    const onUp = () => {
      setIsPanning(false);
      panStartRef.current = null;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [isPanning]);

  // Attach native non-passive wheel listener so Ctrl+Scroll never hits browser zoom or passive warning
  useEffect(() => {
    const vp = canvasViewportRef.current;
    if (!vp || tab !== 'canvas' || !canCanvasMode) return;

    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.ctrlKey || e.metaKey) {
        applyCanvasZoomAtClientPoint(e.deltaY, e.deltaMode, e.clientX, e.clientY);
      } else {
        const dx = (e.shiftKey ? e.deltaY : e.deltaX) * 0.9;
        const dy = (e.shiftKey ? 0 : e.deltaY) * 0.9;
        const nextPan = {
          x: panRef.current.x - dx,
          y: panRef.current.y - dy,
        };
        panRef.current = nextPan;
        setPan(nextPan);
      }
    };

    const onEscFrame = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInteractiveFrameKey(null);
      }
    };

    vp.addEventListener('wheel', onNativeWheel, { passive: false, capture: true });
    window.addEventListener('keydown', onEscFrame);
    return () => {
      vp.removeEventListener('wheel', onNativeWheel, true);
      window.removeEventListener('keydown', onEscFrame);
    };
  }, [tab, canCanvasMode, Boolean(active), applyCanvasZoomAtClientPoint]);

  const cycleArtboardViewport = (art: ArtifactItem) => {
    const order: ViewportPreset[] = ['desktop', 'tablet', 'mobile', 'square'];
    const cur = resolveArtboardDimensions(viewportOverrides[art.id] || art.viewport, art.type).preset;
    const next = order[(order.indexOf(cur) + 1) % order.length];
    setViewportOverrides((prev) => ({ ...prev, [art.id]: next }));
  };

  const handleSubmitInspectEdit = () => {
    if (!inspectedEl || !inspectPrompt.trim() || !onAskAi) return;
    const targetArt = artifacts.find((a) => a.id === inspectedEl.artifactId) || active;
    const idAttr = targetArt?.identifier ? `identifier="${targetArt.identifier}"` : '';
    const fileNote = targetArt?.sourceFile ? ` (file: ${targetArt.sourceFile})` : '';
    const composed = [
      `Update UI element in "${inspectedEl.artifactTitle}"${idAttr ? ` [${idAttr}]` : ''}${fileNote}:`,
      `- Target element selector: \`${inspectedEl.selectorPath}\``,
      inspectedEl.textPreview ? `- Element text: "${inspectedEl.textPreview}"` : '',
      `- Markup snippet:\n\`\`\`html\n${inspectedEl.outerHTMLSnippet}\n\`\`\``,
      `- Requested change: ${inspectPrompt.trim()}`,
      targetArt?.identifier
        ? `Emit the updated <antArtifact identifier="${targetArt.identifier}" ...> keeping the same identifier so it updates cleanly on the canvas.`
        : '',
    ]
      .filter(Boolean)
      .join('\n');
    onAskAi(composed);
    setInspectPrompt('');
    setInspectedEl(null);
    setInspectMode(false);
  };

  const panelWidthStyle = panelWidthPx
    ? { width: `${panelWidthPx}px` }
    : { width: expanded ? '66%' : '48%' };

  // Empty Canvas Studio View
  if (!active) {
    return (
      <aside
        ref={panelRef}
        style={panelWidthStyle}
        className="relative flex h-full min-w-[380px] max-w-[78%] shrink-0 flex-col border-l border-claude-border bg-claude-sidebar"
      >
        <div
          onMouseDown={startResizeDrag}
          title="Drag to resize canvas"
          className="absolute bottom-0 left-0 top-0 z-20 w-1.5 cursor-col-resize hover:bg-claude-accent/40"
        />
        <div className="flex items-center justify-between border-b border-claude-border px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-claude-accentSoft text-claude-accent">
              <LayoutGrid className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-medium text-claude-text">Design Canvas &amp; Artifacts</div>
              <div className="text-[11px] text-claude-textMuted">
                Stitch Multi-Artboard + Claude Split Preview
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close artifacts panel"
            className="rounded-lg p-1.5 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div
          className="relative flex flex-1 flex-col items-center justify-center overflow-y-auto p-6"
          style={{
            backgroundColor: '#0A0D14',
            backgroundImage: 'radial-gradient(rgba(168,178,200,0.12) 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
        >
          {isStreaming ? (
            <div className="og-artboard-enter relative w-full max-w-md overflow-hidden rounded-2xl border border-[#7C5CFF]/35 bg-[#0D101B]/95 p-5 shadow-2xl">
              <div className="agy-card-sweep pointer-events-none absolute inset-0" />
              <div className="og-scanline" />
              <div className="relative z-10 flex items-center gap-3">
                <div className="agy-orbit-ring flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#7C5CFF]/15 text-[#A78BFA]">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="agy-shimmer-text text-sm font-semibold">
                    Preparing Design Canvas...
                  </div>
                  <div className="text-xs text-claude-textMuted">
                    Menyiapkan struktur UI &amp; komponen di kanvas...
                  </div>
                </div>
              </div>
              <div className="relative z-10 mt-4 space-y-2 rounded-xl border border-white/10 bg-[#080A12] p-3">
                <div className="og-blueprint-bar h-3 w-1/2 rounded bg-white/15" />
                <div className="og-blueprint-bar h-14 w-full rounded-lg border border-white/10 bg-white/[0.03]" style={{ animationDelay: '90ms' }} />
                <div className="grid grid-cols-3 gap-2">
                  <div className="og-blueprint-bar h-8 rounded border border-white/10 bg-white/[0.025]" style={{ animationDelay: '120ms' }} />
                  <div className="og-blueprint-bar h-8 rounded border border-white/10 bg-white/[0.025]" style={{ animationDelay: '180ms' }} />
                  <div className="og-blueprint-bar h-8 rounded border border-white/10 bg-white/[0.025]" style={{ animationDelay: '240ms' }} />
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="max-w-lg text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-claude-borderStrong bg-claude-surface text-claude-accent shadow-lg">
                  <Sparkles className="h-6 w-6" />
                </div>
                <h3 className="text-base font-semibold text-claude-text">
                  Canvas Siap Menerima Desain UI
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-claude-textMuted">
                  Minta AI membuat landing page, beberapa screen sekaligus, komponen React (`lucide-react`, `recharts`, Tailwind), atau tulis file `.html`/`.tsx` di mode Agent — semua otomatis tampil hidup di kanvas ini.
                </p>
              </div>

              {onAskAi && (
                <div className="mt-6 grid w-full max-w-xl grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {STARTER_DESIGN_CARDS.map((card) => (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => onAskAi(card.prompt)}
                      className="group rounded-xl border border-claude-border bg-claude-surface/90 p-3.5 text-left transition hover:border-claude-accent/60 hover:bg-claude-surfaceHover"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-claude-text group-hover:text-claude-accent">
                          {card.title}
                        </span>
                        <span className="shrink-0 rounded-full bg-claude-accentSoft px-2 py-0.5 text-[10px] font-medium text-claude-accent">
                          {card.badge}
                        </span>
                      </div>
                      <p className="mt-1.5 text-[11px] leading-relaxed text-claude-textMuted">{card.desc}</p>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </aside>
    );
  }

  const handleCopy = async () => {
    await navigator.clipboard.writeText(active.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const getFileExt = (item: ArtifactItem) =>
    item.type === 'html'
      ? 'html'
      : item.type === 'react'
      ? 'tsx'
      : item.type === 'svg'
      ? 'svg'
      : item.type === 'mermaid'
      ? 'mmd'
      : item.type === 'markdown'
      ? 'md'
      : item.language || 'txt';

  const handleDownload = async () => {
    const ext = getFileExt(active);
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
        : buildArtifactHtml(active, { includeBridge: false, inspectMode: false })
      : `<!doctype html><html><body><pre>${active.content.replace(/</g, '&lt;')}</pre></body></html>`;
    const slug = active.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const saved = await window.openGravity.artifactExportStandalone({
      defaultName: `${slug}.html`,
      html,
    });
    if (saved) onNotify?.('success', 'Exported standalone HTML', saved);
  };

  const handleExportStitchBoard = async () => {
    setShowShareMenu(false);
    const frames = canvasEntries.map((e) => e.artifact);
    if (frames.length === 0) return;
    const html = buildStitchBoardExportHtml(active.title || 'Design Board', frames);
    const slug = (active.title || 'stitch-board').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const saved = await window.openGravity.artifactExportStandalone({
      defaultName: `${slug}-canvas.html`,
      html,
    });
    if (saved) onNotify?.('success', 'Exported Stitch Canvas Board', saved);
  };

  const handlePublishGist = async () => {
    setShowShareMenu(false);
    setPublishing(true);
    try {
      const ext = getFileExt(active);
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

  const previewFrameMaxWidth =
    previewWidth === 'mobile'
      ? '390px'
      : previewWidth === 'tablet'
      ? '768px'
      : previewWidth === 'desktop'
      ? '1200px'
      : '100%';

  return (
    <aside
      ref={panelRef}
      style={panelWidthStyle}
      className="relative flex h-full min-w-[380px] max-w-[78%] shrink-0 flex-col border-l border-claude-border bg-claude-sidebar transition-[width] duration-150"
    >
      {/* Drag Resize Handle */}
      <div
        onMouseDown={startResizeDrag}
        title="Drag border to resize Canvas Studio"
        className="absolute bottom-0 left-0 top-0 z-30 w-1.5 cursor-col-resize transition hover:bg-claude-accent/50"
      />

      {/* Artifact Studio Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-claude-border px-3.5 py-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-claude-accentSoft text-claude-accent">
            {tab === 'canvas' ? <LayoutGrid className="h-4 w-4" /> : <Layers className="h-4 w-4" />}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-xs font-semibold text-claude-text">{active.title}</span>
              {active.sourceFile && (
                <span
                  title={active.sourceFile}
                  className="hidden items-center gap-1 rounded bg-claude-surface px-1.5 py-0.5 font-mono text-[10px] text-claude-textMuted xl:inline-flex"
                >
                  <FileCode2 className="h-2.5 w-2.5 text-claude-accent" />
                  Synced
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-[10px] text-claude-textMuted">
              <span className="uppercase">{active.type}</span>
              <span>•</span>
              {artifacts.length > 1 ? (
                <select
                  aria-label="Select artifact version"
                  value={active.id}
                  onChange={(e) => onSelectArtifact(e.target.value)}
                  className="max-w-[170px] rounded border border-claude-border bg-claude-surface px-1.5 py-0.5 text-[10px] text-claude-text"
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
              {latestScreenFrames.length > 1 && (
                <>
                  <span>•</span>
                  <span className="text-claude-accent">{latestScreenFrames.length} screens</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {/* Primary Mode Switcher: Canvas | Preview | Code | Edit */}
          <div className="mr-1 flex rounded-lg border border-claude-border bg-claude-bg p-0.5">
            {canCanvasMode && (
              <button
                type="button"
                onClick={() => {
                  setUserPickedTab(true);
                  setTab('canvas');
                }}
                aria-label="Stitch Canvas view"
                className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition ${
                  tab === 'canvas'
                    ? 'bg-claude-surface text-claude-accent shadow-sm'
                    : 'text-claude-textMuted hover:text-claude-text'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>Canvas</span>
                {latestScreenFrames.length > 1 && (
                  <span className="rounded bg-claude-accentSoft px-1 text-[9px] text-claude-accent">
                    {latestScreenFrames.length}
                  </span>
                )}
              </button>
            )}
            {canVisualPreview && (
              <button
                type="button"
                onClick={() => {
                  setUserPickedTab(true);
                  setTab('preview');
                }}
                aria-label="Preview artifact"
                className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition ${
                  tab === 'preview'
                    ? 'bg-claude-surface text-claude-text'
                    : 'text-claude-textMuted hover:text-claude-text'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                <span>Preview</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setUserPickedTab(true);
                setTab('code');
              }}
              aria-label="View artifact code"
              className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition ${
                tab === 'code'
                  ? 'bg-claude-surface text-claude-text'
                  : 'text-claude-textMuted hover:text-claude-text'
              }`}
            >
              <Code2 className="h-3.5 w-3.5" />
              <span>Code</span>
            </button>
            {onUpdateArtifact && (
              <button
                type="button"
                onClick={() => {
                  setUserPickedTab(true);
                  setDraftCode(active.content);
                  setTab('edit');
                }}
                aria-label="Edit artifact code inline"
                className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition ${
                  tab === 'edit'
                    ? 'bg-claude-surface text-claude-text'
                    : 'text-claude-textMuted hover:text-claude-text'
                }`}
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Edit</span>
              </button>
            )}
          </div>

          {/* Point-to-Edit Inspector Button */}
          {(tab === 'canvas' || tab === 'preview') &&
            ['html', 'react', 'svg'].includes(active.type) &&
            onAskAi && (
              <button
                type="button"
                onClick={() => {
                  setInspectMode((v) => !v);
                  setPanTool(false);
                }}
                aria-label="Toggle Point-to-Edit Inspector"
                title="Point-to-Edit: klik elemen UI mana saja untuk minta AI mengubahnya"
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                  inspectMode
                    ? 'border-claude-accent bg-claude-accent text-white shadow-sm'
                    : 'border-claude-border text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text'
                }`}
              >
                <MousePointerClick className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">Inspect</span>
              </button>
            )}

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
                <div className="absolute right-0 top-full z-50 mt-1 w-56 rounded-xl border border-claude-borderStrong bg-claude-sidebar p-1.5 text-xs shadow-xl">
                  <button
                    type="button"
                    onClick={handleExportStandalone}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export Active Standalone HTML
                  </button>
                  {visualArtifacts.length > 0 && (
                    <button
                      type="button"
                      onClick={handleExportStitchBoard}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text"
                    >
                      <LayoutGrid className="h-3.5 w-3.5 text-claude-accent" />
                      Export Full Stitch Board (.html)
                    </button>
                  )}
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
            onClick={() => {
              setPanelWidthPx(null);
              setExpanded((e) => !e);
            }}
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

      {/* Main Studio Body */}
      <div className="relative flex-1 overflow-hidden bg-claude-bg">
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
        ) : tab === 'canvas' && canCanvasMode ? (
          /* ================= STITCH INFINITE DESIGN CANVAS ================= */
          <div
            ref={canvasViewportRef}
            data-canvas-bg="1"
            onMouseDown={handleCanvasMouseDown}
            className={`relative h-full w-full overflow-hidden select-none ${
              isPanning
                ? 'cursor-grabbing'
                : panTool || spacePressed
                ? 'cursor-grab'
                : 'cursor-default'
            }`}
            style={{
              backgroundColor: '#0A0D14',
              backgroundImage: 'radial-gradient(rgba(168,178,200,0.12) 1px, transparent 1px)',
              backgroundSize: `${Math.max(12, Math.round(22 * zoom))}px ${Math.max(
                12,
                Math.round(22 * zoom)
              )}px`,
              backgroundPosition: `${pan.x}px ${pan.y}px`,
            }}
          >
            {/* Top-Left Canvas Sub-Layout Pills */}
            <div className="pointer-events-auto absolute left-3 top-3 z-20 flex items-center gap-1 rounded-xl border border-claude-borderStrong bg-claude-sidebar/95 p-1 text-[11px] shadow-xl backdrop-blur">
              <button
                type="button"
                onClick={() => setCanvasLayout('screens')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition ${
                  canvasLayout === 'screens'
                    ? 'bg-claude-accentSoft text-claude-accent'
                    : 'text-claude-textSecondary hover:bg-claude-surfaceHover'
                }`}
              >
                <LayoutGrid className="h-3 w-3" />
                Screens ({latestScreenFrames.length})
              </button>
              <button
                type="button"
                onClick={() => setCanvasLayout('responsive')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition ${
                  canvasLayout === 'responsive'
                    ? 'bg-claude-accentSoft text-claude-accent'
                    : 'text-claude-textSecondary hover:bg-claude-surfaceHover'
                }`}
              >
                <Columns3 className="h-3 w-3" />
                Responsive 3x
              </button>
              <button
                type="button"
                onClick={() => setCanvasLayout('iterations')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition ${
                  canvasLayout === 'iterations'
                    ? 'bg-claude-accentSoft text-claude-accent'
                    : 'text-claude-textSecondary hover:bg-claude-surfaceHover'
                }`}
              >
                <History className="h-3 w-3" />
                Iterations ({activeVersions.length})
              </button>
            </div>

            {/* Pan/Zoom Interactive World Layer */}
            <div
              data-canvas-bg="1"
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: '0 0',
              }}
              className="flex items-start gap-14 pt-12"
            >
              {canvasEntries.map((entry) => {
                const art = entry.artifact;
                const dims = VIEWPORT_DIMENSIONS[entry.preset];
                const isSelected = art.id === active.id;
                const isInteractive = interactiveFrameKey === entry.key || inspectMode;
                return (
                  <div
                    key={entry.key}
                    onMouseDown={(e) => {
                      if (!panTool && !spacePressed && e.button !== 1) {
                        e.stopPropagation();
                      }
                      onSelectArtifact(art.id);
                    }}
                    style={{ width: `${dims.width}px` }}
                    className="og-artboard-enter flex shrink-0 flex-col gap-3"
                  >
                    {/* Floating Artboard Chrome */}
                    <div
                      className={`flex items-center justify-between gap-4 rounded-2xl border px-4 py-2.5 shadow-lg transition ${
                        isSelected
                          ? 'border-claude-accent bg-claude-sidebar/95'
                          : 'border-claude-borderStrong bg-claude-sidebar/85 hover:border-claude-accent/50'
                      }`}
                      style={{ fontSize: '20px' }}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="truncate font-semibold text-claude-text">
                          {art.title}
                        </span>
                        {entry.labelSuffix && (
                          <span className="shrink-0 rounded-md bg-claude-accentSoft px-2 py-0.5 text-sm font-medium text-claude-accent">
                            {entry.labelSuffix}
                          </span>
                        )}
                        {art.isStreaming ? (
                          <span className="inline-flex shrink-0 items-center gap-2 rounded-full border border-[#7C5CFF]/40 bg-[#7C5CFF]/15 px-3 py-0.5 text-sm font-medium text-[#C4B5FD]">
                            <span className="h-2 w-2 animate-pulse rounded-full bg-[#22D3EE]" />
                            Drafting · {art.lineCount || 1}L
                          </span>
                        ) : settledArtIds[art.id] ? (
                          <span className="agy-pop inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-sm font-medium text-emerald-300">
                            Ready ✓
                          </span>
                        ) : null}
                      </div>

                      <div className="flex shrink-0 items-center gap-2 text-sm text-claude-textMuted">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setInteractiveFrameKey((cur) => (cur === entry.key ? null : entry.key));
                          }}
                          title="Toggle live click interaction inside this artboard"
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-sm font-medium transition ${
                            interactiveFrameKey === entry.key
                              ? 'border-claude-accent bg-claude-accent text-white'
                              : 'border-claude-border bg-claude-surface text-claude-textSecondary hover:border-claude-accent hover:text-claude-text'
                          }`}
                        >
                          <MousePointer className="h-4 w-4" />
                          <span>{interactiveFrameKey === entry.key ? 'Interactive · Done' : 'Interact'}</span>
                        </button>
                        {!entry.lockedViewport && (
                          <button
                            type="button"
                            onClick={() => cycleArtboardViewport(art)}
                            title="Cycle Desktop / Tablet / Mobile / Square"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-claude-border bg-claude-surface px-2.5 py-1 text-claude-textSecondary hover:border-claude-accent hover:text-claude-text"
                          >
                            {entry.preset === 'mobile' ? (
                              <Smartphone className="h-4 w-4" />
                            ) : entry.preset === 'tablet' ? (
                              <Tablet className="h-4 w-4" />
                            ) : entry.preset === 'square' ? (
                              <SquareIcon className="h-4 w-4" />
                            ) : (
                              <Monitor className="h-4 w-4" />
                            )}
                            <span className="font-mono">{dims.shortLabel}</span>
                          </button>
                        )}
                        {entry.lockedViewport && (
                          <span className="font-mono text-claude-textSecondary">
                            {dims.shortLabel}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            onSelectArtifact(art.id);
                            setUserPickedTab(true);
                            setTab('preview');
                          }}
                          title="Focus in Single Split Preview"
                          className="rounded-lg border border-claude-border bg-claude-surface p-1.5 text-claude-textSecondary hover:text-claude-text"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectArtifact(art.id);
                            setUserPickedTab(true);
                            setTab('code');
                          }}
                          title="Inspect Source Code"
                          className="rounded-lg border border-claude-border bg-claude-surface p-1.5 text-claude-textSecondary hover:text-claude-text"
                        >
                          <Code2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {/* Artboard Viewport Frame */}
                    <div
                      style={{ width: `${dims.width}px`, height: `${dims.height}px` }}
                      className={`relative overflow-hidden rounded-2xl border-2 bg-white shadow-[0_30px_90px_rgba(0,0,0,0.55)] transition ${
                        isSelected ? 'border-claude-accent' : 'border-white/15'
                      }`}
                    >
                      <ArtboardPreviewSurface
                        artifact={art}
                        includeBridge
                        inspectMode={inspectMode}
                        iframeKey={`${entry.key}-${reloadNonce}-${art.version}`}
                        iframeRef={registerIframe(entry.key)}
                        iframeClassName={`h-full w-full border-0 bg-white ${
                          !isInteractive || isPanning || panTool || spacePressed ? 'pointer-events-none' : ''
                        }`}
                        canvasScale={zoom}
                        onSettledChange={(settled) =>
                          setSettledArtIds((prev) =>
                            Boolean(prev[art.id]) === settled ? prev : { ...prev, [art.id]: settled }
                          )
                        }
                      />
                      {!isInteractive && (
                        <div
                          data-canvas-shield="1"
                          onMouseDown={(e) => {
                            onSelectArtifact(art.id);
                            if (panTool || spacePressed || e.button === 1) return;
                            // Allow drag-to-pan directly over any shielded artboard when dragged > 4px
                            const startX = e.clientX;
                            const startY = e.clientY;
                            const origPan = { ...panRef.current };
                            const onMove = (ev: MouseEvent) => {
                              const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
                              if (dist > 4) {
                                setIsPanning(true);
                                panStartRef.current = { x: startX, y: startY, origX: origPan.x, origY: origPan.y };
                                const nextPan = {
                                  x: origPan.x + (ev.clientX - startX),
                                  y: origPan.y + (ev.clientY - startY),
                                };
                                panRef.current = nextPan;
                                setPan(nextPan);
                                cleanup();
                              }
                            };
                            const cleanup = () => {
                              window.removeEventListener('mousemove', onMove);
                              window.removeEventListener('mouseup', cleanup);
                            };
                            window.addEventListener('mousemove', onMove);
                            window.addEventListener('mouseup', cleanup);
                          }}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            onSelectArtifact(art.id);
                            setInteractiveFrameKey(entry.key);
                          }}
                          title="Double-click to interact inside UI, or drag / Ctrl+Scroll to navigate Canvas"
                          className="absolute inset-0 z-10 cursor-inherit"
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bottom-Left Quick AI Design Actions */}
            {onAskAi && (
              <div className="pointer-events-auto absolute bottom-3 left-3 z-20 flex flex-wrap items-center gap-1.5 rounded-xl border border-claude-borderStrong bg-claude-sidebar/95 p-1.5 text-[11px] shadow-xl backdrop-blur">
                <button
                  type="button"
                  disabled={isStreaming}
                  onClick={() =>
                    onAskAi(
                      `Create 3 distinct visual design variations of "${active.title}" (keep layout functional, vary aesthetic direction, color palette & typography). Emit 3 <antArtifact> blocks with unique identifiers so they appear side-by-side on the Design Canvas.`
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-claude-accentSoft px-2.5 py-1 font-medium text-claude-accent transition hover:bg-claude-accent hover:text-white disabled:opacity-40"
                >
                  <Sparkles className="h-3 w-3" />
                  + 3 Variants
                </button>
                <button
                  type="button"
                  disabled={isStreaming}
                  onClick={() =>
                    onAskAi(
                      `Design a matching mobile companion screen for "${active.title}" formatted for 390px iOS/Android viewport. Emit a new <antArtifact identifier="${
                        active.identifier || 'design'
                      }-mobile" viewport="mobile" title="${active.title} (Mobile)">.`
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-claude-border bg-claude-surface px-2.5 py-1 text-claude-textSecondary transition hover:text-claude-text disabled:opacity-40"
                >
                  <Smartphone className="h-3 w-3" />
                  + Mobile Screen
                </button>
                <button
                  type="button"
                  disabled={isStreaming}
                  onClick={() =>
                    onAskAi(
                      `Add interactive dark/light theme polarity and micro-interactions to "${active.title}". Emit updated <antArtifact identifier="${
                        active.identifier || active.id
                      }">.`
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-claude-border bg-claude-surface px-2.5 py-1 text-claude-textSecondary transition hover:text-claude-text disabled:opacity-40"
                >
                  + Dark/Light Polish
                </button>
              </div>
            )}

            {/* Bottom-Right Pan / Zoom HUD */}
            <div className="pointer-events-auto absolute bottom-3 right-3 z-20 flex items-center gap-1 rounded-xl border border-claude-borderStrong bg-claude-sidebar/95 p-1 text-[11px] shadow-xl backdrop-blur">
              <button
                type="button"
                onClick={() => {
                  setPanTool((v) => !v);
                  setInspectMode(false);
                }}
                title="Toggle Hand Pan tool (or hold Space + drag)"
                className={`rounded-lg p-1.5 transition ${
                  panTool
                    ? 'bg-claude-accent text-white'
                    : 'text-claude-textSecondary hover:bg-claude-surfaceHover'
                }`}
              >
                <Hand className="h-3.5 w-3.5" />
              </button>
              <div className="mx-0.5 h-4 w-px bg-claude-border" />
              <button
                type="button"
                onClick={() => setZoom((z) => Number(Math.max(0.22, z - 0.1).toFixed(2)))}
                aria-label="Zoom out canvas"
                className="rounded-lg p-1.5 text-claude-textSecondary hover:bg-claude-surfaceHover"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-[40px] text-center font-mono text-[11px] text-claude-text">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Number(Math.min(1.75, z + 0.1).toFixed(2)))}
                aria-label="Zoom in canvas"
                className="rounded-lg p-1.5 text-claude-textSecondary hover:bg-claude-surfaceHover"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleFitCanvas}
                title="Fit all screens in canvas"
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text"
              >
                <Scan className="h-3.5 w-3.5" />
                <span>Fit</span>
              </button>
            </div>
          </div>
        ) : tab === 'preview' && canVisualPreview ? (
          /* ================= CLAUDE SPLIT SINGLE PREVIEW ================= */
          active.type === 'markdown' ? (
            <div className="h-full overflow-auto">
              <div
                className="claude-prose mx-auto max-w-2xl p-6"
                dangerouslySetInnerHTML={{ __html: marked.parse(active.content) as string }}
              />
            </div>
          ) : (
            <div className="flex h-full flex-col">
              {/* Responsive Viewport Strip */}
              <div className="flex items-center justify-between border-b border-claude-border bg-claude-surface/40 px-3 py-1.5 text-[11px]">
                <div className="flex items-center gap-1">
                  {(
                    [
                      { id: 'fluid', label: 'Fluid 100%', icon: Maximize2 },
                      { id: 'desktop', label: 'Desktop 1200', icon: Monitor },
                      { id: 'tablet', label: 'Tablet 768', icon: Tablet },
                      { id: 'mobile', label: 'Mobile 390', icon: Smartphone },
                    ] as const
                  ).map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setPreviewWidth(item.id)}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium transition ${
                          previewWidth === item.id
                            ? 'bg-claude-accentSoft text-claude-accent'
                            : 'text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text'
                        }`}
                      >
                        <Icon className="h-3 w-3" />
                        <span className="hidden sm:inline">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
                {inspectMode && (
                  <span className="text-[11px] font-medium text-claude-accent">
                    Klik elemen di preview untuk Point-to-Edit
                  </span>
                )}
              </div>

              <div
                className={`flex flex-1 justify-center overflow-auto ${
                  previewWidth === 'fluid' ? 'bg-white' : 'bg-[#0A0D14] p-5'
                }`}
              >
                <div
                  style={{
                    width: '100%',
                    maxWidth: previewFrameMaxWidth,
                  }}
                  className={`relative h-full transition-all duration-200 ${
                    previewWidth !== 'fluid'
                      ? 'overflow-hidden rounded-xl border border-claude-borderStrong shadow-2xl'
                      : ''
                  }`}
                >
                  <ArtboardPreviewSurface
                    artifact={active}
                    includeBridge
                    inspectMode={inspectMode}
                    iframeKey={`${active.id}-${reloadNonce}-${active.version}`}
                    iframeRef={registerIframe('single-preview')}
                    iframeClassName="h-full w-full border-0 bg-white"
                  />
                </div>
              </div>
            </div>
          )
        ) : (
          <pre className="h-full overflow-auto p-4 font-mono text-xs leading-relaxed text-claude-text">
            <code>{active.content}</code>
          </pre>
        )}

        {/* Floating Point-to-Edit Inspector Composer */}
        {inspectedEl && onAskAi && (
          <div className="pointer-events-auto absolute bottom-14 left-1/2 z-40 w-[92%] max-w-lg -translate-x-1/2 rounded-2xl border border-claude-accent/60 bg-claude-sidebar/95 p-3 shadow-2xl backdrop-blur">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1 rounded-md bg-claude-accentSoft px-2 py-0.5 font-mono font-medium text-claude-accent">
                  <MousePointerClick className="h-3 w-3" />
                  &lt;{inspectedEl.tagName}&gt;
                </span>
                <span className="truncate text-claude-textSecondary">
                  {inspectedEl.artifactTitle}
                  {inspectedEl.textPreview ? ` • "${inspectedEl.textPreview}"` : ''}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setInspectedEl(null)}
                aria-label="Dismiss element selection"
                className="rounded p-1 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <input
                autoFocus
                value={inspectPrompt}
                onChange={(e) => setInspectPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSubmitInspectEdit();
                  } else if (e.key === 'Escape') {
                    setInspectedEl(null);
                  }
                }}
                placeholder="Minta AI ubah bagian ini... (misal: ganti warna tombol ke violet, tambah shadow)"
                className="min-w-0 flex-1 rounded-xl border border-claude-border bg-claude-input px-3 py-2 text-xs text-claude-text placeholder:text-claude-textMuted focus:border-claude-accent focus:outline-none"
              />
              <button
                type="button"
                disabled={!inspectPrompt.trim() || isStreaming}
                onClick={handleSubmitInspectEdit}
                aria-label="Send element edit to AI"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-claude-accent text-white transition hover:bg-claude-accentHover disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
