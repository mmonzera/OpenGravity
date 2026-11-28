import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Brain,
  ChevronDown,
  Coffee,
  Code2,
  Compass,
  EyeOff,
  FileText,
  FolderKanban,
  Globe,
  GraduationCap,
  Layers,
  PenLine,
  Search,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { marked } from 'marked';
import {
  AgentMode,
  ArtifactItem,
  AttachmentItem,
  ChatMessage,
  McpServerConfig,
  ModelOption,
  Project,
  SkillItem,
  StyleItem,
  ThinkingLevel,
} from '../types';
import { ToolCallCard } from './ToolCallCard';
import { extractArtifactsFromText } from '../utils/artifactParser';
import { getSiblingInfo } from '../utils/conversationTree';
import { MessageActions } from './MessageActions';
import { ThinkingIndicator } from './ThinkingIndicator';
import { SourcesPanel } from './SourcesPanel';
import { PlusMenu, StylePicker, ThinkingControl, ToolsPopover } from './ComposerMenu';

interface ChatAreaProps {
  threadMessages: ChatMessage[];
  allMessages: ChatMessage[];
  models: ModelOption[];
  selectedModel: string;
  onSelectModel: (modelId: string) => void;
  agentMode: AgentMode;
  onSelectAgentMode: (mode: AgentMode) => void;
  styles: StyleItem[];
  activeStyleId: string;
  onSelectStyle: (styleId: string) => void;
  onManageStyles: () => void;
  thinking: ThinkingLevel;
  onChangeThinking: (level: ThinkingLevel) => void;
  webEnabled: boolean;
  onToggleWeb: () => void;
  incognito: boolean;
  onToggleIncognito: () => void;
  skills: SkillItem[];
  mcpServers: McpServerConfig[];
  onToggleMcpServer: (name: string, disabled: boolean) => void;
  activeProject?: Project;
  isStreaming: boolean;
  userName: string;
  onSendMessage: (text: string, attachments: AttachmentItem[]) => void;
  onEditMessage: (messageId: string, newText: string) => void;
  onRetryMessage: (assistantMessageId: string) => void;
  onSelectBranchLeaf: (leafId: string) => void;
  onFeedback: (messageId: string, feedback: 'up' | 'down' | null) => void;
  onStopStreaming: () => void;
  onOpenArtifact: (artifactId: string) => void;
  onSyncArtifacts: (artifacts: ArtifactItem[]) => void;
  onToolDecision: (toolCallId: string, decision: 'approve' | 'always-allow' | 'deny') => void;
  onOpenMcpModal: () => void;
  onOpenProjectsModal: () => void;
}

const CATEGORY_CHIPS: Array<{
  id: string;
  label: string;
  icon: React.FC<{ className?: string }>;
  suggestions: string[];
}> = [
  {
    id: 'write',
    label: 'Write',
    icon: PenLine,
    suggestions: [
      'Draft a crisp executive summary from messy project notes',
      'Rewrite a technical RFC so non-engineers can follow the trade-offs',
      'Write a clear release announcement for OpenGravity v1.1',
    ],
  },
  {
    id: 'learn',
    label: 'Learn',
    icon: GraduationCap,
    suggestions: [
      'Explain SQLite FTS5 BM25 ranking with a concrete example',
      'Compare Model Context Protocol stdio vs Streamable HTTP transports',
      'Break down how React reconciliation handles keyed lists',
    ],
  },
  {
    id: 'code',
    label: 'Code',
    icon: Code2,
    suggestions: [
      'Scan this workspace and summarize its architecture cleanly',
      'Build an interactive React + Tailwind analytics dashboard in an Artifact',
      'Generate a Mermaid sequence diagram for the Electron + OpenCode bridge',
    ],
  },
  {
    id: 'life',
    label: 'Life stuff',
    icon: Coffee,
    suggestions: [
      'Plan a realistic weekly deep-work + fitness schedule',
      'Turn these loose errands into a prioritized checklist',
      'Suggest 5 quick high-protein dinner ideas under 20 minutes',
    ],
  },
  {
    id: 'choice',
    label: "OpenGravity's choice",
    icon: Compass,
    suggestions: [
      'Design a minimalist Pomodoro + ambient focus timer artifact',
      'Audit my active MCP hubs and suggest a high-leverage workflow',
      'Create a reusable SKILL.md for my daily debugging routine',
    ],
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
  styles: StyleItem[];
  activeStyleId: string;
  onSelectStyle: (id: string) => void;
  onManageStyles: () => void;
  thinking: ThinkingLevel;
  onChangeThinking: (level: ThinkingLevel) => void;
  webEnabled: boolean;
  onToggleWeb: () => void;
  incognito: boolean;
  onToggleIncognito: () => void;
  skills: SkillItem[];
  mcpServers: McpServerConfig[];
  onToggleMcpServer: (name: string, disabled: boolean) => void;
  isStreaming: boolean;
  onSend: () => void;
  onStop: () => void;
  onAttachFiles: () => void;
  onCaptureScreen: () => void;
  onOpenMcpModal: () => void;
  onOpenProjectsModal: () => void;
  onArrowUpEmpty?: () => void;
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
  styles,
  activeStyleId,
  onSelectStyle,
  onManageStyles,
  thinking,
  onChangeThinking,
  webEnabled,
  onToggleWeb,
  incognito,
  onToggleIncognito,
  skills,
  mcpServers,
  onToggleMcpServer,
  isStreaming,
  onSend,
  onStop,
  onAttachFiles,
  onCaptureScreen,
  onOpenMcpModal,
  onOpenProjectsModal,
  onArrowUpEmpty,
  placeholder,
  compact,
}) => {
  const [showModelMenu, setShowModelMenu] = useState(false);
  const [modelQuery, setModelQuery] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const currentModelObj = models.find((m) => m.id === selectedModel) || {
    id: selectedModel,
    label: selectedModel.replace('opencode-go/', ''),
    provider: 'opencode-go',
    supportsThinking: true,
  };

  const supportsThinking = currentModelObj.supportsThinking !== false;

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

  const readDroppedFiles = async (fileList: FileList) => {
    const added: AttachmentItem[] = [];
    for (const file of Array.from(fileList)) {
      const isImg = file.type.startsWith('image/');
      if (isImg) {
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.readAsDataURL(file);
        });
        added.push({
          id: `drop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          mimeType: file.type,
          size: file.size,
          dataUrl,
        });
      } else {
        const textContent = (await file.text()).slice(0, 100000);
        added.push({
          id: `drop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          mimeType: file.type || 'text/plain',
          size: file.size,
          textContent,
        });
      }
    }
    if (added.length) setAttachments((prev) => [...prev, ...added]);
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imgItem = items.find((i) => i.type.startsWith('image/'));
    if (!imgItem) return;
    const file = imgItem.getAsFile();
    if (!file) return;
    e.preventDefault();
    const dataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.readAsDataURL(file);
    });
    setAttachments((prev) => [
      ...prev,
      {
        id: `paste-${Date.now()}`,
        name: `pasted-image-${Date.now()}.png`,
        mimeType: file.type || 'image/png',
        size: file.size,
        dataUrl,
      },
    ]);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer?.files?.length) {
          readDroppedFiles(e.dataTransfer.files);
        }
      }}
      className={`composer-shadow relative w-full rounded-composer border bg-claude-input transition duration-150 ${
        isDragging
          ? 'border-claude-accent ring-2 ring-claude-accent/30'
          : 'border-claude-borderStrong focus-within:border-claude-accent/60'
      }`}
    >
      {isDragging && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-composer bg-claude-bg/85 text-xs font-medium text-claude-accent">
          Drop files here to attach
        </div>
      )}

      {/* Active Mode Badges (Web / Incognito) */}
      {(webEnabled || incognito) && (
        <div className="flex flex-wrap items-center gap-1.5 px-4 pt-2.5">
          {webEnabled && (
            <span className="inline-flex items-center gap-1 rounded-full bg-claude-accentSoft px-2 py-0.5 text-[11px] font-medium text-claude-accent">
              <Globe className="h-3 w-3" />
              Web search on
              <button
                type="button"
                aria-label="Disable web search"
                onClick={onToggleWeb}
                className="ml-0.5 hover:opacity-75"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
          {incognito && (
            <span className="inline-flex items-center gap-1 rounded-full border border-claude-borderStrong bg-claude-surface px-2 py-0.5 text-[11px] text-claude-textSecondary">
              <EyeOff className="h-3 w-3" />
              Incognito (no memory)
              <button
                type="button"
                aria-label="Disable incognito"
                onClick={onToggleIncognito}
                className="ml-0.5 hover:text-claude-text"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
        </div>
      )}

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
                aria-label={`Remove ${att.name}`}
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
        onPaste={handlePaste}
        onChange={(e) => {
          setInput(e.target.value);
          e.target.style.height = 'auto';
          e.target.style.height = `${Math.min(e.target.scrollHeight, 220)}px`;
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            onSend();
          } else if (e.key === 'ArrowUp' && !input.trim() && onArrowUpEmpty) {
            e.preventDefault();
            onArrowUpEmpty();
          }
        }}
        placeholder={placeholder}
        className="w-full resize-none bg-transparent px-4 pt-3.5 text-[15px] leading-relaxed text-claude-text placeholder:text-claude-textMuted focus:outline-none"
      />

      {/* Composer Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-2.5 pt-1">
        <div className="flex flex-wrap items-center gap-1">
          <PlusMenu
            onAttachFiles={onAttachFiles}
            onCaptureScreen={onCaptureScreen}
            onOpenProjects={onOpenProjectsModal}
            onInsertSkillPrompt={(skillName) =>
              setInput(input ? `${input}\nUse skill ${skillName}: ` : `Use skill ${skillName} to `)
            }
            skills={skills}
            webEnabled={webEnabled}
            onToggleWeb={onToggleWeb}
            incognito={incognito}
            onToggleIncognito={onToggleIncognito}
          />

          <ToolsPopover
            agentMode={agentMode}
            onSelectAgentMode={onSelectAgentMode}
            mcpServers={mcpServers}
            onToggleMcpServer={onToggleMcpServer}
            onOpenMcpModal={onOpenMcpModal}
          />

          <StylePicker
            styles={styles}
            activeStyleId={activeStyleId}
            onSelectStyle={onSelectStyle}
            onManageStyles={onManageStyles}
          />
        </div>

        <div className="flex items-center gap-1.5">
          {/* Model Picker Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowModelMenu((v) => !v)}
              aria-label="Select model"
              className="flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-claude-textSecondary transition hover:bg-claude-surfaceHover hover:text-claude-text"
            >
              <span className="max-w-[155px] truncate">{currentModelObj.label}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-claude-textMuted" />
            </button>

            {showModelMenu && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowModelMenu(false)} />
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

          <ThinkingControl
            visible={supportsThinking}
            level={thinking}
            onChange={onChangeThinking}
          />

          {isStreaming ? (
            <button
              type="button"
              onClick={onStop}
              aria-label="Stop generation"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-claude-accent text-white transition hover:bg-claude-accentHover"
            >
              <Square className="h-3 w-3 fill-current" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onSend}
              disabled={!input.trim() && attachments.length === 0}
              aria-label="Send message"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-claude-accent text-white transition hover:bg-claude-accentHover disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export const ChatArea: React.FC<ChatAreaProps> = ({
  threadMessages,
  allMessages,
  models,
  selectedModel,
  onSelectModel,
  agentMode,
  onSelectAgentMode,
  styles,
  activeStyleId,
  onSelectStyle,
  onManageStyles,
  thinking,
  onChangeThinking,
  webEnabled,
  onToggleWeb,
  incognito,
  onToggleIncognito,
  skills,
  mcpServers,
  onToggleMcpServer,
  activeProject,
  isStreaming,
  userName,
  onSendMessage,
  onEditMessage,
  onRetryMessage,
  onSelectBranchLeaf,
  onFeedback,
  onStopStreaming,
  onOpenArtifact,
  onSyncArtifacts,
  onToolDecision,
  onOpenMcpModal,
  onOpenProjectsModal,
}) => {
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [showJumpButton, setShowJumpButton] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const userScrolledUpRef = useRef(false);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const isAway = distanceFromBottom > 120;
    userScrolledUpRef.current = isAway;
    setShowJumpButton(isAway);
  };

  useEffect(() => {
    if (!userScrolledUpRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [threadMessages.length, threadMessages[threadMessages.length - 1]?.content]);

  const parsedMessages = useMemo(() => {
    const allArtifacts: ArtifactItem[] = [];
    const mapped = threadMessages.map((msg) => {
      if (msg.role !== 'assistant') {
        return { msg, cleanMarkdown: msg.content, artifacts: [] as ArtifactItem[] };
      }
      const parsed = extractArtifactsFromText(msg.content, msg.id, allArtifacts);
      allArtifacts.push(...parsed.artifacts);
      return { msg, ...parsed };
    });
    return { mapped, allArtifacts };
  }, [threadMessages]);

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
    userScrolledUpRef.current = false;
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

  const renderMarkdownWithArtifactCards = (
    cleanMd: string,
    msgArtifacts: ArtifactItem[],
    citations?: ChatMessage['citations']
  ) => {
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
            className="my-2.5 flex w-full max-w-md items-center justify-between gap-3 rounded-xl border border-claude-border bg-claude-surface px-3.5 py-2.5 text-left transition hover:border-claude-accent/60 hover:bg-claude-surfaceHover"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-claude-accentSoft text-claude-accent">
                <Layers className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-medium text-claude-text">{title}</div>
                <div className="text-[11px] text-claude-textMuted">
                  Click to open • {type.toUpperCase()} {art ? `v${art.version}` : ''}
                </div>
              </div>
            </div>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-claude-textMuted" />
          </button>
        );
      }

      if (!seg.trim()) return null;
      let html = marked.parse(seg) as string;
      if (citations && citations.length > 0) {
        html = html.replace(/\[(\d+)\]/g, (full, numStr) => {
          const found = citations.find((c) => String(c.index) === numStr);
          if (!found) return full;
          return `<a class="citation-chip" href="${found.url}" target="_blank" rel="noreferrer" title="${found.title}">${numStr}</a>`;
        });
      }
      return (
        <div
          key={idx}
          className="claude-prose"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    });
  };

  if (threadMessages.length === 0) {
    const activeChipObj = CATEGORY_CHIPS.find((c) => c.id === selectedCategory);
    return (
      <div className="flex min-w-0 min-h-0 flex-1 flex-col overflow-y-auto bg-claude-bg px-4 py-8">
        <div className="mx-auto flex min-h-full w-full max-w-[720px] flex-col items-center justify-center">
          <div className="mb-3 flex items-center justify-center text-claude-accent">
            <Sparkles className="h-7 w-7" />
          </div>
          <h1 className="text-center font-serif text-4xl font-normal tracking-tight text-claude-text">
            {greeting}, {userName}
          </h1>

          {activeProject && (
            <div className="mt-2.5 flex items-center gap-1.5 rounded-full border border-claude-border bg-claude-surface px-3 py-1 text-xs text-claude-textSecondary">
              <FolderKanban className="h-3.5 w-3.5 text-claude-accent" />
              <span>{activeProject.name}</span>
            </div>
          )}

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
              styles={styles}
              activeStyleId={activeStyleId}
              onSelectStyle={onSelectStyle}
              onManageStyles={onManageStyles}
              thinking={thinking}
              onChangeThinking={onChangeThinking}
              webEnabled={webEnabled}
              onToggleWeb={onToggleWeb}
              incognito={incognito}
              onToggleIncognito={onToggleIncognito}
              skills={skills}
              mcpServers={mcpServers}
              onToggleMcpServer={onToggleMcpServer}
              isStreaming={isStreaming}
              onSend={handleSubmit}
              onStop={onStopStreaming}
              onAttachFiles={handleAttachFiles}
              onCaptureScreen={handleCaptureScreen}
              onOpenMcpModal={onOpenMcpModal}
              onOpenProjectsModal={onOpenProjectsModal}
              placeholder="How can I help you today?"
              compact
            />
          </div>

          {/* Category Chips */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            {CATEGORY_CHIPS.map((chip) => {
              const Icon = chip.icon;
              const isSelected = selectedCategory === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setSelectedCategory(isSelected ? null : chip.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition ${
                    isSelected
                      ? 'border-claude-accent bg-claude-accentSoft font-medium text-claude-accent'
                      : 'border-claude-border bg-claude-surface/70 text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{chip.label}</span>
                </button>
              );
            })}
          </div>

          {activeChipObj && (
            <div className="mt-4 w-full space-y-1.5">
              {activeChipObj.suggestions.map((sug) => (
                <button
                  key={sug}
                  type="button"
                  onClick={() => onSendMessage(sug, [])}
                  className="flex w-full items-center justify-between rounded-xl border border-claude-border bg-claude-surface/70 px-4 py-2.5 text-left text-xs text-claude-textSecondary transition hover:border-claude-accent/40 hover:bg-claude-surfaceHover hover:text-claude-text"
                >
                  <span>{sug}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-claude-textMuted" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  const lastAssistantId = [...threadMessages].reverse().find((m) => m.role === 'assistant')?.id;
  const lastUserMsg = [...threadMessages].reverse().find((m) => m.role === 'user');

  return (
    <div className="relative flex min-w-0 min-h-0 flex-1 flex-col bg-claude-bg">
      {/* Message Stream */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6"
      >
        <div className="mx-auto max-w-[760px] space-y-6 pb-4">
          {parsedMessages.mapped.map(({ msg, cleanMarkdown, artifacts }) => {
            const branchInfo = getSiblingInfo(allMessages, msg.id);
            const isEditing = editingMsgId === msg.id;

            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="group">
                  <div className="rounded-xl bg-claude-surface px-4 py-3 text-[15px] text-claude-text">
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

                    {isEditing ? (
                      <div className="space-y-2">
                        <textarea
                          autoFocus
                          rows={3}
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                              setEditingMsgId(null);
                            } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                              e.preventDefault();
                              if (editDraft.trim()) {
                                onEditMessage(msg.id, editDraft.trim());
                                setEditingMsgId(null);
                              }
                            }
                          }}
                          className="w-full resize-y rounded-lg border border-claude-accent bg-claude-input p-2.5 text-sm text-claude-text focus:outline-none"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingMsgId(null)}
                            className="rounded-lg border border-claude-border px-3 py-1 text-xs text-claude-textSecondary hover:bg-claude-surfaceHover"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!editDraft.trim()) return;
                              onEditMessage(msg.id, editDraft.trim());
                              setEditingMsgId(null);
                            }}
                            className="rounded-lg bg-claude-accent px-3 py-1 text-xs font-medium text-white hover:bg-claude-accentHover"
                          >
                            Save &amp; Branch
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="whitespace-pre-wrap break-words leading-relaxed">
                        {msg.content}
                      </div>
                    )}
                  </div>

                  {!isEditing && (
                    <MessageActions
                      message={msg}
                      branchInfo={branchInfo}
                      onSelectLeaf={onSelectBranchLeaf}
                      onEdit={() => {
                        setEditingMsgId(msg.id);
                        setEditDraft(msg.content);
                      }}
                    />
                  )}
                </div>
              );
            }

            return (
              <div key={msg.id} className="group min-w-0 space-y-2 overflow-hidden">
                {msg.thinking && (
                  <ThinkingAccordion
                    thinking={msg.thinking}
                    isStreaming={Boolean(msg.isStreaming)}
                    durationMs={msg.thinkingDurationMs}
                  />
                )}

                {msg.toolCalls && msg.toolCalls.length > 0 && (
                  <div className="space-y-1.5">
                    {msg.toolCalls.map((tc) => (
                      <ToolCallCard key={tc.id} toolCall={tc} onDecision={onToolDecision} />
                    ))}
                  </div>
                )}

                <div className="min-w-0">
                  {renderMarkdownWithArtifactCards(cleanMarkdown, artifacts, msg.citations)}
                </div>

                {msg.isStreaming && !msg.content && !msg.thinking && (
                  <ThinkingIndicator />
                )}

                {msg.citations && msg.citations.length > 0 && (
                  <SourcesPanel citations={msg.citations} />
                )}

                {msg.error && (
                  <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
                    {msg.error}
                  </div>
                )}

                {!msg.isStreaming && (
                  <MessageActions
                    message={msg}
                    isLastAssistant={msg.id === lastAssistantId}
                    branchInfo={branchInfo}
                    onSelectLeaf={onSelectBranchLeaf}
                    onRetry={() => onRetryMessage(msg.id)}
                    onFeedback={(fb) => onFeedback(msg.id, fb)}
                  />
                )}
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>
      </div>

      {showJumpButton && (
        <button
          type="button"
          onClick={() => {
            userScrolledUpRef.current = false;
            setShowJumpButton(false);
            bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
          }}
          aria-label="Jump to latest message"
          className="absolute bottom-28 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-claude-borderStrong bg-claude-surface px-3 py-1.5 text-xs font-medium text-claude-text shadow-lg transition hover:bg-claude-surfaceHover"
        >
          <ArrowDown className="h-3.5 w-3.5 text-claude-accent" />
          Jump to latest
        </button>
      )}

      {/* Bottom Floating Composer */}
      <div className="shrink-0 px-4 pb-4 pt-1 sm:px-6">
        <div className="mx-auto max-w-[760px]">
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
            styles={styles}
            activeStyleId={activeStyleId}
            onSelectStyle={onSelectStyle}
            onManageStyles={onManageStyles}
            thinking={thinking}
            onChangeThinking={onChangeThinking}
            webEnabled={webEnabled}
            onToggleWeb={onToggleWeb}
            incognito={incognito}
            onToggleIncognito={onToggleIncognito}
            skills={skills}
            mcpServers={mcpServers}
            onToggleMcpServer={onToggleMcpServer}
            isStreaming={isStreaming}
            onSend={handleSubmit}
            onStop={onStopStreaming}
            onAttachFiles={handleAttachFiles}
            onCaptureScreen={handleCaptureScreen}
            onOpenMcpModal={onOpenMcpModal}
            onOpenProjectsModal={onOpenProjectsModal}
            onArrowUpEmpty={() => {
              if (lastUserMsg) {
                setEditingMsgId(lastUserMsg.id);
                setEditDraft(lastUserMsg.content);
              }
            }}
            placeholder={`Reply to ${currentModelObj.label}...`}
          />
        </div>
      </div>
    </div>
  );
};

const ThinkingAccordion: React.FC<{
  thinking: string;
  isStreaming: boolean;
  durationMs?: number;
}> = ({ thinking, isStreaming, durationMs }) => {
  const [open, setOpen] = useState(false);
  const secs = durationMs ? Math.max(1, Math.round(durationMs / 1000)) : null;

  return (
    <div className="my-1.5 overflow-hidden rounded-xl border border-claude-border bg-claude-surface/60">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Toggle thinking process"
        className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-claude-textSecondary transition hover:bg-claude-surfaceHover"
      >
        <Brain className="h-3.5 w-3.5 shrink-0 text-claude-accent" />
        <span className="font-medium">
          {isStreaming
            ? 'Thinking...'
            : secs
            ? `Thought for ${secs}s`
            : 'Thought process'}
        </span>
        <ChevronDown
          className={`ml-auto h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div className="max-h-56 overflow-y-auto border-t border-claude-border bg-claude-code px-3 py-2 font-mono text-[11px] leading-relaxed text-claude-textMuted whitespace-pre-wrap">
          {thinking}
        </div>
      )}
    </div>
  );
};
