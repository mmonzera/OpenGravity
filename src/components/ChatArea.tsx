import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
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
  Telescope,
  Minimize2,
  Mic,
  MicOff,
  Volume2,
} from 'lucide-react';
import { marked } from 'marked';
import {
  AgentMode,
  ArtifactItem,
  AttachmentItem,
  ChatMessage,
  CoworkTaskItem,
  McpServerConfig,
  ModelOption,
  Project,
  SkillItem,
  StyleItem,
  ThinkingLevel,
} from '../types';
import { AgentActivityGroup } from './ToolCallCard';
import {
  applyArtifactOverrides,
  extractArtifactsFromText,
  extractArtifactsFromToolCalls,
} from '../utils/artifactParser';
import {
  extractQuestionsFromText,
  extractQuestionsFromToolCalls,
  InteractiveQuestionBlock,
} from '../utils/questionParser';
import { InteractiveQuestionsCard } from './InteractiveQuestionsCard';
import { getSiblingInfo } from '../utils/conversationTree';
import { deriveLiveFocus } from '../utils/toolSummary';
import { MessageActions } from './MessageActions';
import {
  AgentWorkingHeader,
  InlineStepsCard,
  ThinkingBlock,
} from './ThinkingIndicator';
import { OpenGravityLogo } from './OpenGravityLogo';
import { SourcesPanel } from './SourcesPanel';
import { PlusMenu, StylePicker, ThinkingControl, ToolsPopover } from './ComposerMenu';
import { ComposerPopupItem, MentionSlashPopup } from './MentionSlashPopup';

export type SlashActionName =
  | 'research'
  | 'compact'
  | 'tasks'
  | 'schedule'
  | 'skills'
  | 'mcp'
  | 'export-md'
  | 'export-pdf'
  | 'incognito'
  | 'clear'
  | 'browser'
  | 'sandbox'
  | 'split'
  | 'voice'
  | 'canvas';

export function parseMessageSkillBadges(
  rawText: string,
  knownSkills?: SkillItem[]
): { skills: string[]; cleanText: string } {
  const skillsFound: string[] = [];
  let rest = String(rawText || '');
  const enabledNames = new Set(
    (knownSkills || []).map((s) => String(s.name || '').toLowerCase())
  );

  while (true) {
    const tagMatch = rest.match(/^\[skill:([a-zA-Z0-9_-]+)\](?:\r?\n)?/i);
    if (tagMatch) {
      skillsFound.push(tagMatch[1]);
      rest = rest.slice(tagMatch[0].length);
      continue;
    }
    const legacyMatch = rest.match(/^Use skill\s+([a-zA-Z0-9_-]+)\s*(?:to\b|:)\s*/i);
    if (legacyMatch) {
      skillsFound.push(legacyMatch[1]);
      rest = rest.slice(legacyMatch[0].length);
      continue;
    }
    const slashMatch = rest.match(/^\/([a-zA-Z0-9_-]+)(?:\r?\n|\s+(?=\S))/);
    if (slashMatch && enabledNames.has(slashMatch[1].toLowerCase())) {
      skillsFound.push(slashMatch[1]);
      rest = rest.slice(slashMatch[0].length);
      continue;
    }
    break;
  }

  return {
    skills: Array.from(new Set(skillsFound)),
    cleanText: rest,
  };
}

export function composeInputWithSkillBadges(skillsList: string[], cleanText: string): string {
  const unique = Array.from(new Set(skillsList.filter(Boolean)));
  if (unique.length === 0) return cleanText;
  return `${unique.map((s) => `[skill:${s}]`).join('\n')}\n${cleanText}`;
}

interface ChatAreaProps {
  conversationKey?: string;
  threadMessages: ChatMessage[];
  allMessages: ChatMessage[];
  conversationArtifacts?: ArtifactItem[];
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
  researchMode: boolean;
  onToggleResearchMode: () => void;
  incognito: boolean;
  onToggleIncognito: () => void;
  skills: SkillItem[];
  mcpServers: McpServerConfig[];
  onToggleMcpServer: (name: string, disabled: boolean) => void;
  projects: Project[];
  activeProject?: Project;
  activeTasks?: CoworkTaskItem[];
  isStreaming: boolean;
  isCompacting?: boolean;
  userName: string;
  voiceMode?: boolean;
  onToggleVoiceMode?: () => void;
  voiceLanguage?: string;
  hasWhisperStt?: boolean;
  onVoiceError?: (msg: string) => void;
  externalAttachments?: AttachmentItem[];
  onClearExternalAttachments?: () => void;
  draftAppendText?: string;
  onClearDraftAppendText?: () => void;
  onSendMessage: (text: string, attachments: AttachmentItem[]) => void;
  onEditMessage: (messageId: string, newText: string) => void;
  onRetryMessage: (assistantMessageId: string) => void;
  onSelectBranchLeaf: (leafId: string) => void;
  onFeedback: (messageId: string, feedback: 'up' | 'down' | null) => void;
  onStopStreaming: () => void;
  onCompactChat: () => void;
  onRunSlashAction: (action: SlashActionName) => void;
  onSelectProjectFromMention?: (projectId: string) => void;
  onOpenArtifact: (artifactId: string) => void;
  onSyncArtifacts: (artifacts: ArtifactItem[]) => void;
  onToolDecision: (toolCallId: string, decision: 'approve' | 'always-allow' | 'deny') => void;
  onOpenMcpModal: () => void;
  onOpenProjectsModal: () => void;
  onOpenProvidersModal?: () => void;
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

export interface ComposerBoxProps {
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
  researchMode: boolean;
  onToggleResearchMode: () => void;
  incognito: boolean;
  onToggleIncognito: () => void;
  skills: SkillItem[];
  mcpServers: McpServerConfig[];
  onToggleMcpServer: (name: string, disabled: boolean) => void;
  projects: Project[];
  activeProject?: Project;
  estimatedTokens: number;
  canCompact: boolean;
  isCompacting?: boolean;
  onCompactChat: () => void;
  onRunSlashAction: (action: SlashActionName) => void;
  onSelectProjectFromMention?: (projectId: string) => void;
  voiceMode?: boolean;
  onToggleVoiceMode?: () => void;
  voiceLanguage?: string;
  hasWhisperStt?: boolean;
  onVoiceError?: (msg: string) => void;
  isStreaming: boolean;
  onSend: () => void;
  onStop: () => void;
  onAttachFiles: () => void;
  onCaptureScreen: () => void;
  onOpenMcpModal: () => void;
  onOpenProjectsModal: () => void;
  onOpenProvidersModal?: () => void;
  onArrowUpEmpty?: () => void;
  placeholder: string;
  compact?: boolean;
}

export const ComposerBox: React.FC<ComposerBoxProps> = ({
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
  researchMode,
  onToggleResearchMode,
  incognito,
  onToggleIncognito,
  skills,
  mcpServers,
  onToggleMcpServer,
  projects,
  activeProject,
  estimatedTokens,
  canCompact,
  isCompacting,
  onCompactChat,
  onRunSlashAction,
  onSelectProjectFromMention,
  voiceMode,
  onToggleVoiceMode,
  voiceLanguage,
  hasWhisperStt,
  onVoiceError,
  isStreaming,
  onSend,
  onStop,
  onAttachFiles,
  onCaptureScreen,
  onOpenMcpModal,
  onOpenProjectsModal,
  onOpenProvidersModal,
  onArrowUpEmpty,
  placeholder,
  compact,
}) => {
  const [showModelMenu, setShowModelMenu] = useState(false);
  const [modelQuery, setModelQuery] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [workspaceFiles, setWorkspaceFiles] = useState<Array<{ relativePath: string; fullPath: string; size: number }>>([]);
  const [popupSelIdx, setPopupSelIdx] = useState(0);
  const [popupDismissed, setPopupDismissed] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const speechRecRef = useRef<any>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (isStreaming) {
      setShowModelMenu(false);
    }
  }, [isStreaming]);

  const toggleVoiceDictation = async () => {
    if (isRecording) {
      try {
        mediaRecRef.current?.stop();
      } catch {}
      try {
        speechRecRef.current?.stop();
      } catch {}
      setIsRecording(false);
      return;
    }

    if (hasWhisperStt && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const rec = new MediaRecorder(stream);
        audioChunksRef.current = [];
        rec.ondataavailable = (ev) => {
          if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
        };
        rec.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(audioChunksRef.current, { type: rec.mimeType || 'audio/webm' });
          if (blob.size < 200) return;
          setIsTranscribing(true);
          try {
            const ab = await blob.arrayBuffer();
            const bytes = new Uint8Array(ab);
            let bin = '';
            for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
            const res = await window.openGravity.voiceTranscribe({
              audioBase64: btoa(bin),
              mimeType: rec.mimeType || 'audio/webm',
              language: voiceLanguage || 'id-ID',
            });
            if (res?.text) {
              setInput(input ? `${input} ${res.text}` : res.text);
              textareaRef.current?.focus();
            } else if (res?.error) {
              onVoiceError?.(res.error);
            }
          } finally {
            setIsTranscribing(false);
          }
        };
        mediaRecRef.current = rec;
        rec.start();
        setIsRecording(true);
        return;
      } catch (err: any) {
        onVoiceError?.(err?.message || 'Microphone access denied.');
        return;
      }
    }

    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      onVoiceError?.('Speech recognition unavailable. Configure Whisper STT in Settings > Capabilities.');
      return;
    }
    try {
      const recognition = new SpeechRec();
      recognition.lang = voiceLanguage || 'id-ID';
      recognition.interimResults = false;
      recognition.continuous = false;
      recognition.onresult = (ev: any) => {
        const transcript = Array.from(ev.results || [])
          .map((r: any) => r[0]?.transcript || '')
          .join(' ')
          .trim();
        if (transcript) {
          setInput(input ? `${input} ${transcript}` : transcript);
          textareaRef.current?.focus();
        }
      };
      recognition.onerror = (ev: any) => {
        setIsRecording(false);
        onVoiceError?.(
          ev?.error === 'network' || ev?.error === 'service-not-allowed'
            ? 'Built-in speech requires online engine. Set Whisper STT URL/Key in Settings > Capabilities.'
            : `Dictation error: ${ev?.error || 'unknown'}`
        );
      };
      recognition.onend = () => setIsRecording(false);
      speechRecRef.current = recognition;
      recognition.start();
      setIsRecording(true);
    } catch (err: any) {
      onVoiceError?.(err?.message || 'Failed starting voice dictation.');
    }
  };

  const currentModelObj = models.find((m) => m.id === selectedModel) || {
    id: selectedModel,
    label: selectedModel.replace('opencode-go/', ''),
    provider: 'opencode-go',
    supportsThinking: true,
    contextWindow: 128000,
  };

  const contextLimit = currentModelObj.contextWindow || 128000;
  const contextPct = Math.min(100, Math.round((estimatedTokens / contextLimit) * 100));
  const supportsThinking = currentModelObj.supportsThinking !== false;

  const { skills: activeSkillBadges, cleanText: visibleInput } = useMemo(
    () => parseMessageSkillBadges(input, skills),
    [input, skills]
  );

  const addSkillBadge = (skillName: string, nextVisible?: string) => {
    const cleanName = String(skillName || '').trim();
    if (!cleanName) return;
    const nextSkills = activeSkillBadges.includes(cleanName)
      ? activeSkillBadges
      : [...activeSkillBadges, cleanName];
    setInput(composeInputWithSkillBadges(nextSkills, nextVisible ?? visibleInput));
  };

  const removeSkillBadge = (skillName: string) => {
    const nextSkills = activeSkillBadges.filter((s) => s !== skillName);
    setInput(composeInputWithSkillBadges(nextSkills, visibleInput));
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

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    if (!visibleInput) {
      el.style.height = '';
    } else {
      el.style.height = 'auto';
      el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
    }
  }, [visibleInput]);

  // Detect active /slash or @mention token at the end of visible input
  const triggerMatch = useMemo(() => {
    if (popupDismissed) return null;
    const m = visibleInput.match(/(?:^|\s)([/@])([^\s/@]*)$/);
    if (!m) return null;
    const prefix = m[1] as '/' | '@';
    const query = m[2] || '';
    const tokenStart = visibleInput.length - query.length - 1;
    return { mode: prefix === '/' ? ('slash' as const) : ('mention' as const), query, tokenStart };
  }, [visibleInput, popupDismissed]);

  useEffect(() => {
    setPopupSelIdx(0);
  }, [triggerMatch?.mode, triggerMatch?.query]);

  useEffect(() => {
    if (triggerMatch?.mode === 'mention') {
      window.openGravity
        .listWorkspaceFiles(activeProject?.workspacePath)
        .then((files) => setWorkspaceFiles(files || []))
        .catch(() => {});
    }
  }, [triggerMatch?.mode, activeProject?.workspacePath]);

  const popupItems = useMemo<ComposerPopupItem[]>(() => {
    if (!triggerMatch) return [];
    const q = triggerMatch.query.toLowerCase();

    if (triggerMatch.mode === 'slash') {
      const cmds: ComposerPopupItem[] = [
        { id: 'cmd-canvas', kind: 'command', label: '/canvas', description: 'Toggle Stitch Design Canvas & Artifacts', badge: 'UI' },
        { id: 'cmd-research', kind: 'command', label: '/research', description: 'Toggle Deep Research Mode', badge: 'Mode' },
        { id: 'cmd-browser', kind: 'command', label: '/browser', description: 'Toggle Embedded Browser Pane', badge: 'Web' },
        { id: 'cmd-sandbox', kind: 'command', label: '/sandbox', description: 'Open Code Execution Sandbox', badge: 'Run' },
        { id: 'cmd-split', kind: 'command', label: '/split', description: 'Toggle Split Session (dual chat)', badge: 'Split' },
        { id: 'cmd-voice', kind: 'command', label: '/voice', description: 'Toggle Voice Mode auto-read', badge: 'Voice' },
        { id: 'cmd-compact', kind: 'command', label: '/compact', description: 'Summarize & compact chat context', badge: 'Context' },
        { id: 'cmd-tasks', kind: 'command', label: '/tasks', description: 'Toggle Cowork Task & Subagent Panel', badge: 'Cowork' },
        { id: 'cmd-schedule', kind: 'command', label: '/schedule', description: 'Manage scheduled prompts', badge: 'Auto' },
        { id: 'cmd-skills', kind: 'command', label: '/skills', description: 'Open Skills Library', badge: 'Skills' },
        { id: 'cmd-mcp', kind: 'command', label: '/mcp', description: 'Open MCP & .mcpb Marketplace', badge: 'MCP' },
        { id: 'cmd-export-pdf', kind: 'command', label: '/export', description: 'Export conversation to PDF', badge: 'PDF' },
        { id: 'cmd-incognito', kind: 'command', label: '/incognito', description: 'Toggle Incognito mode', badge: 'Privacy' },
        { id: 'cmd-clear', kind: 'command', label: '/clear', description: 'Start a fresh conversation', badge: 'Chat' },
      ];
      const skillItems: ComposerPopupItem[] = skills
        .filter((s) => s.enabled)
        .map((s) => ({
          id: `skill-${s.name}`,
          kind: 'skill',
          label: `/${s.name}`,
          description: s.description,
          badge: 'Skill',
          payload: s.name,
        }));
      return [...skillItems, ...cmds]
        .filter((i) => !q || i.label.toLowerCase().includes(q) || i.description.toLowerCase().includes(q))
        .slice(0, 12);
    }

    // '@' mentions: files, projects, docs, mcp servers
    const items: ComposerPopupItem[] = [
      ...workspaceFiles.map((f) => ({
        id: `file-${f.relativePath}`,
        kind: 'file' as const,
        label: `@${f.relativePath}`,
        description: `${Math.max(1, Math.round(f.size / 1024))} KB`,
        badge: 'File',
        payload: f,
      })),
      ...(activeProject?.knowledgeDocs || []).map((d) => ({
        id: `doc-${d.id}`,
        kind: 'doc' as const,
        label: `@doc:${d.name}`,
        description: `${Math.max(1, Math.round(d.sizeBytes / 1024))} KB`,
        badge: 'Doc',
        payload: d,
      })),
      ...projects.map((p) => ({
        id: `proj-${p.id}`,
        kind: 'project' as const,
        label: `@project:${p.name}`,
        description: p.workspacePath,
        badge: 'Project',
        payload: p,
      })),
      ...mcpServers.map((m) => ({
        id: `mcp-${m.name}`,
        kind: 'mcp' as const,
        label: `@mcp:${m.name}`,
        description: `${m.tools.length} tools`,
        badge: 'MCP',
        payload: m,
      })),
    ];

    return items
      .filter((i) => !q || i.label.toLowerCase().includes(q) || i.description.toLowerCase().includes(q))
      .slice(0, 14);
  }, [triggerMatch, skills, workspaceFiles, activeProject, projects, mcpServers]);

  const handleSelectPopupItem = async (item: ComposerPopupItem) => {
    if (!triggerMatch) return;
    const before = visibleInput.slice(0, triggerMatch.tokenStart);

    if (item.kind === 'command') {
      setInput(composeInputWithSkillBadges(activeSkillBadges, before.trimEnd()));
      const actionMap: Record<string, SlashActionName> = {
        'cmd-research': 'research',
        'cmd-compact': 'compact',
        'cmd-tasks': 'tasks',
        'cmd-schedule': 'schedule',
        'cmd-skills': 'skills',
        'cmd-mcp': 'mcp',
        'cmd-export-pdf': 'export-pdf',
        'cmd-incognito': 'incognito',
        'cmd-clear': 'clear',
        'cmd-browser': 'browser',
        'cmd-sandbox': 'sandbox',
        'cmd-split': 'split',
        'cmd-voice': 'voice',
        'cmd-canvas': 'canvas',
      };
      const act = actionMap[item.id];
      if (act) onRunSlashAction(act);
      return;
    }

    if (item.kind === 'skill') {
      addSkillBadge(String(item.payload || ''), before.trimEnd());
      textareaRef.current?.focus();
      return;
    }

    if (item.kind === 'file' && item.payload?.fullPath) {
      setInput(composeInputWithSkillBadges(activeSkillBadges, `${before}${item.label} `));
      const att = await window.openGravity.readFileAttachment(item.payload.fullPath);
      if (att) {
        setAttachments((prev) =>
          prev.some((a) => a.path === att.path && a.name === att.name) ? prev : [...prev, att]
        );
      }
      textareaRef.current?.focus();
      return;
    }

    if (item.kind === 'project' && item.payload?.id && onSelectProjectFromMention) {
      onSelectProjectFromMention(item.payload.id);
      setInput(composeInputWithSkillBadges(activeSkillBadges, before.trimEnd()));
      textareaRef.current?.focus();
      return;
    }

    setInput(composeInputWithSkillBadges(activeSkillBadges, `${before}${item.label} `));
    textareaRef.current?.focus();
  };

  const readDroppedFiles = async (fileList: FileList) => {
    const payload: Array<{ name: string; path?: string; mimeType?: string; base64?: string }> = [];
    for (const file of Array.from(fileList)) {
      const diskPath = window.openGravity.getFilePath(file);
      if (diskPath) {
        payload.push({ name: file.name, path: diskPath, mimeType: file.type });
      } else {
        const ab = await file.arrayBuffer();
        const bytes = new Uint8Array(ab);
        let binary = '';
        for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
        payload.push({
          name: file.name,
          mimeType: file.type,
          base64: btoa(binary),
        });
      }
    }
    if (payload.length === 0) return;
    const parsed = await window.openGravity.parseDroppedFiles(payload);
    if (parsed?.length) {
      setAttachments((prev) => [...prev, ...parsed]);
    }
  };

  const readClipboardImageFile = async (
    file: File
  ): Promise<{ dataUrl: string; mimeType: string; ext: string; textContent?: string }> => {
    const rawType = (file.type || 'image/png').toLowerCase();
    const rawDataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.readAsDataURL(file);
    });

    if (rawType === 'image/svg+xml') {
      const textContent = await file.text().catch(() => undefined);
      return { dataUrl: rawDataUrl, mimeType: 'image/svg+xml', ext: 'svg', textContent };
    }

    if (['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(rawType)) {
      const ext = rawType === 'image/jpeg' ? 'jpg' : rawType.split('/')[1] || 'png';
      return { dataUrl: rawDataUrl, mimeType: rawType, ext };
    }

    // Normalize BMP or uncommon clipboard bitmaps to PNG so all vision models accept it
    try {
      const pngDataUrl = await new Promise<string>((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || img.width || 1;
          canvas.height = img.naturalHeight || img.height || 1;
          const ctx = canvas.getContext('2d');
          if (!ctx) return reject(new Error('Canvas context unavailable'));
          ctx.drawImage(img, 0, 0);
          resolve(canvas.toDataURL('image/png'));
        };
        img.onerror = () => reject(new Error('Failed decoding clipboard image'));
        img.src = rawDataUrl;
      });
      return { dataUrl: pngDataUrl, mimeType: 'image/png', ext: 'png' };
    } catch {
      return { dataUrl: rawDataUrl, mimeType: rawType, ext: 'png' };
    }
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imgItems = items.filter((i) => i.kind === 'file' && i.type.startsWith('image/'));
    if (imgItems.length > 0) {
      e.preventDefault();
      const added: AttachmentItem[] = [];
      for (let i = 0; i < imgItems.length; i++) {
        const file = imgItems[i].getAsFile();
        if (!file) continue;
        const normalized = await readClipboardImageFile(file);
        const ts = Date.now();
        added.push({
          id: `paste-${ts}-${i}`,
          name: file.name || `pasted-image-${ts}-${i}.${normalized.ext}`,
          mimeType: normalized.mimeType,
          size: file.size || normalized.dataUrl.length,
          dataUrl: normalized.dataUrl,
          textContent: normalized.textContent,
        });
      }
      if (added.length > 0) {
        setAttachments((prev) => [...prev, ...added]);
      }
      return;
    }

    if (e.clipboardData?.files && e.clipboardData.files.length > 0) {
      e.preventDefault();
      await readDroppedFiles(e.clipboardData.files);
    }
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
      className={`composer-shadow relative w-full rounded-[22px] border bg-claude-input transition duration-150 ${
        isDragging
          ? 'border-claude-accent ring-2 ring-claude-accent/30'
          : 'border-claude-borderStrong focus-within:border-claude-accent/45'
      }`}
    >
      {isDragging && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-composer bg-claude-bg/85 text-xs font-medium text-claude-accent">
          Drop files, PDF, DOCX, XLSX, or images here
        </div>
      )}

      {triggerMatch && popupItems.length > 0 && (
        <MentionSlashPopup
          mode={triggerMatch.mode}
          items={popupItems}
          selectedIndex={popupSelIdx}
          onHover={setPopupSelIdx}
          onSelect={handleSelectPopupItem}
        />
      )}

      {/* Active Mode & Skill Badges */}
      {(activeSkillBadges.length > 0 || researchMode || webEnabled || voiceMode || incognito) && (
        <div className="flex flex-wrap items-center gap-1.5 px-4 pt-2.5">
          {activeSkillBadges.map((sk) => (
            <span
              key={sk}
              data-skill-badge={sk}
              className="inline-flex items-center gap-1.5 rounded-full border border-claude-accent/35 bg-claude-accentSoft px-2.5 py-0.5 text-[11px] font-medium text-claude-accent"
            >
              <Sparkles className="h-3 w-3 shrink-0" />
              <span className="font-mono">{sk}</span>
              <button
                type="button"
                aria-label={`Remove skill ${sk}`}
                onClick={() => removeSkillBadge(sk)}
                className="ml-0.5 rounded-full hover:opacity-75"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          {researchMode && (
            <span className="inline-flex items-center gap-1 rounded-full bg-claude-accentSoft px-2 py-0.5 text-[11px] font-medium text-claude-accent">
              <Telescope className="h-3 w-3" />
              Deep Research on
              <button
                type="button"
                aria-label="Disable deep research mode"
                onClick={onToggleResearchMode}
                className="ml-0.5 hover:opacity-75"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
          {voiceMode && (
            <span className="inline-flex items-center gap-1 rounded-full bg-claude-accentSoft px-2 py-0.5 text-[11px] font-medium text-claude-accent">
              <Volume2 className="h-3 w-3" />
              Voice Mode on
              {onToggleVoiceMode && (
                <button
                  type="button"
                  aria-label="Disable voice mode"
                  onClick={onToggleVoiceMode}
                  className="ml-0.5 hover:opacity-75"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </span>
          )}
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
              {att.docMeta && (
                <span className="rounded bg-claude-bg px-1 py-0.5 text-[9px] text-claude-textMuted">
                  {att.docMeta.format}
                  {att.docMeta.pages ? ` ${att.docMeta.pages}p` : ''}
                  {att.docMeta.sheets ? ` ${att.docMeta.sheets}sh` : ''}
                </span>
              )}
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
        value={visibleInput}
        onPaste={handlePaste}
        onChange={(e) => {
          setPopupDismissed(false);
          setInput(composeInputWithSkillBadges(activeSkillBadges, e.target.value));
          e.target.style.height = 'auto';
          e.target.style.height = `${Math.min(e.target.scrollHeight, 220)}px`;
        }}
        onKeyDown={(e) => {
          if (triggerMatch && popupItems.length > 0) {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setPopupSelIdx((i) => (i + 1) % popupItems.length);
              return;
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              setPopupSelIdx((i) => (i - 1 + popupItems.length) % popupItems.length);
              return;
            }
            if (e.key === 'Enter' || e.key === 'Tab') {
              e.preventDefault();
              handleSelectPopupItem(popupItems[popupSelIdx] || popupItems[0]);
              return;
            }
            if (e.key === 'Escape') {
              e.preventDefault();
              setPopupDismissed(true);
              return;
            }
          }
          if (e.key === 'Backspace' && !visibleInput && activeSkillBadges.length > 0) {
            e.preventDefault();
            removeSkillBadge(activeSkillBadges[activeSkillBadges.length - 1]);
            return;
          }
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            onSend();
          } else if (e.key === 'ArrowUp' && !visibleInput.trim() && onArrowUpEmpty) {
            e.preventDefault();
            onArrowUpEmpty();
          }
        }}
        placeholder={
          activeSkillBadges.length > 0
            ? `Tulis instruksi untuk ${activeSkillBadges.map((s) => `/${s}`).join(', ')}...`
            : `${placeholder} (Type / for commands & skills, @ for files)`
        }
        className="w-full resize-none bg-transparent px-4 pt-3.5 text-[15px] leading-relaxed text-claude-text placeholder:text-claude-textMuted focus:outline-none"
      />

      {/* Composer Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-2.5 pt-1">
        <div className="flex flex-wrap items-center gap-1">
          <PlusMenu
            onAttachFiles={onAttachFiles}
            onCaptureScreen={onCaptureScreen}
            onOpenProjects={onOpenProjectsModal}
            onInsertSkillPrompt={(skillName) => {
              addSkillBadge(skillName);
              textareaRef.current?.focus();
            }}
            skills={skills}
            webEnabled={webEnabled}
            onToggleWeb={onToggleWeb}
            researchMode={researchMode}
            onToggleResearchMode={onToggleResearchMode}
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

          <button
            type="button"
            onClick={onToggleResearchMode}
            aria-label="Toggle deep research mode"
            className={`flex h-7 items-center gap-1 rounded-lg px-2 text-xs transition ${
              researchMode
                ? 'bg-claude-accentSoft font-medium text-claude-accent'
                : 'text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text'
            }`}
          >
            <Telescope className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Research</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Context Token Meter + Compact */}
          {estimatedTokens > 0 && (
            <div className="hidden items-center gap-1.5 px-1.5 py-1 text-[11px] text-claude-textMuted md:flex">
              <div className="h-1 w-10 overflow-hidden rounded-full bg-claude-surface">
                <div
                  className={`h-full transition-all ${
                    contextPct >= 85
                      ? 'bg-red-400'
                      : contextPct >= 65
                      ? 'bg-amber-400'
                      : 'bg-claude-accent'
                  }`}
                  style={{ width: `${contextPct}%` }}
                />
              </div>
              <span className="font-mono text-[10.5px]">
                {estimatedTokens >= 1000
                  ? `${(estimatedTokens / 1000).toFixed(1)}k`
                  : estimatedTokens}
                /{Math.round(contextLimit / 1000)}k
              </span>
              {canCompact && (
                <button
                  type="button"
                  disabled={isCompacting}
                  onClick={onCompactChat}
                  aria-label="Compact conversation context"
                  className="ml-0.5 inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-medium text-claude-accent transition hover:bg-claude-accentSoft disabled:opacity-50"
                >
                  <Minimize2 className="h-2.5 w-2.5" />
                  {isCompacting ? '...' : 'Compact'}
                </button>
              )}
            </div>
          )}
          {/* Model Picker Dropdown */}
          <div className="relative">
            {models.length === 0 ? (
              <button
                type="button"
                onClick={() => onOpenProvidersModal?.()}
                aria-label="Connect provider"
                className="flex h-7 items-center gap-1.5 rounded-lg border border-claude-accent/40 bg-claude-accentSoft px-2.5 text-xs font-medium text-claude-accent transition hover:opacity-90"
              >
                <Sparkles className="h-3 w-3" />
                <span>+ Connect Provider</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={isStreaming}
                  onClick={() => {
                    if (!isStreaming) setShowModelMenu((v) => !v);
                  }}
                  aria-label="Select model"
                  title={
                    isStreaming
                      ? 'Model dikunci selama proses berjalan di sesi ini'
                      : 'Select model'
                  }
                  className="flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-claude-textSecondary transition hover:bg-claude-surfaceHover hover:text-claude-text disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-claude-textSecondary"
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
                                <div className="flex items-center gap-1.5 truncate font-mono text-[10px] text-claude-textMuted">
                                  <span>{m.id}</span>
                                  {m.providerName && (
                                    <span className="font-sans opacity-75">• {m.providerName}</span>
                                  )}
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-1">
                                {m.supportsImageGen && (
                                  <span className="rounded bg-claude-accentSoft px-1.5 py-0.5 text-[9px] font-medium text-claude-accent">
                                    IMG
                                  </span>
                                )}
                                {m.isFree && (
                                  <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400">
                                    FREE
                                  </span>
                                )}
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                      {onOpenProvidersModal && (
                        <div className="border-t border-claude-border p-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setShowModelMenu(false);
                              setModelQuery('');
                              onOpenProvidersModal();
                            }}
                            className="flex w-full items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-claude-accent transition hover:bg-claude-accentSoft"
                          >
                            + Add / Manage Providers &amp; Models...
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </>
            )}
          </div>

          <ThinkingControl
            visible={supportsThinking}
            level={thinking}
            onChange={onChangeThinking}
          />

          <button
            type="button"
            disabled={isTranscribing}
            onClick={toggleVoiceDictation}
            aria-label={isRecording ? 'Stop voice dictation' : 'Start voice dictation'}
            className={`agy-press flex h-8 w-8 items-center justify-center rounded-full transition ${
              isRecording
                ? 'animate-pulse bg-red-500/20 text-red-400 ring-1 ring-red-400/50'
                : 'text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text'
            }`}
          >
            {isRecording ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
          </button>

          {isStreaming ? (
            <button
              type="button"
              onClick={onStop}
              aria-label="Stop generation"
              className="agy-press og-brand-gradient flex h-8 w-8 items-center justify-center rounded-full text-white shadow-sm transition hover:opacity-95"
            >
              <Square className="h-3 w-3 fill-current" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onSend}
              disabled={
                models.length === 0 ||
                (!visibleInput.trim() && attachments.length === 0 && activeSkillBadges.length === 0)
              }
              aria-label="Send message"
              title={models.length === 0 ? 'Hubungkan provider AI terlebih dahulu' : 'Send message'}
              className="agy-press og-brand-gradient flex h-8 w-8 items-center justify-center rounded-full text-white shadow-sm transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-35"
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
  conversationKey = '__new__',
  threadMessages,
  allMessages,
  conversationArtifacts,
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
  researchMode,
  onToggleResearchMode,
  incognito,
  onToggleIncognito,
  skills,
  mcpServers,
  onToggleMcpServer,
  projects,
  activeProject,
  activeTasks,
  isStreaming,
  isCompacting,
  userName,
  voiceMode,
  onToggleVoiceMode,
  voiceLanguage,
  hasWhisperStt,
  onVoiceError,
  externalAttachments,
  onClearExternalAttachments,
  draftAppendText,
  onClearDraftAppendText,
  onSendMessage,
  onEditMessage,
  onRetryMessage,
  onSelectBranchLeaf,
  onFeedback,
  onStopStreaming,
  onCompactChat,
  onRunSlashAction,
  onSelectProjectFromMention,
  onOpenArtifact,
  onSyncArtifacts,
  onToolDecision,
  onOpenMcpModal,
  onOpenProjectsModal,
  onOpenProvidersModal,
}) => {
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [showJumpButton, setShowJumpButton] = useState(false);
  const [expandedUserMsgs, setExpandedUserMsgs] = useState<Record<string, boolean>>({});

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const userScrolledUpRef = useRef(false);
  const programmaticScrollUntilRef = useRef(0);
  const lastScrollTopRef = useRef(0);
  const draftsMapRef = useRef<Map<string, { input: string; attachments: AttachmentItem[] }>>(new Map());
  const prevConvKeyRef = useRef<string>(conversationKey);
  const latestDraftRef = useRef<{ input: string; attachments: AttachmentItem[] }>({
    input: '',
    attachments: [],
  });
  latestDraftRef.current = { input, attachments };

  useEffect(() => {
    const prevKey = prevConvKeyRef.current;
    if (prevKey !== conversationKey) {
      draftsMapRef.current.set(prevKey, latestDraftRef.current);
      const saved = draftsMapRef.current.get(conversationKey);
      setInput(saved?.input || '');
      setAttachments(saved?.attachments || []);
      prevConvKeyRef.current = conversationKey;
    }
  }, [conversationKey]);

  useEffect(() => {
    if (draftAppendText) {
      setInput((prev) => {
        const incParsed = parseMessageSkillBadges(draftAppendText, skills);
        if (incParsed.skills.length > 0) {
          const prevParsed = parseMessageSkillBadges(prev, skills);
          const mergedSkills = Array.from(new Set([...prevParsed.skills, ...incParsed.skills]));
          const mergedText = incParsed.cleanText
            ? prevParsed.cleanText
              ? `${prevParsed.cleanText}\n${incParsed.cleanText}`
              : incParsed.cleanText
            : prevParsed.cleanText;
          return composeInputWithSkillBadges(mergedSkills, mergedText);
        }
        return prev ? `${prev}\n${draftAppendText}` : draftAppendText;
      });
      onClearDraftAppendText?.();
    }
  }, [draftAppendText]);

  useEffect(() => {
    if (externalAttachments && externalAttachments.length > 0) {
      setAttachments((prev) => [...prev, ...externalAttachments]);
      onClearExternalAttachments?.();
    }
  }, [externalAttachments]);

  const estimatedTokens = useMemo(() => {
    let chars = input.length;
    for (const m of threadMessages) {
      chars += (m.content?.length || 0) + (m.thinking?.length || 0);
      for (const a of m.attachments || []) {
        chars += a.textContent?.length || 0;
      }
    }
    for (const a of attachments) {
      chars += a.textContent?.length || 0;
    }
    return Math.ceil(chars / 4);
  }, [threadMessages, input, attachments]);

  const scrollToBottom = (smooth = false) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    programmaticScrollUntilRef.current = Date.now() + (smooth ? 550 : 200);
    userScrolledUpRef.current = false;
    setShowJumpButton(false);
    if (smooth) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    } else {
      el.scrollTop = el.scrollHeight;
    }
  };

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const curTop = el.scrollTop;
    const prevTop = lastScrollTopRef.current;
    lastScrollTopRef.current = curTop;
    const distanceFromBottom = el.scrollHeight - curTop - el.clientHeight;

    if (distanceFromBottom <= 80) {
      userScrolledUpRef.current = false;
      setShowJumpButton(false);
      return;
    }

    if (Date.now() < programmaticScrollUntilRef.current) {
      return;
    }

    if (curTop < prevTop - 4 || (!isStreaming && distanceFromBottom > 220)) {
      userScrolledUpRef.current = true;
      setShowJumpButton(distanceFromBottom > 220);
    }
  };

  useEffect(() => {
    if (!userScrolledUpRef.current) {
      const id = window.requestAnimationFrame(() => scrollToBottom(false));
      return () => window.cancelAnimationFrame(id);
    }
  }, [
    threadMessages.length,
    threadMessages[threadMessages.length - 1]?.content,
    threadMessages[threadMessages.length - 1]?.thinking,
    threadMessages[threadMessages.length - 1]?.toolCalls?.length,
  ]);

  useEffect(() => {
    if (!isStreaming) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onStopStreaming();
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [isStreaming, onStopStreaming]);

  const parsedMessages = useMemo(() => {
    const rawArtifacts: ArtifactItem[] = [];
    const mapped = threadMessages.map((msg) => {
      if (msg.role !== 'assistant') {
        return {
          msg,
          cleanMarkdown: msg.content,
          artifacts: [] as ArtifactItem[],
          questionBlocks: [] as InteractiveQuestionBlock[],
        };
      }
      const parsed = extractArtifactsFromText(msg.content, msg.id, rawArtifacts);
      rawArtifacts.push(...parsed.artifacts);
      const toolArts = extractArtifactsFromToolCalls(msg.toolCalls, msg.id, rawArtifacts);
      rawArtifacts.push(...toolArts);

      let combinedMarkdown = parsed.cleanMarkdown;
      if (toolArts.length > 0) {
        const extraMarkers = toolArts
          .map(
            (art) =>
              `\n\n:::artifact[${art.id}|${art.title}|${art.type}|${
                art.isStreaming ? 'streaming' : 'done'
              }|${art.lineCount || 0}]:::\n\n`
          )
          .join('');
        combinedMarkdown = `${combinedMarkdown}${extraMarkers}`;
      }

      const qParsed = extractQuestionsFromText(combinedMarkdown, msg.id);
      const toolQuestions = extractQuestionsFromToolCalls(msg.toolCalls, msg.id);
      let finalMarkdown = qParsed.cleanMarkdown;
      if (toolQuestions.length > 0) {
        const qMarkers = toolQuestions
          .map((qb) => `\n\n:::questions[${qb.id}|done]:::\n\n`)
          .join('');
        finalMarkdown = `${finalMarkdown}${qMarkers}`;
      }

      const msgArts = applyArtifactOverrides(
        [...parsed.artifacts, ...toolArts],
        conversationArtifacts
      );
      return {
        msg,
        cleanMarkdown: finalMarkdown,
        artifacts: msgArts,
        questionBlocks: [...qParsed.questionBlocks, ...toolQuestions],
      };
    });
    const allArtifacts = applyArtifactOverrides(rawArtifacts, conversationArtifacts);
    return { mapped, allArtifacts };
  }, [threadMessages, conversationArtifacts]);

  const lastArtifactSignature = parsedMessages.allArtifacts
    .map((a) => `${a.id}:v${a.version}:${a.content.length}:${a.isStreaming ? 1 : 0}`)
    .join('|');

  useEffect(() => {
    onSyncArtifacts(parsedMessages.allArtifacts);
  }, [lastArtifactSignature]);

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  }, []);

  const currentModelObj = models.find((m) => m.id === selectedModel) ||
    models[0] || {
      id: '',
      label: 'Connect Provider',
      provider: '',
    };

  const handleSubmit = () => {
    if (models.length === 0) {
      onOpenProvidersModal?.();
      return;
    }
    if ((!input.trim() && attachments.length === 0) || isStreaming) return;
    onSendMessage(input.trim(), attachments);
    setInput('');
    setAttachments([]);
    draftsMapRef.current.delete(conversationKey);
    window.requestAnimationFrame(() => scrollToBottom(false));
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
    citations?: ChatMessage['citations'],
    msgStreaming?: boolean,
    msgQuestionBlocks: InteractiveQuestionBlock[] = [],
    alreadyAnswered = false
  ) => {
    const segments = cleanMd.split(/(:::artifact\[[^\]]+\]:::|:::questions\[[^\]]+\]:::)/g);
    let lastMarkdownIdx = -1;
    segments.forEach((seg, idx) => {
      if (!/^:::(?:artifact|questions)\[/.test(seg) && seg.trim()) lastMarkdownIdx = idx;
    });

    return segments.map((seg, idx) => {
      const qMatch = seg.match(/^:::questions\[([^|\]]+)(?:\|([^\]]+))?\]:::$/);
      if (qMatch) {
        const [, qId] = qMatch;
        const qBlock = msgQuestionBlocks.find((b) => b.id === qId);
        if (!qBlock) return null;
        return (
          <InteractiveQuestionsCard
            key={`${qBlock.id}-${idx}`}
            block={qBlock}
            alreadyAnswered={alreadyAnswered}
            disabled={Boolean(isStreaming || msgStreaming)}
            onSubmitAnswers={(formatted) => {
              if (isStreaming) return;
              onSendMessage(formatted, []);
              window.requestAnimationFrame(() => scrollToBottom(false));
            }}
          />
        );
      }

      const match = seg.match(
        /^:::artifact\[([^|]+)\|([^|]+)\|([^|\]]+)(?:\|([^|]+)\|([^\]]+))?\]:::$/
      );
      if (match) {
        const [, id, title, type, stateTag, linesRaw] = match;
        const art = msgArtifacts.find((a) => a.id === id);
        const isArtStreaming = Boolean(msgStreaming && (stateTag === 'streaming' || art?.isStreaming));
        const lineCount = linesRaw ? Number(linesRaw) : art?.lineCount;
        const tailLines =
          isArtStreaming && art?.content
            ? art.content.split(/\r?\n/).slice(-3).join('\n')
            : '';

        return (
          <button
            key={`${id}-${idx}`}
            type="button"
            onClick={() => onOpenArtifact(id)}
            className={`agy-press my-4 flex w-full max-w-md flex-col gap-2 rounded-2xl border px-4 py-3 text-left transition ${
              isArtStreaming
                ? 'agy-card-sweep border-claude-accent/45 bg-claude-surface'
                : 'border-claude-border bg-claude-surface/55 hover:border-claude-accent/50 hover:bg-claude-surface'
            }`}
          >
            <div className="flex w-full items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-claude-accentSoft text-claude-accent ${
                    isArtStreaming ? 'agy-orbit-ring' : ''
                  }`}
                >
                  <Layers className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div
                    className={`truncate text-sm font-medium ${
                      isArtStreaming ? 'agy-shimmer-text' : 'text-claude-text'
                    }`}
                  >
                    {isArtStreaming ? `Drafting ${title}...` : title}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-claude-textMuted">
                    <span>{isArtStreaming ? 'Streaming' : 'Click to open'}</span>
                    <span>•</span>
                    <span>{type.toUpperCase()}</span>
                    {art && <span>v{art.version}</span>}
                    {lineCount ? (
                      <>
                        <span>•</span>
                        <span className="font-mono tabular-nums">{lineCount} lines</span>
                      </>
                    ) : null}
                  </div>
                </div>
              </div>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-claude-textMuted" />
            </div>

            {isArtStreaming && tailLines && (
              <pre className="w-full overflow-hidden rounded-lg border border-claude-border bg-claude-code/80 px-2.5 py-1.5 font-mono text-[10px] leading-relaxed text-claude-textMuted">
                {tailLines}
              </pre>
            )}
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
      if (msgStreaming && idx === lastMarkdownIdx) {
        const caret = '<span class="agy-streaming-caret" aria-hidden="true"></span>';
        if (/<\/(?:p|li|td|h[1-6]|blockquote)>\s*$/i.test(html)) {
          html = html.replace(/(<\/(?:p|li|td|h[1-6]|blockquote)>\s*)$/i, `${caret}$1`);
        } else {
          html += caret;
        }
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
          <div className="mb-3 flex items-center justify-center">
            <OpenGravityLogo variant="tile" className="h-12 w-12 shadow-lg" />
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

          {models.length === 0 && (
            <div className="mt-5 flex w-full items-center justify-between gap-3 rounded-2xl border border-claude-accent/35 bg-claude-accentSoft/60 px-4 py-3 text-xs">
              <div className="min-w-0">
                <div className="font-semibold text-claude-text">
                  Belum ada AI Provider yang terhubung
                </div>
                <div className="mt-0.5 text-[11px] text-claude-textSecondary">
                  Install &amp; Sign In OpenCode CLI (OAuth) atau hubungkan API Key / Server Lokal untuk mulai chat.
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenProvidersModal?.()}
                className="shrink-0 rounded-xl bg-claude-accent px-3.5 py-2 text-xs font-medium text-white transition hover:bg-claude-accentHover"
              >
                Setup Provider →
              </button>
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
              researchMode={researchMode}
              onToggleResearchMode={onToggleResearchMode}
              incognito={incognito}
              onToggleIncognito={onToggleIncognito}
              skills={skills}
              mcpServers={mcpServers}
              onToggleMcpServer={onToggleMcpServer}
              projects={projects}
              activeProject={activeProject}
              estimatedTokens={estimatedTokens}
              canCompact={false}
              isCompacting={isCompacting}
              onCompactChat={onCompactChat}
              onRunSlashAction={onRunSlashAction}
              onSelectProjectFromMention={onSelectProjectFromMention}
              voiceMode={voiceMode}
              onToggleVoiceMode={onToggleVoiceMode}
              voiceLanguage={voiceLanguage}
              hasWhisperStt={hasWhisperStt}
              onVoiceError={onVoiceError}
              isStreaming={isStreaming}
              onSend={handleSubmit}
              onStop={onStopStreaming}
              onAttachFiles={handleAttachFiles}
              onCaptureScreen={handleCaptureScreen}
              onOpenMcpModal={onOpenMcpModal}
              onOpenProjectsModal={onOpenProjectsModal}
              onOpenProvidersModal={onOpenProvidersModal}
              placeholder={
                models.length === 0
                  ? 'Hubungkan AI Provider terlebih dahulu untuk mulai chat...'
                  : 'How can I help you today?'
              }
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
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs transition ${
                    isSelected
                      ? 'border-claude-accent/50 bg-claude-accentSoft font-medium text-claude-accent'
                      : 'border-claude-border bg-claude-surface/45 text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text'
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

  const lastAssistantEntry = [...parsedMessages.mapped]
    .reverse()
    .find((entry) => entry.msg.role === 'assistant');
  const lastAssistantId = lastAssistantEntry?.msg.id;
  const streamingMsgEntry = parsedMessages.mapped.find((entry) => entry.msg.isStreaming);
  const streamingArtifactTitle =
    streamingMsgEntry?.artifacts.find((a) => a.isStreaming)?.title || null;
  const activeLiveFocus = streamingMsgEntry
    ? deriveLiveFocus(streamingMsgEntry.msg, streamingArtifactTitle)
    : null;
  const lastUserMsg = [...threadMessages].reverse().find((m) => m.role === 'user');

  return (
    <div className="relative flex min-w-0 min-h-0 flex-1 flex-col bg-claude-bg">
      {/* Message Stream + Non-Overlapping Scroll Jump Button */}
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6"
        >
          <div className="mx-auto max-w-[760px] space-y-8 pb-10 pt-2">
            {parsedMessages.mapped.map(({ msg, cleanMarkdown, artifacts, questionBlocks }, msgIdx) => {
              const branchInfo = getSiblingInfo(allMessages, msg.id);
              const isEditing = editingMsgId === msg.id;

              if (msg.role === 'user') {
                return (
                  <div key={msg.id} className="group">
                    <div
                      className={
                        isEditing
                          ? 'w-full rounded-2xl border border-claude-borderStrong bg-claude-surface p-4 text-[15px] text-claude-text'
                          : 'ml-auto w-fit max-w-[82%] rounded-2xl bg-claude-surface px-4 py-2.5 text-[15px] text-claude-text shadow-sm'
                      }
                    >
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
                              <span>{att.name}</span>
                              {att.docMeta && (
                                <span className="rounded bg-claude-bg px-1 py-0.5 text-[9px] text-claude-textMuted">
                                  {att.docMeta.format}
                                  {att.docMeta.pages ? ` ${att.docMeta.pages}p` : ''}
                                  {att.docMeta.sheets ? ` ${att.docMeta.sheets}sh` : ''}
                                </span>
                              )}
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
                    ) : (() => {
                      const { skills: msgSkillBadges, cleanText: rawUser } =
                        parseMessageSkillBadges(msg.content || '', skills);
                      const isLongPrompt =
                        rawUser.length > 650 || rawUser.split(/\r?\n/).length > 12;
                      const isExpanded = Boolean(expandedUserMsgs[msg.id]);
                      return (
                        <div>
                          {msgSkillBadges.length > 0 && (
                            <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                              {msgSkillBadges.map((sk) => (
                                <span
                                  key={sk}
                                  data-message-skill-badge={sk}
                                  className="inline-flex items-center gap-1 rounded-full border border-claude-accent/35 bg-claude-accentSoft px-2.5 py-0.5 font-mono text-[11px] font-medium text-claude-accent"
                                >
                                  <Sparkles className="h-3 w-3 shrink-0" />
                                  <span>{sk}</span>
                                </span>
                              ))}
                            </div>
                          )}
                          {rawUser.trim() && (
                            <div
                              className={`relative whitespace-pre-wrap break-words leading-relaxed ${
                                isLongPrompt && !isExpanded ? 'max-h-[200px] overflow-hidden' : ''
                              }`}
                            >
                              {rawUser}
                              {isLongPrompt && !isExpanded && (
                                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-claude-surface via-claude-surface/80 to-transparent" />
                              )}
                            </div>
                          )}
                          {isLongPrompt && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedUserMsgs((prev) => ({
                                  ...prev,
                                  [msg.id]: !prev[msg.id],
                                }))
                              }
                              className="mt-1.5 text-[11px] font-medium text-claude-accent hover:underline"
                            >
                              {isExpanded ? 'Show less' : 'Show full prompt'}
                            </button>
                          )}
                        </div>
                      );
                    })()}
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

            const isLatestAssistant = msg.id === lastAssistantId;
            const hasLaterMessage = msgIdx < parsedMessages.mapped.length - 1;
            const msgStreamingArtTitle =
              artifacts.find((a) => a.isStreaming)?.title || null;
            const showTasks = isLatestAssistant && activeTasks && activeTasks.length > 0;
            const visibleToolCalls = (msg.toolCalls || []).filter(
              (tc) =>
                !/^<?antartifact\b|^<?antquestions\b|^ask_question$|^question$/i.test(
                  String(tc.name || '').trim()
                )
            );
            const hasTrace = Boolean(
              msg.isStreaming ||
                showTasks ||
                msg.thinking ||
                visibleToolCalls.length > 0
            );

            return (
              <div key={msg.id} className="group min-w-0 space-y-3 overflow-hidden">
                {hasTrace && (
                  <div className="mb-1 space-y-0.5">
                    {msg.isStreaming && (
                      <AgentWorkingHeader
                        message={msg}
                        streamingArtifactTitle={msgStreamingArtTitle}
                      />
                    )}

                    {showTasks && (
                      <InlineStepsCard
                        tasks={activeTasks!}
                        isStreaming={Boolean(msg.isStreaming)}
                      />
                    )}

                    {msg.thinking && (
                      <ThinkingBlock
                        thinking={msg.thinking}
                        isStreaming={Boolean(msg.isStreaming)}
                        hasContentYet={Boolean(msg.content.trim())}
                        durationMs={msg.thinkingDurationMs}
                      />
                    )}

                    {visibleToolCalls.length > 0 && (
                      <AgentActivityGroup
                        toolCalls={visibleToolCalls}
                        isStreaming={Boolean(msg.isStreaming)}
                        onDecision={onToolDecision}
                      />
                    )}
                  </div>
                )}

                <div className="min-w-0">
                  {renderMarkdownWithArtifactCards(
                    cleanMarkdown,
                    artifacts,
                    msg.citations,
                    Boolean(msg.isStreaming),
                    questionBlocks,
                    hasLaterMessage
                  )}
                </div>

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
                    voiceLanguage={voiceLanguage}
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
            onClick={() => scrollToBottom(true)}
            aria-label="Jump to latest message"
            className="absolute bottom-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-claude-borderStrong bg-claude-surface/95 px-3.5 py-1.5 text-xs font-medium text-claude-text shadow-xl backdrop-blur transition hover:bg-claude-surfaceHover"
          >
            <ArrowDown className="h-3.5 w-3.5 text-claude-accent" />
            Jump to latest
          </button>
        )}
      </div>

      {/* Bottom Floating Composer */}
      <div className="shrink-0 px-4 pb-4 pt-1 sm:px-6">
        <div className="mx-auto max-w-[760px]">
          {isStreaming && activeLiveFocus && (
            <div className="agy-step-enter mb-1.5 flex items-center justify-between px-2 text-[11px] text-claude-textMuted">
              <div className="flex min-w-0 items-center gap-2">
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-claude-accent opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-claude-accent" />
                </span>
                <span className="truncate font-medium text-claude-textSecondary">
                  {activeLiveFocus.text}
                </span>
              </div>
              <button
                type="button"
                onClick={onStopStreaming}
                className="agy-press ml-2 shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
              >
                Esc · Stop
              </button>
            </div>
          )}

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
            researchMode={researchMode}
            onToggleResearchMode={onToggleResearchMode}
            incognito={incognito}
            onToggleIncognito={onToggleIncognito}
            skills={skills}
            mcpServers={mcpServers}
            onToggleMcpServer={onToggleMcpServer}
            projects={projects}
            activeProject={activeProject}
            estimatedTokens={estimatedTokens}
            canCompact={threadMessages.length >= 4}
            isCompacting={isCompacting}
            onCompactChat={onCompactChat}
            onRunSlashAction={onRunSlashAction}
            onSelectProjectFromMention={onSelectProjectFromMention}
            voiceMode={voiceMode}
            onToggleVoiceMode={onToggleVoiceMode}
            voiceLanguage={voiceLanguage}
            hasWhisperStt={hasWhisperStt}
            onVoiceError={onVoiceError}
            isStreaming={isStreaming}
            onSend={handleSubmit}
            onStop={onStopStreaming}
            onAttachFiles={handleAttachFiles}
            onCaptureScreen={handleCaptureScreen}
            onOpenMcpModal={onOpenMcpModal}
            onOpenProjectsModal={onOpenProjectsModal}
            onOpenProvidersModal={onOpenProvidersModal}
            onArrowUpEmpty={() => {
              if (lastUserMsg) {
                setEditingMsgId(lastUserMsg.id);
                setEditDraft(lastUserMsg.content);
              }
            }}
            placeholder={
              models.length === 0
                ? 'Hubungkan AI Provider terlebih dahulu...'
                : `Reply to ${currentModelObj.label}...`
            }
          />
        </div>
      </div>
    </div>
  );
};
