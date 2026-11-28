import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Send,
  Square,
  Paperclip,
  Camera,
  ChevronDown,
  Brain,
  Layers,
  Sparkles,
  ShieldCheck,
  Terminal,
  Plug,
  X,
  FileText,
  FolderKanban,
  ArrowUpRight,
  Search,
} from 'lucide-react';
import { marked } from 'marked';
import {
  AgentMode,
  ArtifactItem,
  AttachmentItem,
  ChatMessage,
  ModelOption,
  Project,
} from '../types';
import { ToolCallCard } from './ToolCallCard';
import { extractArtifactsFromText } from '../utils/artifactParser';

interface ChatAreaProps {
  messages: ChatMessage[];
  models: ModelOption[];
  selectedModel: string;
  onSelectModel: (modelId: string) => void;
  agentMode: AgentMode;
  onSelectAgentMode: (mode: AgentMode) => void;
  activeProject?: Project;
  isStreaming: boolean;
  userName: string;
  connectedMcpCount: number;
  onSendMessage: (text: string, attachments: AttachmentItem[]) => void;
  onStopStreaming: () => void;
  onOpenArtifact: (artifactId: string) => void;
  onSyncArtifacts: (artifacts: ArtifactItem[]) => void;
  onToolDecision: (toolCallId: string, decision: 'approve' | 'always-allow' | 'deny') => void;
  onOpenMcpModal: () => void;
}

const STARTER_CARDS = [
  {
    title: 'Build an Interactive Artifact',
    desc: 'Create a React + Tailwind dashboard or interactive visual tool in the split panel.',
    prompt:
      'Buatkan saya interactive React dashboard untuk monitoring API latency dan error rate dengan chart SVG yang clean dan modern dalam <antArtifact>.',
  },
  {
    title: 'Run Workspace Agent Harness',
    desc: 'Inspect files, run PowerShell commands, and edit code in your active project.',
    prompt:
      'Scan struktur workspace project ini, cek file-file utamanya, dan jelaskan arsitekturnya secara ringkas.',
  },
  {
    title: 'Architecture Diagram',
    desc: 'Generate a Mermaid sequence or system flowchart rendered live in Artifacts.',
    prompt:
      'Buatkan diagram arsitektur Mermaid untuk alur komunikasi Electron + OpenCode Go + MCP Host.',
  },
  {
    title: 'Debug & Refactor Code',
    desc: 'Analyze code quality, spot edge cases, and propose clean diffs.',
    prompt:
      'Review kode backend Electron bridge dan cari potensi memory leak atau race condition.',
  },
];

interface ComposerBoxProps {
  input: string;
  setInput: (val: string) => void;
  attachments: AttachmentItem[];
  setAttachments: React.Dispatch<React.SetStateAction<AttachmentItem[]>>;
  models: ModelOption[];
  selectedModel: string;
  onSelectModel: (id: string) => void;
  agentMode: AgentMode;
  onSelectAgentMode: (m: AgentMode) => void;
  isStreaming: boolean;
  connectedMcpCount: number;
  onSend: () => void;
  onStop: () => void;
  onAttachFiles: () => void;
  onCaptureScreen: () => void;
  onOpenMcpModal: () => void;
  placeholder: string;
  compact?: boolean;
}

const ComposerBox: React.FC<ComposerBoxProps> = ({
  input,
  setInput,
  attachments,
  setAttachments,
  models,
  selectedModel,
  onSelectModel,
  agentMode,
  onSelectAgentMode,
  isStreaming,
  connectedMcpCount,
  onSend,
  onStop,
  onAttachFiles,
  onCaptureScreen,
  onOpenMcpModal,
  placeholder,
  compact,
}) => {
  const [showModelMenu, setShowModelMenu] = useState(false);
  const [modelQuery, setModelQuery] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const currentModelObj = models.find((m) => m.id === selectedModel) || {
    id: selectedModel,
    label: selectedModel.replace('opencode-go/', ''),
    provider: 'opencode-go',
  };

  const filteredModels = useMemo(() => {
    const q = modelQuery.trim().toLowerCase();
    if (!q) return models;
    return models.filter(
      (m) =>
        m.label.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q) ||
        m.provider.toLowerCase().includes(q)
    );
  }, [models, modelQuery]);

  return (
    <div className="relative w-full rounded-2xl border border-claude-borderStrong bg-claude-input shadow-xl transition focus-within:border-claude-accent/60">
      {/* Attachments Preview */}
      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-2 border-b border-claude-border px-3.5 py-2.5">
          {attachments.map((att) => (
            <div
              key={att.id}
              className="relative flex items-center gap-2 rounded-lg border border-claude-border bg-claude-surface px-2.5 py-1 text-xs"
            >
              {att.dataUrl ? (
                <img src={att.dataUrl} alt={att.name} className="h-7 w-7 rounded object-cover" />
              ) : (
                <FileText className="h-3.5 w-3.5 text-claude-accent" />
              )}
              <span className="max-w-[140px] truncate text-claude-textSecondary">{att.name}</span>
              <button
                type="button"
                onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                className="rounded-full p-0.5 text-claude-textMuted hover:text-claude-text"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      <textarea
        ref={textareaRef}
        rows={compact ? 3 : 2}
        value={input}
        onChange={(e) => {
          setInput(e.target.value);
          e.target.style.height = 'auto';
          e.target.style.height = `${Math.min(e.target.scrollHeight, 220)}px`;
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            onSend();
          }
        }}
        placeholder={placeholder}
        className="w-full resize-none bg-transparent px-4 pt-3.5 text-sm leading-relaxed text-claude-text placeholder:text-claude-textMuted focus:outline-none"
      />

      {/* Composer Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-2.5 pt-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onAttachFiles}
            title="Attach file or image"
            className="rounded-lg p-1.5 text-claude-textMuted transition hover:bg-claude-surfaceHover hover:text-claude-text"
          >
            <Paperclip className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onCaptureScreen}
            title="Capture screen snapshot"
            className="rounded-lg p-1.5 text-claude-textMuted transition hover:bg-claude-surfaceHover hover:text-claude-text"
          >
            <Camera className="h-4 w-4" />
          </button>

          {/* Agent Harness Mode Selector */}
          <div className="flex items-center rounded-lg border border-claude-border bg-claude-bg/60 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => onSelectAgentMode('chat')}
              className={`rounded-md px-2 py-1 transition ${
                agentMode === 'chat'
                  ? 'bg-claude-surface font-medium text-claude-text shadow-sm'
                  : 'text-claude-textMuted hover:text-claude-text'
              }`}
            >
              Chat
            </button>
            <button
              type="button"
              onClick={() => onSelectAgentMode('harness-ask')}
              className={`flex items-center gap-1 rounded-md px-2 py-1 transition ${
                agentMode === 'harness-ask'
                  ? 'bg-claude-surface font-medium text-claude-accent shadow-sm'
                  : 'text-claude-textMuted hover:text-claude-text'
              }`}
            >
              <ShieldCheck className="h-3 w-3" />
              Harness
            </button>
            <button
              type="button"
              onClick={() => onSelectAgentMode('harness-auto')}
              className={`flex items-center gap-1 rounded-md px-2 py-1 transition ${
                agentMode === 'harness-auto'
                  ? 'bg-claude-accentSoft font-medium text-claude-accent'
                  : 'text-claude-textMuted hover:text-claude-text'
              }`}
            >
              <Terminal className="h-3 w-3" />
              Auto
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenMcpModal}
            className="inline-flex items-center gap-1 rounded-lg border border-claude-border px-2 py-1 text-[11px] text-claude-textSecondary transition hover:bg-claude-surfaceHover hover:text-claude-text"
          >
            <Plug className="h-3 w-3 text-claude-accent" />
            MCP ({connectedMcpCount})
          </button>
        </div>

        <div className="flex items-center gap-2">
          {/* Model Picker Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowModelMenu((v) => !v)}
              className="flex items-center gap-1.5 rounded-lg border border-claude-border bg-claude-surface px-2.5 py-1 text-xs font-medium text-claude-textSecondary transition hover:bg-claude-surfaceHover hover:text-claude-text"
            >
              <span className="max-w-[160px] truncate">{currentModelObj.label}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-claude-textMuted" />
            </button>

            {showModelMenu && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setShowModelMenu(false)}
                />
                <div
                  className={`absolute right-0 z-50 w-80 overflow-hidden rounded-xl border border-claude-borderStrong bg-claude-sidebar shadow-2xl ${
                    compact ? 'top-full mt-2' : 'bottom-full mb-2'
                  }`}
                >
                  <div className="border-b border-claude-border p-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-claude-textMuted" />
                      <input
                        autoFocus
                        type="text"
                        value={modelQuery}
                        onChange={(e) => setModelQuery(e.target.value)}
                        placeholder="Search models..."
                        className="w-full rounded-lg border border-claude-border bg-claude-input py-1.5 pl-8 pr-2.5 text-xs text-claude-text placeholder:text-claude-textMuted focus:border-claude-accent focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="max-h-72 overflow-y-auto p-1.5">
                    {filteredModels.length === 0 ? (
                      <div className="px-3 py-4 text-center text-xs text-claude-textMuted">
                        No matching models
                      </div>
                    ) : (
                      filteredModels.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            onSelectModel(m.id);
                            setShowModelMenu(false);
                            setModelQuery('');
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition ${
                            m.id === selectedModel
                              ? 'bg-claude-accentSoft font-medium text-claude-accent'
                              : 'text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate">{m.label}</div>
                            <div className="truncate font-mono text-[10px] text-claude-textMuted">
                              {m.id}
                            </div>
                          </div>
                          {m.isFree && (
                            <span className="shrink-0 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400">
                              FREE
                            </span>
                          )}
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          {isStreaming ? (
            <button
              type="button"
              onClick={onStop}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-500/20 text-red-400 transition hover:bg-red-500/30"
              title="Stop generation"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onSend}
              disabled={!input.trim() && attachments.length === 0}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-claude-accent text-white shadow-sm transition hover:bg-claude-accentHover disabled:cursor-not-allowed disabled:opacity-40"
              title="Send message"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export const ChatArea: React.FC<ChatAreaProps> = ({
  messages,
  models,
  selectedModel,
  onSelectModel,
  agentMode,
  onSelectAgentMode,
  activeProject,
  isStreaming,
  userName,
  connectedMcpCount,
  onSendMessage,
  onStopStreaming,
  onOpenArtifact,
  onSyncArtifacts,
  onToolDecision,
  onOpenMcpModal,
}) => {
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, messages[messages.length - 1]?.content]);

  // Parse artifacts from all assistant messages
  const parsedMessages = useMemo(() => {
    const allArtifacts: ArtifactItem[] = [];
    const mapped = messages.map((msg) => {
      if (msg.role !== 'assistant') {
        return { msg, cleanMarkdown: msg.content, artifacts: [] as ArtifactItem[] };
      }
      const parsed = extractArtifactsFromText(msg.content, msg.id, allArtifacts);
      allArtifacts.push(...parsed.artifacts);
      return { msg, ...parsed };
    });
    return { mapped, allArtifacts };
  }, [messages]);

  const lastArtifactSignature = parsedMessages.allArtifacts
    .map((a) => `${a.id}:${a.content.length}`)
    .join('|');

  useEffect(() => {
    if (parsedMessages.allArtifacts.length > 0) {
      onSyncArtifacts(parsedMessages.allArtifacts);
    }
  }, [lastArtifactSignature]);

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  }, []);

  const currentModelObj = models.find((m) => m.id === selectedModel) || {
    id: selectedModel,
    label: selectedModel.replace('opencode-go/', ''),
    provider: 'opencode-go',
  };

  const handleSubmit = () => {
    if ((!input.trim() && attachments.length === 0) || isStreaming) return;
    onSendMessage(input.trim(), attachments);
    setInput('');
    setAttachments([]);
  };

  const handleAttachFiles = async () => {
    const picked = await window.openGravity.pickFiles();
    if (picked?.length) {
      setAttachments((prev) => [...prev, ...picked]);
    }
  };

  const handleCaptureScreen = async () => {
    const dataUrl = await window.openGravity.captureScreenshot();
    if (dataUrl) {
      setAttachments((prev) => [
        ...prev,
        {
          id: `scr-${Date.now()}`,
          name: `screenshot-${new Date().toLocaleTimeString().replace(/:/g, '-')}.png`,
          mimeType: 'image/png',
          size: dataUrl.length,
          dataUrl,
        },
      ]);
    }
  };

  const renderMarkdownWithArtifactCards = (cleanMd: string, msgArtifacts: ArtifactItem[]) => {
    const segments = cleanMd.split(/(:::artifact\[[^\]]+\]:::)/g);
    return segments.map((seg, idx) => {
      const match = seg.match(/^:::artifact\[([^|]+)\|([^|]+)\|([^\]]+)\]:::$/);
      if (match) {
        const [, id, title, type] = match;
        const art = msgArtifacts.find((a) => a.id === id);
        return (
          <button
            key={`${id}-${idx}`}
            type="button"
            onClick={() => onOpenArtifact(id)}
            className="my-2.5 flex w-full max-w-md items-center justify-between gap-3 rounded-xl border border-claude-borderStrong bg-claude-surface px-3.5 py-2.5 text-left transition hover:border-claude-accent/60 hover:bg-claude-surfaceHover"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-claude-accentSoft text-claude-accent">
                <Layers className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-medium text-claude-text">{title}</div>
                <div className="text-[11px] text-claude-textMuted">
                  Click to open Artifact • {type.toUpperCase()} {art ? `v${art.version}` : ''}
                </div>
              </div>
            </div>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-claude-textMuted" />
          </button>
        );
      }

      if (!seg.trim()) return null;
      const html = marked.parse(seg) as string;
      return (
        <div
          key={idx}
          className="claude-prose"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    });
  };

  if (messages.length === 0) {
    return (
      <div className="flex min-w-0 min-h-0 flex-1 flex-col overflow-y-auto bg-claude-bg px-4 py-8">
        <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col items-center justify-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-claude-accentSoft text-claude-accent shadow-sm">
            <Sparkles className="h-6 w-6" />
          </div>
          <h1 className="text-center font-serif text-3xl font-normal tracking-tight text-claude-text sm:text-4xl">
            {greeting}, {userName}
          </h1>
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 text-xs text-claude-textSecondary">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-claude-border bg-claude-surface px-3 py-1">
              <span className="h-1.5 w-1.5 rounded-full bg-claude-accent" />
              <span className="font-mono text-claude-text">{selectedModel}</span>
            </span>
            {activeProject && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-claude-border bg-claude-surface px-3 py-1">
                <FolderKanban className="h-3.5 w-3.5 text-claude-accent" />
                <span>{activeProject.name}</span>
              </span>
            )}
          </div>

          <div className="mt-7 w-full">
            <ComposerBox
              input={input}
              setInput={setInput}
              attachments={attachments}
              setAttachments={setAttachments}
              models={models}
              selectedModel={selectedModel}
              onSelectModel={onSelectModel}
              agentMode={agentMode}
              onSelectAgentMode={onSelectAgentMode}
              isStreaming={isStreaming}
              connectedMcpCount={connectedMcpCount}
              onSend={handleSubmit}
              onStop={onStopStreaming}
              onAttachFiles={handleAttachFiles}
              onCaptureScreen={handleCaptureScreen}
              onOpenMcpModal={onOpenMcpModal}
              placeholder={`How can I help you today, ${userName}?`}
              compact
            />
          </div>

          <div className="mt-6 grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2">
            {STARTER_CARDS.map((card) => (
              <button
                key={card.title}
                type="button"
                onClick={() => onSendMessage(card.prompt, [])}
                className="group rounded-2xl border border-claude-border bg-claude-surface/70 p-3.5 text-left transition hover:border-claude-accent/40 hover:bg-claude-surfaceHover"
              >
                <div className="text-xs font-semibold text-claude-text transition group-hover:text-claude-accent">
                  {card.title}
                </div>
                <div className="mt-1 text-[11px] leading-relaxed text-claude-textMuted">
                  {card.desc}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 min-h-0 flex-1 flex-col bg-claude-bg">
      {/* Message Stream */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <div className="mx-auto max-w-3xl space-y-6 pb-4">
          {parsedMessages.mapped.map(({ msg, cleanMarkdown, artifacts }) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {msg.role === 'user' ? (
                <div className="max-w-[82%] rounded-2xl border border-claude-border bg-claude-surface px-4 py-3 text-sm text-claude-text shadow-sm">
                  {msg.attachments && msg.attachments.length > 0 && (
                    <div className="mb-2 flex flex-wrap gap-2">
                      {msg.attachments.map((att) =>
                        att.dataUrl ? (
                          <img
                            key={att.id}
                            src={att.dataUrl}
                            alt={att.name}
                            className="max-h-40 rounded-lg border border-claude-border object-cover"
                          />
                        ) : (
                          <div
                            key={att.id}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-claude-border bg-black/20 px-2.5 py-1 text-xs text-claude-textSecondary"
                          >
                            <FileText className="h-3.5 w-3.5 text-claude-accent" />
                            {att.name}
                          </div>
                        )
                      )}
                    </div>
                  )}
                  <div className="whitespace-pre-wrap break-words leading-relaxed">{msg.content}</div>
                </div>
              ) : (
                <div className="min-w-0 flex-1 space-y-2 overflow-hidden">
                  <div className="flex items-center gap-2 text-xs text-claude-textMuted">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-claude-accentSoft text-claude-accent">
                      <Sparkles className="h-3 w-3" />
                    </span>
                    <span className="font-medium text-claude-textSecondary">OpenGravity</span>
                    {msg.model && (
                      <span className="truncate rounded bg-claude-surface px-1.5 py-0.5 font-mono text-[10px]">
                        {msg.model}
                      </span>
                    )}
                  </div>

                  {/* Thinking Process Accordion */}
                  {msg.thinking && (
                    <ThinkingAccordion thinking={msg.thinking} isStreaming={Boolean(msg.isStreaming)} />
                  )}

                  {/* Agentic Harness / MCP Tool Calls */}
                  {msg.toolCalls && msg.toolCalls.length > 0 && (
                    <div className="space-y-1.5">
                      {msg.toolCalls.map((tc) => (
                        <ToolCallCard
                          key={tc.id}
                          toolCall={tc}
                          onDecision={onToolDecision}
                        />
                      ))}
                    </div>
                  )}

                  {/* Assistant Text + Artifact Cards */}
                  <div className="min-w-0">
                    {renderMarkdownWithArtifactCards(cleanMarkdown, artifacts)}
                  </div>

                  {msg.isStreaming && !msg.content && !msg.thinking && (
                    <div className="flex items-center gap-2 text-xs text-claude-textMuted">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-claude-accent" />
                      OpenCode Go is thinking...
                    </div>
                  )}

                  {msg.error && (
                    <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
                      {msg.error}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Bottom Floating Composer */}
      <div className="shrink-0 px-4 pb-4 pt-1 sm:px-6">
        <div className="mx-auto max-w-3xl">
          <ComposerBox
            input={input}
            setInput={setInput}
            attachments={attachments}
            setAttachments={setAttachments}
            models={models}
            selectedModel={selectedModel}
            onSelectModel={onSelectModel}
            agentMode={agentMode}
            onSelectAgentMode={onSelectAgentMode}
            isStreaming={isStreaming}
            connectedMcpCount={connectedMcpCount}
            onSend={handleSubmit}
            onStop={onStopStreaming}
            onAttachFiles={handleAttachFiles}
            onCaptureScreen={handleCaptureScreen}
            onOpenMcpModal={onOpenMcpModal}
            placeholder={`Reply to ${currentModelObj.label}... (Enter to send, Shift+Enter for new line)`}
          />
        </div>
      </div>
    </div>
  );
};

const ThinkingAccordion: React.FC<{ thinking: string; isStreaming: boolean }> = ({
  thinking,
  isStreaming,
}) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="my-1.5 overflow-hidden rounded-xl border border-claude-border bg-claude-surface/60">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-claude-textSecondary transition hover:bg-claude-surfaceHover"
      >
        <Brain className="h-3.5 w-3.5 shrink-0 text-claude-accent" />
        <span className="font-medium">
          {isStreaming ? 'Thinking process (live)...' : 'Thinking process'}
        </span>
        <ChevronDown
          className={`ml-auto h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div className="max-h-56 overflow-y-auto border-t border-claude-border bg-black/20 px-3 py-2 font-mono text-[11px] leading-relaxed text-claude-textMuted whitespace-pre-wrap">
          {thinking}
        </div>
      )}
    </div>
  );
};
