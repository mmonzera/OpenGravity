import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  PanelLeftOpen,
  Minus,
  Square,
  X,
  Layers,
  ChevronDown,
  Star,
  Pencil,
  Download,
  Trash2,
  EyeOff,
  FolderKanban,
  Sparkles,
  ListChecks,
  Globe,
  TerminalSquare,
  Columns2,
  Volume2,
  Plus,
  ArrowRightLeft,
} from 'lucide-react';
import {
  AgentMode,
  AppInfo,
  AppSettings,
  ArtifactItem,
  AttachmentItem,
  BrowserAgentCommand,
  ChatMessage,
  Conversation,
  CoworkTaskItem,
  McpServerConfig,
  MemoryItem,
  ModelOption,
  Project,
  ScheduledTaskItem,
  SkillItem,
  StreamEvent,
  StyleItem,
  ThinkingLevel,
  UpdateState,
} from './types';
import { Sidebar } from './components/Sidebar';
import { ChatArea, SlashActionName } from './components/ChatArea';
import { ArtifactPanel } from './components/ArtifactPanel';
import { CoworkPanel } from './components/CoworkPanel';
import { BrowserPane } from './components/BrowserPane';
import { SandboxModal } from './components/SandboxModal';
import { ProjectsView } from './components/ProjectsView';
import { McpManagerModal } from './components/McpManagerModal';
import { SettingsModal, SettingsTab } from './components/SettingsModal';
import { SkillsModal } from './components/SkillsModal';
import { ScheduledTasksModal } from './components/ScheduledTasksModal';
import { SpotlightWindow } from './components/SpotlightWindow';
import { CommandPalette } from './components/CommandPalette';
import { ToastContainer, ToastItem } from './components/Toast';
import {
  exportConversationJson,
  exportConversationMarkdown,
  exportConversationPdfHtml,
  findLatestLeafUnder,
  getActiveThread,
} from './utils/conversationTree';
import { speakText } from './utils/voice';

export const App: React.FC = () => {
  if (window.location.hash === '#spotlight') {
    return <SpotlightWindow />;
  }
  return <MainWorkspace />;
};

const MainWorkspace: React.FC = () => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [mainView, setMainView] = useState<'chat' | 'projects-list' | 'project-detail'>('chat');
  const [viewingProjectId, setViewingProjectId] = useState<string | null>(null);
  const [draftProjectId, setDraftProjectId] = useState<string | null>(null);
  const [createProjectOpen, setCreateProjectOpen] = useState(false);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [models, setModels] = useState<ModelOption[]>([]);
  const [mcpServers, setMcpServers] = useState<McpServerConfig[]>([]);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [styles, setStyles] = useState<StyleItem[]>([]);
  const [scheduledTasks, setScheduledTasks] = useState<ScheduledTaskItem[]>([]);
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [updateState, setUpdateState] = useState<UpdateState | null>(null);
  const [opencodeHealth, setOpencodeHealth] = useState({
    available: false,
    version: 'checking...',
    binaryPath: '',
  });

  const [selectedModel, setSelectedModel] = useState('');
  const [agentMode, setAgentMode] = useState<AgentMode>('harness-ask');
  const [draftStyleId, setDraftStyleId] = useState('normal');
  const [draftThinking, setDraftThinking] = useState<ThinkingLevel>('med');
  const [draftWebEnabled, setDraftWebEnabled] = useState(false);
  const [draftResearchMode, setDraftResearchMode] = useState(false);
  const [draftIncognito, setDraftIncognito] = useState(false);

  // Split Artifacts & Cowork Task Panel State
  const [artifacts, setArtifacts] = useState<ArtifactItem[]>([]);
  const [activeArtifactId, setActiveArtifactId] = useState<string | null>(null);
  const [showArtifactPanel, setShowArtifactPanel] = useState(false);
  const [showCoworkPanel, setShowCoworkPanel] = useState(false);
  const [showBrowserPane, setShowBrowserPane] = useState(false);
  const [pendingBrowserCmd, setPendingBrowserCmd] = useState<BrowserAgentCommand | null>(null);
  const [showSandboxModal, setShowSandboxModal] = useState(false);
  const [sandboxInitial, setSandboxInitial] = useState<{ language: 'javascript' | 'python'; code?: string }>({
    language: 'javascript',
  });
  const [splitSessionOpen, setSplitSessionOpen] = useState(false);
  const [secondaryConvId, setSecondaryConvId] = useState<string | null>(null);
  const [secondaryModel, setSecondaryModel] = useState('opencode-go/claude-haiku-5-5');
  const [voiceMode, setVoiceMode] = useState(false);
  const [externalAttachments, setExternalAttachments] = useState<AttachmentItem[]>([]);
  const [isCompacting, setIsCompacting] = useState(false);
  const [draftAppendText, setDraftAppendText] = useState('');

  // Modals & Overlays
  const [showSkillsModal, setShowSkillsModal] = useState(false);
  const [showScheduledModal, setShowScheduledModal] = useState(false);
  const [showMcpModal, setShowMcpModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('general');
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [showHeaderMenu, setShowHeaderMenu] = useState(false);
  const [renamingHeader, setRenamingHeader] = useState(false);
  const [headerRenameVal, setHeaderRenameVal] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const idleMemoryTimerRef = useRef<number | null>(null);
  const extractedConvSignaturesRef = useRef<Map<string, number>>(new Map());
  const thinkingStartTimesRef = useRef<Map<string, number>>(new Map());
  const latestStreamHandlersRef = useRef<{
    voiceMode: boolean;
    settings: AppSettings | null;
    maybeAutoTitle: (conv: Conversation) => void;
    scheduleMemoryExtraction: (conv: Conversation) => void;
    handleSendMessage: (text: string, attachments: AttachmentItem[]) => void;
  }>({
    voiceMode: false,
    settings: null,
    maybeAutoTitle: () => {},
    scheduleMemoryExtraction: () => {},
    handleSendMessage: () => {},
  });

  const pushToast = (toast: Omit<ToastItem, 'id'>, autoDismissMs = 4500) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    if (autoDismissMs > 0) {
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, autoDismissMs);
    }
  };

  const refreshMemories = async () => {
    const list = await window.openGravity.memoryList();
    setMemories(list || []);
  };
  const refreshSkills = async () => {
    const list = await window.openGravity.skillsList();
    setSkills(list || []);
  };
  const refreshStyles = async () => {
    const list = await window.openGravity.stylesList();
    setStyles(list || []);
  };
  const refreshScheduledTasks = async () => {
    const list = await window.openGravity.schedulerList();
    setScheduledTasks(list || []);
  };

  // Boot initial state
  useEffect(() => {
    const boot = async () => {
      const state = await window.openGravity.getInitialState();
      setConversations(state.conversations || []);
      setProjects(state.projects || []);
      setSettings(state.settings);
      if (state.settings?.defaultModel) setSelectedModel(state.settings.defaultModel);
      if (state.settings?.defaultAgentMode) setAgentMode(state.settings.defaultAgentMode);
      if (state.settings?.defaultStyleId) setDraftStyleId(state.settings.defaultStyleId);
      if (state.settings?.defaultThinking) setDraftThinking(state.settings.defaultThinking);
      if (state.settings?.voiceAutoSpeak) setVoiceMode(true);
      if (state.conversations?.length) {
        const latestStandalone = state.conversations.find((c: Conversation) => !c.projectId);
        if (latestStandalone) {
          setActiveConversationId(latestStandalone.id);
        }
        if (state.conversations.length > 1) {
          setSecondaryConvId(state.conversations[1].id);
        }
      }

      const [health, modelList, mcpList, memList, skillList, styleList, schedList, info, upd] = await Promise.all([
        window.openGravity.checkOpencodeHealth(),
        window.openGravity.listModels(),
        window.openGravity.mcpListServers(),
        window.openGravity.memoryList(),
        window.openGravity.skillsList(),
        window.openGravity.stylesList(),
        window.openGravity.schedulerList(),
        window.openGravity.getAppInfo(),
        window.openGravity.updaterGetStatus(),
      ]);
      setOpencodeHealth(health);
      setModels(modelList);
      const validDefault =
        state.settings?.defaultModel && modelList.some((m: any) => m.id === state.settings.defaultModel)
          ? state.settings.defaultModel
          : modelList[0]?.id || '';
      setSelectedModel(validDefault);
      setMcpServers(mcpList);
      setMemories(memList || []);
      setSkills(skillList || []);
      setStyles(styleList || []);
      setScheduledTasks(schedList || []);
      setAppInfo(info);
      setUpdateState(upd);
    };
    boot();
    const unsubUpdater = window.openGravity.onUpdaterStatus((st: UpdateState) => {
      setUpdateState(st);
    });
    const unsubScheduler = window.openGravity.onSchedulerEvent((ev: any) => {
      if (ev?.tasks) setScheduledTasks(ev.tasks);
      if (ev?.conversation) {
        setConversations((prev) => {
          const exists = prev.some((c) => c.id === ev.conversation.id);
          return exists
            ? prev.map((c) => (c.id === ev.conversation.id ? ev.conversation : c))
            : [ev.conversation, ...prev];
        });
      }
      if (ev?.type === 'completed' && ev?.task) {
        pushToast({
          kind: 'success',
          title: `Scheduled: ${ev.task.name}`,
          description: ev.preview || 'Task completed in background',
        });
      } else if (ev?.type === 'error' && ev?.task) {
        pushToast({
          kind: 'error',
          title: `Scheduled failed: ${ev.task.name}`,
          description: ev.error,
        });
      }
    });
    const unsubBrowserCmd = window.openGravity.onBrowserAgentCommand((cmd: BrowserAgentCommand) => {
      setShowBrowserPane(true);
      setPendingBrowserCmd(cmd);
    });
    const unsubTray = window.openGravity.onTrayAction((action: string) => {
      if (action === 'new-chat') {
        handleNewChat();
      }
    });
    return () => {
      unsubUpdater();
      unsubScheduler();
      unsubBrowserCmd();
      unsubTray();
      if (idleMemoryTimerRef.current) {
        window.clearTimeout(idleMemoryTimerRef.current);
        idleMemoryTimerRef.current = null;
      }
    };
  }, []);

  // Apply theme
  useEffect(() => {
    const theme = settings?.theme || 'dark';
    const root = document.documentElement;
    root.classList.remove('dark', 'light');
    root.classList.add(theme);
  }, [settings?.theme]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        handleNewChat();
      } else if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCommandPalette((v) => !v);
      } else if (mod && e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        setSidebarCollapsed((v) => !v);
      } else if (mod && e.key === ',') {
        e.preventDefault();
        setSettingsTab('general');
        setShowSettingsModal(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Stream events listener
  useEffect(() => {
    const unsubStream = window.openGravity.onStreamEvent((ev: StreamEvent) => {
      setConversations((prev) => {
        let finishedConv: Conversation | null = null;
        const updated = prev.map((conv) => {
          if (conv.id !== ev.conversationId) return conv;
          let nextSessionId = conv.opencodeSessionId;
          if (ev.type === 'opencode-session' && ev.sessionId) {
            nextSessionId = ev.sessionId;
          }

          const nextMsgs = conv.messages.map((msg) => {
            if (msg.id !== ev.messageId) return msg;
            if (ev.type === 'text-delta' && ev.delta) {
              return { ...msg, content: msg.content + ev.delta };
            }
            if (ev.type === 'thinking-delta' && ev.delta) {
              if (!thinkingStartTimesRef.current.has(msg.id)) {
                thinkingStartTimesRef.current.set(msg.id, Date.now());
              }
              return { ...msg, thinking: (msg.thinking || '') + ev.delta };
            }
            if (ev.type === 'citations' && ev.citations) {
              return { ...msg, citations: ev.citations };
            }
            if (
              (ev.type === 'tool-call-start' ||
                ev.type === 'tool-call-update' ||
                ev.type === 'permission-request') &&
              ev.toolCall
            ) {
              const list = msg.toolCalls || [];
              const exists = list.some((t) => t.id === ev.toolCall!.id);
              const nextTools = exists
                ? list.map((t) => (t.id === ev.toolCall!.id ? ev.toolCall! : t))
                : [...list, ev.toolCall!];
              return { ...msg, toolCalls: nextTools };
            }
            if (ev.type === 'done') {
              const startT = thinkingStartTimesRef.current.get(msg.id);
              thinkingStartTimesRef.current.delete(msg.id);
              return {
                ...msg,
                isStreaming: false,
                thinkingDurationMs: startT ? Date.now() - startT : msg.thinkingDurationMs,
              };
            }
            if (ev.type === 'error') {
              thinkingStartTimesRef.current.delete(msg.id);
              return { ...msg, isStreaming: false, error: ev.error };
            }
            return msg;
          });

          const nextConv = {
            ...conv,
            opencodeSessionId: nextSessionId,
            tasks: ev.type === 'tasks-update' && ev.tasks ? ev.tasks : conv.tasks,
            subagents:
              ev.type === 'subagent-update' && ev.subagent
                ? (() => {
                    const list = conv.subagents || [];
                    const has = list.some((s) => s.id === ev.subagent!.id);
                    return has
                      ? list.map((s) => (s.id === ev.subagent!.id ? ev.subagent! : s))
                      : [...list, ev.subagent!];
                  })()
                : conv.subagents,
            messages: nextMsgs,
            updatedAt: Date.now(),
          };
          if (ev.type === 'done') finishedConv = nextConv;
          return nextConv;
        });

        if (ev.type === 'tasks-update' || ev.type === 'subagent-update') {
          setShowCoworkPanel(true);
        }

        if (ev.type === 'done' || ev.type === 'error') {
          window.openGravity.saveConversations(updated);
          window.openGravity
            .skillsList()
            .then((list) => {
              if (Array.isArray(list)) setSkills(list);
            })
            .catch(() => {});
        }
        if (ev.type === 'done' && finishedConv) {
          const handlers = latestStreamHandlersRef.current;
          handlers.maybeAutoTitle(finishedConv);
          handlers.scheduleMemoryExtraction(finishedConv);
          const finishedMsg = (finishedConv as Conversation).messages.find((m) => m.id === ev.messageId);
          if (finishedMsg?.content) {
            if (handlers.voiceMode) {
              speakText(finishedMsg.content, handlers.settings?.voiceLanguage || 'id-ID');
            }
            if (!document.hasFocus() && handlers.settings?.desktopNotifications !== false) {
              window.openGravity.notifyDesktop({
                title: (finishedConv as Conversation).title || 'OpenGravity Reply Ready',
                body: finishedMsg.content.slice(0, 140),
              });
            }
          }
        }
        return updated;
      });
    });

    const unsubSpotlight = window.openGravity.onSpotlightTransfer((data) => {
      if (data?.prompt) {
        const atts: AttachmentItem[] = data.attachmentDataUrl
          ? [
              {
                id: `spot-att-${Date.now()}`,
                name: 'spotlight-capture.png',
                mimeType: 'image/png',
                size: data.attachmentDataUrl.length,
                dataUrl: data.attachmentDataUrl,
              },
            ]
          : [];
        latestStreamHandlersRef.current.handleSendMessage(data.prompt, atts);
      }
    });

    return () => {
      unsubStream();
      unsubSpotlight();
    };
  }, []);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) || null,
    [conversations, activeConversationId]
  );

  const activeThread = useMemo(
    () => getActiveThread(activeConversation),
    [activeConversation]
  );

  const activeProject = useMemo(() => {
    const pid = activeConversation ? activeConversation.projectId : draftProjectId;
    return pid ? projects.find((p) => p.id === pid) : undefined;
  }, [projects, activeConversation, draftProjectId]);

  const viewingProject = useMemo(
    () => (viewingProjectId ? projects.find((p) => p.id === viewingProjectId) : undefined),
    [projects, viewingProjectId]
  );

  const secondaryConversation = useMemo(
    () => conversations.find((c) => c.id === secondaryConvId) || null,
    [conversations, secondaryConvId]
  );
  const secondaryThread = useMemo(
    () => getActiveThread(secondaryConversation),
    [secondaryConversation]
  );
  const isSecondaryStreaming = Boolean(secondaryThread.some((m) => m.isStreaming));

  const isStreaming = Boolean(activeThread.some((m) => m.isStreaming));

  const maybeAutoTitle = async (conv: Conversation) => {
    if (conv.autoTitled) return;
    const thread = getActiveThread(conv);
    const firstU = thread.find((m) => m.role === 'user');
    const firstA = thread.find((m) => m.role === 'assistant');
    if (!firstU || !firstA || !firstA.content.trim()) return;

    try {
      const title = await window.openGravity.chatGenerateTitle({
        firstUserMsg: firstU.content,
        firstAssistantMsg: firstA.content,
        model: conv.model,
      });
      if (!title) return;
      setConversations((prev) => {
        const next = prev.map((c) =>
          c.id === conv.id ? { ...c, title, autoTitled: true } : c
        );
        window.openGravity.saveConversations(next);
        return next;
      });
    } catch {}
  };

  const scheduleMemoryExtraction = (conv: Conversation) => {
    if (conv.incognito || settings?.memoryEnabled === false) return;
    if (idleMemoryTimerRef.current) {
      window.clearTimeout(idleMemoryTimerRef.current);
    }
    idleMemoryTimerRef.current = window.setTimeout(async () => {
      const thread = getActiveThread(conv);
      if (thread.length < 2) return;
      const prevCount = extractedConvSignaturesRef.current.get(conv.id) || 0;
      if (thread.length <= prevCount) return;
      extractedConvSignaturesRef.current.set(conv.id, thread.length);

      const transcript = thread
        .slice(-10)
        .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
        .join('\n\n');

      try {
        const res = await window.openGravity.memoryExtract({
          transcript,
          projectId: conv.projectId,
          convId: conv.id,
          model: conv.model,
        });
        for (const item of res?.add || []) {
          if (!item?.text) continue;
          pushToast(
            {
              kind: 'memory',
              title: 'Remember this?',
              description: item.text,
              memoryCandidate: {
                text: item.text,
                scope: item.scope === 'project' && conv.projectId ? 'project' : 'global',
                projectId: conv.projectId,
                convId: conv.id,
              },
            },
            0
          );
        }
      } catch {}
    }, 120000); // 2-minute idle trigger per PRD F2
  };

  const handleNewChat = () => {
    setMainView('chat');
    setDraftProjectId(null);
    setActiveConversationId(null);
    setArtifacts([]);
    setShowArtifactPanel(false);
    setShowCoworkPanel(false);
    setDraftIncognito(false);
    setDraftResearchMode(false);
  };

  const dispatchGeneration = (
    conv: Conversation,
    historyUpToUser: ChatMessage[],
    assistantMsg: ChatMessage,
    resetOpencodeSession = false
  ) => {
    const proj = conv.projectId ? projects.find((p) => p.id === conv.projectId) : undefined;
    window.openGravity.sendMessage({
      conversationId: conv.id,
      messageId: assistantMsg.id,
      model: conv.model,
      agentMode: conv.agentMode,
      thinking: conv.thinking ?? draftThinking,
      styleId: conv.styleId ?? draftStyleId,
      incognito: Boolean(conv.incognito),
      webEnabled: Boolean(conv.webEnabled || conv.researchMode),
      researchMode: Boolean(conv.researchMode),
      activeTasks: (conv.tasks || []).map((t) => ({ title: t.title, status: t.status })),
      projectId: proj?.id,
      workspacePath: proj?.workspacePath || undefined,
      opencodeSessionId: resetOpencodeSession ? undefined : conv.opencodeSessionId,
      messages: historyUpToUser.map((m) => ({
        role: m.role,
        content: m.content,
        attachments: m.attachments,
      })),
    });
  };

  const handleCompactChat = async (targetConv?: Conversation): Promise<ChatMessage[] | null> => {
    const conv = targetConv || activeConversation;
    if (!conv || isCompacting) return null;
    const thread = getActiveThread(conv);
    if (thread.length < 4) {
      pushToast({ kind: 'info', title: 'Nothing to compact yet', description: 'Need at least 4 messages.' });
      return null;
    }

    setIsCompacting(true);
    pushToast({ kind: 'info', title: 'Compacting conversation context...' });
    try {
      const keepTailCount = 2;
      const older = thread.slice(0, -keepTailCount);
      const tail = thread.slice(-keepTailCount);
      const transcript = older
        .map((m) => `${m.role.toUpperCase()}: ${m.content.slice(0, 3500)}`)
        .join('\n\n');
      const summary = await window.openGravity.chatCompact({
        transcript,
        model: conv.model,
      });

      const now = Date.now();
      const summaryMsg: ChatMessage = {
        id: `msg-compact-${now}`,
        parentId: null,
        role: 'assistant',
        content: `### Compacted Context Summary (${older.length} earlier messages)\n\n${summary}`,
        model: conv.model,
        createdAt: now,
        isStreaming: false,
      };

      const clonedTail: ChatMessage[] = [];
      let prevId = summaryMsg.id;
      tail.forEach((m, idx) => {
        const nextId = `msg-ctail-${now}-${idx}`;
        clonedTail.push({
          ...m,
          id: nextId,
          parentId: prevId,
          isStreaming: false,
        });
        prevId = nextId;
      });

      const updatedConv: Conversation = {
        ...conv,
        compactedFromCount: (conv.compactedFromCount || 0) + older.length,
        opencodeSessionId: undefined,
        activeLeafId: prevId,
        messages: [...conv.messages, summaryMsg, ...clonedTail],
        updatedAt: now,
      };
      const next = conversations.map((c) => (c.id === conv.id ? updatedConv : c));
      setConversations(next);
      window.openGravity.saveConversations(next);
      pushToast({
        kind: 'success',
        title: `Compacted ${older.length} messages`,
        description: 'Previous branch preserved in branch switcher.',
      });
      return [summaryMsg, ...clonedTail];
    } catch (e: any) {
      pushToast({ kind: 'error', title: 'Compaction failed', description: e?.message });
      return null;
    } finally {
      setIsCompacting(false);
    }
  };

  const handleSendMessage = async (
    text: string,
    attachments: AttachmentItem[],
    overrideProjectId?: string
  ) => {
    let workingConv = overrideProjectId ? null : activeConversation;
    let workingThread = overrideProjectId ? [] : activeThread;
    const modelForTurn = workingConv?.model || selectedModel;
    const modeForTurn = workingConv?.agentMode || agentMode;

    // Auto-compact if enabled and active conversation exceeds 85% of model context window
    if (workingConv && settings?.autoCompactContext !== false && workingThread.length >= 6) {
      const modelMeta = models.find((m) => m.id === modelForTurn);
      const limitTokens = modelMeta?.contextWindow || 128000;
      const approxTokens = Math.ceil(
        workingThread.reduce((sum, m) => sum + (m.content?.length || 0), 0) / 4
      );
      if (approxTokens > limitTokens * 0.85) {
        const compactedThread = await handleCompactChat(workingConv);
        if (compactedThread) {
          workingThread = compactedThread;
          workingConv = {
            ...workingConv,
            opencodeSessionId: undefined,
            activeLeafId: compactedThread[compactedThread.length - 1].id,
            messages: [...workingConv.messages, ...compactedThread],
          };
        }
      }
    }

    const now = Date.now();
    const userMsg: ChatMessage = {
      id: `msg-u-${now}`,
      parentId: workingThread.length ? workingThread[workingThread.length - 1].id : null,
      role: 'user',
      content: text,
      attachments,
      createdAt: now,
    };
    const assistantMsg: ChatMessage = {
      id: `msg-a-${now + 1}`,
      parentId: userMsg.id,
      role: 'assistant',
      content: '',
      thinking: '',
      toolCalls: [],
      model: modelForTurn,
      createdAt: now + 1,
      isStreaming: true,
    };

    const prevAssist = [...workingThread].reverse().find((m) => m.role === 'assistant');
    const modelChanged = Boolean(prevAssist?.model && prevAssist.model !== modelForTurn);

    let targetConv: Conversation;
    let nextConversations: Conversation[];
    let historyForBridge: ChatMessage[] = [];

    if (!workingConv) {
      const targetConvId = `conv-${now}`;
      const resolvedProjId = overrideProjectId ?? (draftProjectId || undefined);
      targetConv = {
        id: targetConvId,
        title: text.slice(0, 46) || 'New Chat',
        projectId: resolvedProjId,
        model: modelForTurn,
        agentMode: modeForTurn,
        styleId: draftStyleId,
        thinking: draftThinking,
        webEnabled: draftWebEnabled || draftResearchMode,
        researchMode: draftResearchMode,
        incognito: draftIncognito,
        activeLeafId: assistantMsg.id,
        messages: [userMsg, assistantMsg],
        artifacts: [],
        tasks: [],
        subagents: [],
        createdAt: now,
        updatedAt: now,
      };
      nextConversations = [targetConv, ...conversations];
      historyForBridge = [userMsg];
    } else {
      targetConv = {
        ...workingConv,
        model: modelForTurn,
        agentMode: modeForTurn,
        opencodeSessionId: modelChanged ? undefined : workingConv.opencodeSessionId,
        activeLeafId: assistantMsg.id,
        messages: [...workingConv.messages, userMsg, assistantMsg],
        updatedAt: now,
      };
      nextConversations = conversations.map((c) => (c.id === workingConv!.id ? targetConv : c));
      historyForBridge = [...workingThread, userMsg];
    }

    setConversations(nextConversations);
    setMainView('chat');
    setDraftProjectId(null);
    if (overrideProjectId) {
      setArtifacts([]);
      setShowArtifactPanel(false);
    }
    setActiveConversationId(targetConv.id);
    window.openGravity.saveConversations(nextConversations);
    dispatchGeneration(targetConv, historyForBridge, assistantMsg, modelChanged);
  };

  const handleEditMessage = (messageId: string, newText: string) => {
    if (!activeConversation) return;
    if (isStreaming) window.openGravity.cancelChat(activeConversation.id);
    const modelForTurn = activeConversation.model || selectedModel;
    const modeForTurn = activeConversation.agentMode || agentMode;

    const oldIdx = activeThread.findIndex((m) => m.id === messageId);
    if (oldIdx === -1) return;
    const oldMsg = activeThread[oldIdx];
    const now = Date.now();

    const branchedUser: ChatMessage = {
      id: `msg-u-${now}`,
      parentId: oldMsg.parentId ?? null,
      role: 'user',
      content: newText,
      attachments: oldMsg.attachments,
      createdAt: now,
    };
    const branchedAssistant: ChatMessage = {
      id: `msg-a-${now + 1}`,
      parentId: branchedUser.id,
      role: 'assistant',
      content: '',
      thinking: '',
      toolCalls: [],
      model: modelForTurn,
      createdAt: now + 1,
      isStreaming: true,
    };

    const cleanedExisting = activeConversation.messages.map((m) =>
      m.isStreaming ? { ...m, isStreaming: false } : m
    );
    const updatedConv: Conversation = {
      ...activeConversation,
      model: modelForTurn,
      agentMode: modeForTurn,
      opencodeSessionId: undefined, // fresh session from branched point
      activeLeafId: branchedAssistant.id,
      messages: [...cleanedExisting, branchedUser, branchedAssistant],
      updatedAt: now,
    };
    const next = conversations.map((c) => (c.id === updatedConv.id ? updatedConv : c));
    setConversations(next);
    window.openGravity.saveConversations(next);

    const historyUpToEdit = [...activeThread.slice(0, oldIdx), branchedUser];
    dispatchGeneration(updatedConv, historyUpToEdit, branchedAssistant, true);
  };

  const handleRetryMessage = (assistantMessageId: string) => {
    if (!activeConversation) return;
    if (isStreaming) window.openGravity.cancelChat(activeConversation.id);
    const modelForTurn = activeConversation.model || selectedModel;
    const modeForTurn = activeConversation.agentMode || agentMode;

    const idx = activeThread.findIndex((m) => m.id === assistantMessageId);
    if (idx === -1) return;
    const oldAssist = activeThread[idx];
    const now = Date.now();

    const newAssist: ChatMessage = {
      id: `msg-a-${now}`,
      parentId: oldAssist.parentId ?? (idx > 0 ? activeThread[idx - 1].id : null),
      role: 'assistant',
      content: '',
      thinking: '',
      toolCalls: [],
      model: modelForTurn,
      createdAt: now,
      isStreaming: true,
    };

    const cleanedExisting = activeConversation.messages.map((m) =>
      m.isStreaming ? { ...m, isStreaming: false } : m
    );
    const updatedConv: Conversation = {
      ...activeConversation,
      model: modelForTurn,
      agentMode: modeForTurn,
      opencodeSessionId: undefined,
      activeLeafId: newAssist.id,
      messages: [...cleanedExisting, newAssist],
      updatedAt: now,
    };
    const next = conversations.map((c) => (c.id === updatedConv.id ? updatedConv : c));
    setConversations(next);
    window.openGravity.saveConversations(next);

    const historyUpToPrompt = activeThread.slice(0, idx);
    dispatchGeneration(updatedConv, historyUpToPrompt, newAssist, true);
  };

  const handleSelectBranchLeaf = (leafId: string) => {
    if (!activeConversation) return;
    const resolvedLeaf = findLatestLeafUnder(activeConversation.messages, leafId);
    const next = conversations.map((c) =>
      c.id === activeConversation.id ? { ...c, activeLeafId: resolvedLeaf } : c
    );
    setConversations(next);
    window.openGravity.saveConversations(next);
  };

  const handleFeedback = (messageId: string, feedback: 'up' | 'down' | null) => {
    if (!activeConversation) return;
    const next = conversations.map((c) =>
      c.id === activeConversation.id
        ? {
            ...c,
            messages: c.messages.map((m) => (m.id === messageId ? { ...m, feedback } : m)),
          }
        : c
    );
    setConversations(next);
    window.openGravity.saveConversations(next);
  };

  const handleStopStreaming = () => {
    if (!activeConversationId) return;
    window.openGravity.cancelChat(activeConversationId);
    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConversationId
          ? {
              ...c,
              messages: c.messages.map((m) => (m.isStreaming ? { ...m, isStreaming: false } : m)),
            }
          : c
      )
    );
  };

  const updateActiveConvMeta = (patch: Partial<Conversation>) => {
    if (!activeConversation) return;
    const next = conversations.map((c) =>
      c.id === activeConversation.id ? { ...c, ...patch, updatedAt: Date.now() } : c
    );
    setConversations(next);
    window.openGravity.saveConversations(next);
  };

  const handleRenameConversation = (id: string, title: string) => {
    const next = conversations.map((c) =>
      c.id === id ? { ...c, title, autoTitled: true, updatedAt: Date.now() } : c
    );
    setConversations(next);
    window.openGravity.saveConversations(next);
  };

  const handleDeleteConversation = (id: string) => {
    const next = conversations.filter((c) => c.id !== id);
    setConversations(next);
    window.openGravity.saveConversations(next);
    if (activeConversationId === id) {
      setActiveConversationId(next[0]?.id || null);
    }
    setConfirmDeleteId(null);
  };

  const handleToggleStar = (id: string) => {
    const next = conversations.map((c) => (c.id === id ? { ...c, starred: !c.starred } : c));
    setConversations(next);
    window.openGravity.saveConversations(next);
  };

  const handleMoveConversationToProject = (convId: string, projectId: string | undefined) => {
    const next = conversations.map((c) =>
      c.id === convId
        ? { ...c, projectId, opencodeSessionId: undefined, updatedAt: Date.now() }
        : c
    );
    setConversations(next);
    window.openGravity.saveConversations(next);
    if (projectId) {
      const targetProj = projects.find((p) => p.id === projectId);
      pushToast({
        kind: 'success',
        title: 'Moved to project',
        description: targetProj ? `Chat moved to "${targetProj.name}".` : undefined,
      });
    } else {
      pushToast({
        kind: 'success',
        title: 'Moved to Regular Chats',
      });
    }
  };

  const handleDeleteProject = (projectId: string) => {
    const nextProjects = projects.filter((p) => p.id !== projectId);
    const nextConvs = conversations.map((c) =>
      c.projectId === projectId ? { ...c, projectId: undefined, opencodeSessionId: undefined } : c
    );
    setProjects(nextProjects);
    setConversations(nextConvs);
    window.openGravity.saveProjects(nextProjects);
    window.openGravity.saveConversations(nextConvs);
    if (viewingProjectId === projectId) {
      setViewingProjectId(null);
      setMainView('projects-list');
    }
    if (draftProjectId === projectId) {
      setDraftProjectId(null);
    }
    pushToast({ kind: 'info', title: 'Project deleted' });
  };

  const handleExport = async (format: 'md' | 'json' | 'pdf') => {
    if (!activeConversation) return;
    const slug = (activeConversation.title || 'chat')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 40);
    if (format === 'pdf') {
      const htmlBody = exportConversationPdfHtml(activeConversation, activeThread);
      const savedPath = await window.openGravity.chatExportPdf({
        title: activeConversation.title || 'OpenGravity Conversation',
        htmlBody,
        defaultName: `${slug}.pdf`,
      });
      if (savedPath) {
        pushToast({ kind: 'success', title: 'Exported PDF', description: savedPath });
      }
      return;
    }
    const content =
      format === 'md'
        ? exportConversationMarkdown(activeConversation, activeThread)
        : exportConversationJson(activeConversation, activeThread);
    const savedPath = await window.openGravity.saveArtifactToFile(`${slug}.${format}`, content);
    if (savedPath) {
      pushToast({ kind: 'success', title: 'Exported chat', description: savedPath });
    }
  };

  const handleUpdateArtifact = (artifactId: string, newContent: string) => {
    const existingArt = artifacts.find((a) => a.id === artifactId);
    const updatedArt: ArtifactItem | null = existingArt
      ? { ...existingArt, content: newContent, version: existingArt.version + 1 }
      : null;

    setArtifacts((prev) =>
      prev.map((a) =>
        a.id === artifactId ? { ...a, content: newContent, version: a.version + 1 } : a
      )
    );
    if (activeConversation && updatedArt) {
      const next = conversations.map((c) => {
        if (c.id !== activeConversation.id) return c;
        const currentOverrides = c.artifacts || [];
        const hasOverride = currentOverrides.some((a) => a.id === artifactId);
        const nextOverrides = hasOverride
          ? currentOverrides.map((a) => (a.id === artifactId ? updatedArt : a))
          : [...currentOverrides, updatedArt];
        return {
          ...c,
          artifacts: nextOverrides,
          updatedAt: Date.now(),
        };
      });
      setConversations(next);
      window.openGravity.saveConversations(next);
    }
    pushToast({ kind: 'success', title: 'Artifact updated' });
  };

  const handleUpdateCoworkTasks = (tasks: CoworkTaskItem[]) => {
    if (activeConversation) {
      updateActiveConvMeta({ tasks });
    }
  };

  const handleRunManualSubagent = async (role: string, task: string) => {
    const startedAt = Date.now();
    const id = `sub-${startedAt}-${Math.random().toString(36).slice(2, 6)}`;
    const runningItem = { id, role, task, status: 'running' as const, startedAt };

    const conv = activeConversation;
    if (conv) {
      updateActiveConvMeta({ subagents: [...(conv.subagents || []), runningItem] });
    }

    try {
      const output = await window.openGravity.runSubagent({
        role,
        task,
        workspacePath: activeProject?.workspacePath,
        model: conv?.model || selectedModel,
      });
      const finishedItem = {
        ...runningItem,
        status: 'completed' as const,
        output,
        finishedAt: Date.now(),
      };
      if (conv) {
        setConversations((prev) => {
          const next = prev.map((c) =>
            c.id === conv.id
              ? {
                  ...c,
                  subagents: (c.subagents || []).map((s) => (s.id === id ? finishedItem : s)),
                }
              : c
          );
          window.openGravity.saveConversations(next);
          return next;
        });
      }
      pushToast({ kind: 'success', title: `Subagent "${role}" finished` });
    } catch (e: any) {
      const errItem = {
        ...runningItem,
        status: 'error' as const,
        output: e?.message || String(e),
        finishedAt: Date.now(),
      };
      if (conv) {
        setConversations((prev) =>
          prev.map((c) =>
            c.id === conv.id
              ? { ...c, subagents: (c.subagents || []).map((s) => (s.id === id ? errItem : s)) }
              : c
          )
        );
      }
    }
  };

  const handleRunSlashAction = (action: SlashActionName) => {
    switch (action) {
      case 'research': {
        const nextVal = !(activeConversation ? Boolean(activeConversation.researchMode) : draftResearchMode);
        setDraftResearchMode(nextVal);
        if (activeConversation) updateActiveConvMeta({ researchMode: nextVal, webEnabled: nextVal || activeConversation.webEnabled });
        pushToast({ kind: 'info', title: nextVal ? 'Deep Research Mode enabled' : 'Deep Research Mode off' });
        break;
      }
      case 'compact':
        handleCompactChat();
        break;
      case 'tasks':
        setShowCoworkPanel((v) => !v);
        break;
      case 'schedule':
        setShowScheduledModal(true);
        break;
      case 'skills':
        setShowSkillsModal(true);
        break;
      case 'mcp':
        setShowMcpModal(true);
        break;
      case 'export-md':
        handleExport('md');
        break;
      case 'export-pdf':
        handleExport('pdf');
        break;
      case 'incognito': {
        const nextVal = !(activeConversation ? Boolean(activeConversation.incognito) : draftIncognito);
        setDraftIncognito(nextVal);
        if (activeConversation) updateActiveConvMeta({ incognito: nextVal });
        break;
      }
      case 'clear':
        handleNewChat();
        break;
      case 'browser':
        setShowBrowserPane((v) => !v);
        break;
      case 'sandbox':
        setSandboxInitial({ language: 'javascript' });
        setShowSandboxModal(true);
        break;
      case 'split':
        setSplitSessionOpen((v) => !v);
        break;
      case 'voice':
        setVoiceMode((v) => {
          const next = !v;
          pushToast({ kind: 'info', title: next ? 'Voice Mode enabled (auto-read replies)' : 'Voice Mode off' });
          return next;
        });
        break;
      case 'canvas':
        setShowArtifactPanel((v) => !v);
        break;
    }
  };

  const handleSecondarySendMessage = (text: string, atts: AttachmentItem[]) => {
    const now = Date.now();
    const userMsg: ChatMessage = {
      id: `msg-u-${now}-s`,
      parentId: secondaryThread.length ? secondaryThread[secondaryThread.length - 1].id : null,
      role: 'user',
      content: text,
      attachments: atts,
      createdAt: now,
    };
    const assistMsg: ChatMessage = {
      id: `msg-a-${now + 1}-s`,
      parentId: userMsg.id,
      role: 'assistant',
      content: '',
      thinking: '',
      toolCalls: [],
      model: secondaryModel,
      createdAt: now + 1,
      isStreaming: true,
    };

    let targetConv: Conversation;
    let nextConversations: Conversation[];
    let historyForBridge: ChatMessage[] = [];

    if (!secondaryConversation) {
      targetConv = {
        id: `conv-split-${now}`,
        title: `Split: ${text.slice(0, 36) || 'Session'}`,
        projectId: undefined,
        model: secondaryModel,
        agentMode,
        styleId: draftStyleId,
        thinking: draftThinking,
        webEnabled: draftWebEnabled,
        activeLeafId: assistMsg.id,
        messages: [userMsg, assistMsg],
        artifacts: [],
        createdAt: now,
        updatedAt: now,
      };
      nextConversations = [targetConv, ...conversations];
      historyForBridge = [userMsg];
    } else {
      targetConv = {
        ...secondaryConversation,
        model: secondaryModel,
        activeLeafId: assistMsg.id,
        messages: [...secondaryConversation.messages, userMsg, assistMsg],
        updatedAt: now,
      };
      nextConversations = conversations.map((c) => (c.id === secondaryConversation.id ? targetConv : c));
      historyForBridge = [...secondaryThread, userMsg];
    }

    setConversations(nextConversations);
    setSecondaryConvId(targetConv.id);
    window.openGravity.saveConversations(nextConversations);
    dispatchGeneration(targetConv, historyForBridge, assistMsg);
  };

  const handleCreateSkillFromChat = async () => {
    if (!activeConversation || activeThread.length === 0) return;
    pushToast({ kind: 'info', title: 'Drafting skill from conversation...' });
    const summary = activeThread
      .slice(-6)
      .map((m) => `${m.role}: ${m.content.slice(0, 600)}`)
      .join('\n');
    try {
      const gen = await window.openGravity.skillsGenerate({
        description: `Create a reusable skill based on this workflow:\n${summary}`,
        model: activeConversation.model,
      });
      await window.openGravity.skillsSave({
        name: gen.name,
        description: gen.description,
        instructions: gen.instructions,
      });
      await refreshSkills();
      pushToast({ kind: 'success', title: `Skill "${gen.name}" created` });
    } catch (e: any) {
      pushToast({ kind: 'error', title: 'Failed creating skill', description: e?.message });
    }
  };

  const handleSaveSettings = async (nextSettings: AppSettings) => {
    const saved = await window.openGravity.updateSettings(nextSettings);
    setSettings(saved);
    const [health, modelList] = await Promise.all([
      window.openGravity.checkOpencodeHealth(),
      window.openGravity.listModels(),
    ]);
    setOpencodeHealth(health);
    setModels(modelList);
    setSelectedModel((prev) => {
      if (prev && modelList.some((m: any) => m.id === prev)) return prev;
      if (saved?.defaultModel && modelList.some((m: any) => m.id === saved.defaultModel)) {
        return saved.defaultModel;
      }
      return modelList[0]?.id || '';
    });
  };

  const handleToggleTheme = async () => {
    if (!settings) return;
    const nextTheme = settings.theme === 'dark' ? 'light' : 'dark';
    const saved = await window.openGravity.updateSettings({ theme: nextTheme });
    setSettings(saved);
  };

  const activeModel = activeConversation?.model || selectedModel;
  const activeAgentMode = activeConversation?.agentMode || agentMode;
  const activeStyleId = activeConversation?.styleId || draftStyleId;
  const activeThinking = activeConversation?.thinking || draftThinking;
  const activeWebEnabled = activeConversation ? Boolean(activeConversation.webEnabled) : draftWebEnabled;
  const activeResearchMode = activeConversation ? Boolean(activeConversation.researchMode) : draftResearchMode;
  const activeIncognito = activeConversation ? Boolean(activeConversation.incognito) : draftIncognito;
  const isMac = appInfo?.platform === 'darwin';

  latestStreamHandlersRef.current = {
    voiceMode,
    settings,
    maybeAutoTitle,
    scheduleMemoryExtraction,
    handleSendMessage,
  };

  const handleSelectActiveModel = (nextModelId: string) => {
    if (activeConversation) {
      if (activeConversation.messages.some((m) => m.isStreaming)) return;
      if (activeConversation.model === nextModelId) return;
      updateActiveConvMeta({
        model: nextModelId,
        opencodeSessionId: undefined,
      });
    } else {
      setSelectedModel(nextModelId);
    }
  };

  const handleSelectActiveAgentMode = (nextMode: AgentMode) => {
    if (activeConversation) {
      updateActiveConvMeta({ agentMode: nextMode });
    } else {
      setAgentMode(nextMode);
    }
  };

  const handleCheckUpdates = async () => {
    const st = await window.openGravity.updaterCheck();
    setUpdateState(st);
  };
  const handleDownloadUpdate = async () => {
    const st = await window.openGravity.updaterDownload();
    setUpdateState(st);
  };
  const handleInstallUpdate = async () => {
    await window.openGravity.updaterInstall();
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-claude-bg text-claude-text">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(true)}
        mainView={mainView}
        viewingProjectId={viewingProjectId}
        activeConversationProjectId={activeProject?.id}
        conversations={conversations}
        activeConversationId={activeConversationId}
        onSelectConversation={(id) => {
          setMainView('chat');
          setDraftProjectId(null);
          setActiveConversationId(id);
          setArtifacts([]);
          setShowArtifactPanel(false);
        }}
        onNewChat={handleNewChat}
        onRenameConversation={handleRenameConversation}
        onDeleteConversation={(id) => setConfirmDeleteId(id)}
        onToggleStar={handleToggleStar}
        onMoveConversationToProject={handleMoveConversationToProject}
        projects={projects}
        onOpenChatsView={() => {
          setMainView('chat');
          if (activeConversation?.projectId) {
            const latestStandalone = conversations.find((c) => !c.projectId);
            setActiveConversationId(latestStandalone?.id || null);
            setDraftProjectId(null);
            setArtifacts([]);
            setShowArtifactPanel(false);
          }
        }}
        onOpenProjectsList={() => {
          setCreateProjectOpen(false);
          setMainView('projects-list');
        }}
        onOpenProjectDetail={(pid) => {
          setCreateProjectOpen(false);
          setViewingProjectId(pid);
          setMainView('project-detail');
        }}
        onCreateNewProject={() => {
          setMainView('projects-list');
          setCreateProjectOpen(true);
        }}
        onOpenSkillsModal={() => setShowSkillsModal(true)}
        onOpenScheduledModal={() => setShowScheduledModal(true)}
        onOpenMcpModal={() => setShowMcpModal(true)}
        onOpenSettingsModal={(t) => {
          setSettingsTab((t as SettingsTab) || 'general');
          setShowSettingsModal(true);
        }}
        onOpenCommandPalette={() => setShowCommandPalette(true)}
        onOpenSpotlight={() => window.openGravity.toggleSpotlight()}
        onOpenArtifacts={() => setShowArtifactPanel((v) => !v)}
        hasArtifacts={artifacts.length > 0}
        skillsCount={skills.filter((s) => s.enabled).length}
        scheduledCount={scheduledTasks.filter((t) => t.enabled).length}
        theme={settings?.theme || 'dark'}
        onToggleTheme={handleToggleTheme}
        userName={settings?.userName || 'Katsumi'}
        platform={appInfo?.platform || 'win32'}
        updateState={updateState}
        onDownloadUpdate={handleDownloadUpdate}
        onInstallUpdate={handleInstallUpdate}
      />

      {/* Main Content Wrapper */}
      <div className="flex min-w-0 min-h-0 flex-1 flex-col overflow-hidden">
        {/* Custom Frameless Titlebar */}
        <header
          className={`drag-region flex h-12 shrink-0 items-center justify-between border-b border-claude-border pr-2 ${
            isMac && sidebarCollapsed ? 'pl-20' : 'pl-3.5'
          }`}
        >
          <div className="no-drag relative flex min-w-0 items-center gap-2">
            {sidebarCollapsed && (
              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                aria-label="Expand sidebar"
                className="rounded-lg p-1.5 text-claude-textMuted transition hover:bg-claude-surfaceHover hover:text-claude-text"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            )}

            {mainView === 'projects-list' ? (
              <div className="flex items-center gap-1.5 text-xs font-medium text-claude-text">
                <FolderKanban className="h-3.5 w-3.5 text-claude-accent" />
                <span>Projects</span>
              </div>
            ) : mainView === 'project-detail' ? (
              <div className="flex min-w-0 items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setMainView('projects-list')}
                  className="rounded-md px-1.5 py-0.5 text-claude-textMuted transition hover:bg-claude-surfaceHover hover:text-claude-text"
                >
                  Projects
                </button>
                <span className="text-claude-textMuted">/</span>
                <span className="flex min-w-0 items-center gap-1.5 font-medium text-claude-text">
                  <FolderKanban className="h-3.5 w-3.5 shrink-0 text-claude-accent" />
                  <span className="truncate">{viewingProject?.name || 'Project'}</span>
                </span>
              </div>
            ) : (
              <>
                {activeProject && (
                  <div className="flex min-w-0 items-center gap-1 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setViewingProjectId(activeProject.id);
                        setMainView('project-detail');
                      }}
                      title={`Back to "${activeProject.name}" project workspace`}
                      className="inline-flex max-w-[180px] items-center gap-1.5 rounded-lg border border-claude-border bg-claude-surface/70 px-2 py-1 text-xs font-medium text-claude-textSecondary transition hover:border-claude-accent/40 hover:bg-claude-surfaceHover hover:text-claude-text"
                    >
                      <FolderKanban className="h-3.5 w-3.5 shrink-0 text-claude-accent" />
                      <span className="truncate">{activeProject.name}</span>
                    </button>
                    <span className="px-0.5 text-claude-textMuted">/</span>
                  </div>
                )}

                {activeConversation ? (
                  renamingHeader ? (
                    <input
                      autoFocus
                      value={headerRenameVal}
                      onChange={(e) => setHeaderRenameVal(e.target.value)}
                      onBlur={() => {
                        if (headerRenameVal.trim()) {
                          handleRenameConversation(activeConversation.id, headerRenameVal.trim());
                        }
                        setRenamingHeader(false);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && headerRenameVal.trim()) {
                          handleRenameConversation(activeConversation.id, headerRenameVal.trim());
                          setRenamingHeader(false);
                        } else if (e.key === 'Escape') {
                          setRenamingHeader(false);
                        }
                      }}
                      className="rounded-lg border border-claude-accent bg-claude-input px-2.5 py-1 text-xs text-claude-text focus:outline-none"
                    />
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowHeaderMenu((v) => !v)}
                        aria-label="Conversation options"
                        className="flex max-w-[320px] items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-claude-text transition hover:bg-claude-surfaceHover"
                      >
                        {activeIncognito && <EyeOff className="h-3.5 w-3.5 text-claude-textMuted" />}
                        <span className="truncate">{activeConversation.title || 'New Chat'}</span>
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-claude-textMuted" />
                      </button>

                      {activeProject && (
                        <button
                          type="button"
                          onClick={() => {
                            setMainView('chat');
                            setDraftProjectId(activeProject.id);
                            setActiveConversationId(null);
                            setArtifacts([]);
                            setShowArtifactPanel(false);
                          }}
                          title={`New chat inside ${activeProject.name}`}
                          className="hidden items-center gap-1 rounded-lg border border-claude-border px-2 py-0.5 text-[11px] text-claude-textMuted transition hover:bg-claude-surfaceHover hover:text-claude-text sm:inline-flex"
                        >
                          <Plus className="h-3 w-3" />
                          <span>New in project</span>
                        </button>
                      )}

                      {showHeaderMenu && (
                        <>
                          <div className="fixed inset-0 z-40" onClick={() => setShowHeaderMenu(false)} />
                          <div className="absolute left-0 top-full z-50 mt-1 w-56 overflow-hidden rounded-xl border border-claude-borderStrong bg-claude-sidebar p-1.5 text-xs shadow-xl">
                            <button
                              type="button"
                              onClick={() => {
                                setShowHeaderMenu(false);
                                setHeaderRenameVal(activeConversation.title);
                                setRenamingHeader(true);
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text"
                            >
                              <Pencil className="h-3.5 w-3.5" /> Rename chat
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setShowHeaderMenu(false);
                                handleToggleStar(activeConversation.id);
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text"
                            >
                              <Star
                                className={`h-3.5 w-3.5 ${
                                  activeConversation.starred ? 'fill-amber-400 text-amber-400' : ''
                                }`}
                              />
                              {activeConversation.starred ? 'Unstar' : 'Star chat'}
                            </button>

                            {activeProject ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setShowHeaderMenu(false);
                                    setViewingProjectId(activeProject.id);
                                    setMainView('project-detail');
                                  }}
                                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text"
                                >
                                  <FolderKanban className="h-3.5 w-3.5 text-claude-accent" /> Open project workspace
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setShowHeaderMenu(false);
                                    handleMoveConversationToProject(activeConversation.id, undefined);
                                  }}
                                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text"
                                >
                                  <ArrowRightLeft className="h-3.5 w-3.5" /> Move to Regular Chats
                                </button>
                              </>
                            ) : (
                              projects.length > 0 && (
                                <div className="my-1 border-y border-claude-border py-1">
                                  <div className="px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-claude-textMuted">
                                    Move to project
                                  </div>
                                  <div className="max-h-32 space-y-0.5 overflow-y-auto">
                                    {projects.map((p) => (
                                      <button
                                        key={p.id}
                                        type="button"
                                        onClick={() => {
                                          setShowHeaderMenu(false);
                                          handleMoveConversationToProject(activeConversation.id, p.id);
                                        }}
                                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1 text-left text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text"
                                      >
                                        <FolderKanban className="h-3 w-3 shrink-0 text-claude-accent" />
                                        <span className="truncate">{p.name}</span>
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              )
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                setShowHeaderMenu(false);
                                handleCreateSkillFromChat();
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text"
                            >
                              <Sparkles className="h-3.5 w-3.5 text-claude-accent" /> Create skill from chat
                            </button>
                            <div className="my-1 border-t border-claude-border" />
                            <button
                              type="button"
                              onClick={() => {
                                setShowHeaderMenu(false);
                                handleExport('md');
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text"
                            >
                              <Download className="h-3.5 w-3.5" /> Export Markdown
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setShowHeaderMenu(false);
                                handleExport('json');
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text"
                            >
                              <Download className="h-3.5 w-3.5" /> Export JSON
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setShowHeaderMenu(false);
                                handleExport('pdf');
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text"
                            >
                              <Download className="h-3.5 w-3.5 text-claude-accent" /> Export PDF
                            </button>
                            <div className="my-1 border-t border-claude-border" />
                            <button
                              type="button"
                              onClick={() => {
                                setShowHeaderMenu(false);
                                setConfirmDeleteId(activeConversation.id);
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-red-400 hover:bg-red-500/10"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Delete chat
                            </button>
                          </div>
                        </>
                      )}
                    </>
                  )
                ) : (
                  <span className="text-xs font-medium text-claude-textSecondary">
                    {activeProject ? 'New chat in project' : 'New Chat'}
                  </span>
                )}
              </>
            )}
          </div>

          <div className="no-drag flex h-full shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setSplitSessionOpen((v) => !v)}
              aria-label="Toggle split session chat"
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                splitSessionOpen
                  ? 'bg-claude-accentSoft text-claude-accent'
                  : 'text-claude-textMuted hover:bg-claude-surfaceHover/70 hover:text-claude-text'
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Split</span>
            </button>

            <button
              type="button"
              onClick={() => setShowBrowserPane((v) => !v)}
              aria-label="Toggle embedded browser pane"
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                showBrowserPane
                  ? 'bg-claude-accentSoft text-claude-accent'
                  : 'text-claude-textMuted hover:bg-claude-surfaceHover/70 hover:text-claude-text'
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Browser</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSandboxInitial({ language: 'javascript' });
                setShowSandboxModal(true);
              }}
              aria-label="Open code execution sandbox"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-claude-textMuted transition hover:bg-claude-surfaceHover/70 hover:text-claude-text"
            >
              <TerminalSquare className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Sandbox</span>
            </button>

            <button
              type="button"
              onClick={() => setVoiceMode((v) => !v)}
              aria-label="Toggle voice auto-read mode"
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs transition ${
                voiceMode
                  ? 'bg-claude-accentSoft text-claude-accent'
                  : 'text-claude-textMuted hover:bg-claude-surfaceHover/70 hover:text-claude-text'
              }`}
            >
              <Volume2 className="h-3.5 w-3.5" />
            </button>

            {activeConversation && (
              <button
                type="button"
                onClick={() => setShowCoworkPanel((v) => !v)}
                aria-label="Toggle Cowork tasks panel"
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  showCoworkPanel
                    ? 'bg-claude-accentSoft text-claude-accent'
                    : 'text-claude-textMuted hover:bg-claude-surfaceHover/70 hover:text-claude-text'
                }`}
              >
                <ListChecks className="h-3.5 w-3.5" />
                Tasks
                {(activeConversation.tasks?.length || 0) > 0 && (
                  <span>({activeConversation.tasks!.length})</span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowArtifactPanel((v) => !v)}
              aria-label="Toggle Design Canvas & Artifacts panel"
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                showArtifactPanel
                  ? 'bg-claude-accentSoft text-claude-accent'
                  : 'text-claude-textMuted hover:bg-claude-surfaceHover/70 hover:text-claude-text'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Canvas</span>
              {artifacts.length > 0 && <span>({artifacts.length})</span>}
            </button>

            {!isMac && <div className="mx-1.5 h-4 w-px bg-claude-border" />}

            {!isMac && (
              <>
                <button
                  type="button"
                  onClick={() => window.openGravity.windowControl('minimize')}
                  aria-label="Minimize window"
                  className="flex h-full w-11 items-center justify-center text-claude-textMuted transition hover:bg-claude-surfaceHover hover:text-claude-text"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => window.openGravity.windowControl('maximize')}
                  aria-label="Maximize window"
                  className="flex h-full w-11 items-center justify-center text-claude-textMuted transition hover:bg-claude-surfaceHover hover:text-claude-text"
                >
                  <Square className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => window.openGravity.windowControl('close')}
                  aria-label="Close window"
                  className="flex h-full w-11 items-center justify-center text-claude-textMuted transition hover:bg-red-500/80 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
        </header>

        {/* Main Content: Claude-style Projects View vs Chat View */}
        {mainView !== 'chat' ? (
          <ProjectsView
            mode={mainView === 'project-detail' ? 'detail' : 'list'}
            projects={projects}
            selectedProjectId={viewingProjectId}
            conversations={conversations}
            createDialogOpen={createProjectOpen}
            onConsumeCreateDialog={() => setCreateProjectOpen(false)}
            models={models}
            selectedModel={selectedModel}
            onSelectModel={(mid) => setSelectedModel(mid)}
            agentMode={agentMode}
            onSelectAgentMode={(m) => setAgentMode(m)}
            styles={styles}
            activeStyleId={draftStyleId}
            onSelectStyle={(sid) => setDraftStyleId(sid)}
            onManageStyles={() => {
              setSettingsTab('styles');
              setShowSettingsModal(true);
            }}
            thinking={draftThinking}
            onChangeThinking={(lvl) => setDraftThinking(lvl)}
            webEnabled={draftWebEnabled}
            onToggleWeb={() => setDraftWebEnabled((v) => !v)}
            researchMode={draftResearchMode}
            onToggleResearchMode={() => setDraftResearchMode((v) => !v)}
            incognito={draftIncognito}
            onToggleIncognito={() => setDraftIncognito((v) => !v)}
            skills={skills}
            mcpServers={mcpServers}
            onToggleMcpServer={async (name, disabled) => {
              const updated = await window.openGravity.mcpToggleDisabled(name, disabled);
              setMcpServers(updated);
            }}
            voiceMode={voiceMode}
            onToggleVoiceMode={() => setVoiceMode((v) => !v)}
            voiceLanguage={settings?.voiceLanguage || 'id-ID'}
            hasWhisperStt={Boolean(
              settings?.voiceSttUrl || settings?.voiceSttApiKey || settings?.providers?.openai?.apiKey
            )}
            onVoiceError={(msg) =>
              pushToast({ kind: 'error', title: 'Voice Dictation', description: msg })
            }
            onRunSlashAction={handleRunSlashAction}
            onOpenMcpModal={() => setShowMcpModal(true)}
            onOpenProvidersModal={() => {
              setSettingsTab('providers');
              setShowSettingsModal(true);
            }}
            onOpenProject={(pid) => {
              setViewingProjectId(pid);
              setMainView('project-detail');
            }}
            onBackToProjectsList={() => {
              setMainView('projects-list');
            }}
            onSaveProjects={(nextProjects) => {
              setProjects(nextProjects);
              window.openGravity.saveProjects(nextProjects);
            }}
            onDeleteProject={handleDeleteProject}
            onStartProjectChat={(projectId, text, atts) => {
              handleSendMessage(text, atts, projectId);
            }}
            onOpenConversation={(convId) => {
              setMainView('chat');
              setDraftProjectId(null);
              setActiveConversationId(convId);
              setArtifacts([]);
              setShowArtifactPanel(false);
            }}
            onRenameConversation={handleRenameConversation}
            onDeleteConversation={(convId) => setConfirmDeleteId(convId)}
            onToggleStarConversation={handleToggleStar}
            onMoveConversationToProject={handleMoveConversationToProject}
          />
        ) : (
        <div className="flex min-w-0 min-h-0 flex-1 overflow-hidden">
          <ChatArea
            conversationKey={activeConversation?.id || '__new__'}
            threadMessages={activeThread}
            allMessages={activeConversation?.messages || []}
            conversationArtifacts={activeConversation?.artifacts}
            models={models}
            selectedModel={activeModel}
            onSelectModel={handleSelectActiveModel}
            agentMode={activeAgentMode}
            onSelectAgentMode={handleSelectActiveAgentMode}
            styles={styles}
            activeStyleId={activeStyleId}
            onSelectStyle={(sid) => {
              setDraftStyleId(sid);
              if (activeConversation) updateActiveConvMeta({ styleId: sid });
            }}
            onManageStyles={() => {
              setSettingsTab('styles');
              setShowSettingsModal(true);
            }}
            thinking={activeThinking}
            onChangeThinking={(lvl) => {
              setDraftThinking(lvl);
              if (activeConversation) updateActiveConvMeta({ thinking: lvl });
            }}
            webEnabled={activeWebEnabled}
            onToggleWeb={() => {
              const nextVal = !activeWebEnabled;
              setDraftWebEnabled(nextVal);
              if (activeConversation) updateActiveConvMeta({ webEnabled: nextVal });
            }}
            researchMode={activeResearchMode}
            onToggleResearchMode={() => {
              const nextVal = !activeResearchMode;
              setDraftResearchMode(nextVal);
              if (activeConversation) {
                updateActiveConvMeta({
                  researchMode: nextVal,
                  webEnabled: nextVal || activeConversation.webEnabled,
                });
              }
            }}
            incognito={activeIncognito}
            onToggleIncognito={() => {
              const nextVal = !activeIncognito;
              setDraftIncognito(nextVal);
              if (activeConversation) updateActiveConvMeta({ incognito: nextVal });
            }}
            skills={skills}
            mcpServers={mcpServers}
            onToggleMcpServer={async (name, disabled) => {
              const updated = await window.openGravity.mcpToggleDisabled(name, disabled);
              setMcpServers(updated);
            }}
            projects={projects}
            activeProject={activeProject}
            activeTasks={activeConversation?.tasks}
            isStreaming={isStreaming}
            isCompacting={isCompacting}
            userName={settings?.userName || 'Katsumi'}
            voiceMode={voiceMode}
            onToggleVoiceMode={() => setVoiceMode((v) => !v)}
            voiceLanguage={settings?.voiceLanguage || 'id-ID'}
            hasWhisperStt={Boolean(settings?.voiceSttUrl || settings?.voiceSttApiKey || settings?.providers?.openai?.apiKey)}
            onVoiceError={(msg) => pushToast({ kind: 'error', title: 'Voice Dictation', description: msg })}
            externalAttachments={externalAttachments}
            onClearExternalAttachments={() => setExternalAttachments([])}
            draftAppendText={draftAppendText}
            onClearDraftAppendText={() => setDraftAppendText('')}
            onSendMessage={handleSendMessage}
            onEditMessage={handleEditMessage}
            onRetryMessage={handleRetryMessage}
            onSelectBranchLeaf={handleSelectBranchLeaf}
            onFeedback={handleFeedback}
            onStopStreaming={handleStopStreaming}
            onCompactChat={() => handleCompactChat()}
            onRunSlashAction={handleRunSlashAction}
            onSelectProjectFromMention={(pid) => {
              if (activeConversation) {
                handleMoveConversationToProject(activeConversation.id, pid);
              } else {
                setDraftProjectId(pid);
              }
            }}
            onOpenArtifact={(id) => {
              setActiveArtifactId(id);
              setShowArtifactPanel(true);
            }}
            onSyncArtifacts={(list) => {
              setArtifacts(list);
              if (list.length > 0) {
                const latestId = list[list.length - 1].id;
                if (list.length > artifacts.length || !activeArtifactId || !list.some((a) => a.id === activeArtifactId)) {
                  setActiveArtifactId(latestId);
                  setShowArtifactPanel(true);
                }
              } else {
                setActiveArtifactId(null);
              }
            }}
            onToolDecision={(toolCallId, decision) =>
              window.openGravity.resolvePermission({ toolCallId, decision })
            }
            onOpenMcpModal={() => setShowMcpModal(true)}
            onOpenProjectsModal={() => setMainView('projects-list')}
            onOpenProvidersModal={() => {
              setSettingsTab('providers');
              setShowSettingsModal(true);
            }}
          />

          {splitSessionOpen && (
            <div className="flex min-w-0 flex-1 flex-col border-l border-claude-border bg-claude-bg">
              <div className="flex items-center justify-between gap-2 border-b border-claude-border bg-claude-sidebar/60 px-3 py-1.5 text-xs">
                <div className="flex min-w-0 items-center gap-2">
                  <Columns2 className="h-3.5 w-3.5 shrink-0 text-claude-accent" />
                  <select
                    aria-label="Select split session conversation"
                    value={secondaryConvId || ''}
                    onChange={(e) => setSecondaryConvId(e.target.value || null)}
                    className="max-w-[180px] truncate rounded-lg border border-claude-border bg-claude-input px-2 py-1 text-xs text-claude-text"
                  >
                    <option value="">New Split Chat</option>
                    {conversations.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title || 'Untitled'}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSecondaryConvId(null)}
                    className="rounded-md border border-claude-border px-2 py-0.5 text-[11px] text-claude-textSecondary hover:bg-claude-surfaceHover"
                  >
                    + New
                  </button>
                  <button
                    type="button"
                    onClick={() => setSplitSessionOpen(false)}
                    aria-label="Close split session"
                    className="rounded p-1 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <ChatArea
                conversationKey={`split-${secondaryConversation?.id || '__new__'}`}
                threadMessages={secondaryThread}
                allMessages={secondaryConversation?.messages || []}
                models={models}
                selectedModel={secondaryConversation?.model || secondaryModel}
                onSelectModel={(mid) => {
                  if (isSecondaryStreaming) return;
                  setSecondaryModel(mid);
                  if (secondaryConversation) {
                    const next = conversations.map((c) =>
                      c.id === secondaryConversation.id
                        ? { ...c, model: mid, opencodeSessionId: undefined }
                        : c
                    );
                    setConversations(next);
                    window.openGravity.saveConversations(next);
                  }
                }}
                agentMode={agentMode}
                onSelectAgentMode={setAgentMode}
                styles={styles}
                activeStyleId={secondaryConversation?.styleId || draftStyleId}
                onSelectStyle={(sid) => {
                  if (secondaryConversation) {
                    const next = conversations.map((c) =>
                      c.id === secondaryConversation.id ? { ...c, styleId: sid } : c
                    );
                    setConversations(next);
                  }
                }}
                onManageStyles={() => {
                  setSettingsTab('styles');
                  setShowSettingsModal(true);
                }}
                thinking={secondaryConversation?.thinking || draftThinking}
                onChangeThinking={() => {}}
                webEnabled={Boolean(secondaryConversation?.webEnabled)}
                onToggleWeb={() => {}}
                researchMode={Boolean(secondaryConversation?.researchMode)}
                onToggleResearchMode={() => {}}
                incognito={Boolean(secondaryConversation?.incognito)}
                onToggleIncognito={() => {}}
                skills={skills}
                mcpServers={mcpServers}
                onToggleMcpServer={async (name, disabled) => {
                  const updated = await window.openGravity.mcpToggleDisabled(name, disabled);
                  setMcpServers(updated);
                }}
                projects={projects}
                activeProject={activeProject}
                activeTasks={secondaryConversation?.tasks}
                isStreaming={isSecondaryStreaming}
                userName={settings?.userName || 'Katsumi'}
                voiceLanguage={settings?.voiceLanguage || 'id-ID'}
                onSendMessage={handleSecondarySendMessage}
                onEditMessage={() => {}}
                onRetryMessage={() => {}}
                onSelectBranchLeaf={() => {}}
                onFeedback={() => {}}
                onStopStreaming={() => secondaryConvId && window.openGravity.cancelChat(secondaryConvId)}
                onCompactChat={() => {}}
                onRunSlashAction={handleRunSlashAction}
                onOpenArtifact={(id) => {
                  setActiveArtifactId(id);
                  setShowArtifactPanel(true);
                }}
                onSyncArtifacts={(list) => setArtifacts(list)}
                onToolDecision={(toolCallId, decision) =>
                  window.openGravity.resolvePermission({ toolCallId, decision })
                }
                onOpenMcpModal={() => setShowMcpModal(true)}
                onOpenProjectsModal={() => setMainView('projects-list')}
              />
            </div>
          )}

          {showCoworkPanel && activeConversation && (
            <CoworkPanel
              tasks={activeConversation.tasks || []}
              subagents={activeConversation.subagents || []}
              onUpdateTasks={handleUpdateCoworkTasks}
              onRunSubagent={handleRunManualSubagent}
              onInsertOutputToChat={(txt) => setDraftAppendText(txt)}
              onClose={() => setShowCoworkPanel(false)}
            />
          )}

          {showArtifactPanel && (
            <ArtifactPanel
              artifacts={artifacts}
              activeArtifactId={activeArtifactId}
              activeModel={activeConversation?.model || selectedModel}
              isStreaming={isStreaming}
              onSelectArtifact={setActiveArtifactId}
              onUpdateArtifact={handleUpdateArtifact}
              onAskAi={(prompt) => handleSendMessage(prompt, [])}
              onRunInSandbox={(lang, code) => {
                setSandboxInitial({ language: lang, code });
                setShowSandboxModal(true);
              }}
              onNotify={(kind, title, desc) => pushToast({ kind, title, description: desc })}
              onClose={() => setShowArtifactPanel(false)}
            />
          )}

          {showBrowserPane && (
            <BrowserPane
              pendingCommand={pendingBrowserCmd}
              onClearPendingCommand={() => setPendingBrowserCmd(null)}
              onCaptureToChat={(atts, hint) => {
                setExternalAttachments(atts);
                if (hint) setDraftAppendText(hint);
                pushToast({ kind: 'success', title: 'Captured page to composer' });
              }}
              onClose={() => setShowBrowserPane(false)}
            />
          )}
        </div>
        )}
      </div>

      {/* Confirm Delete Dialog */}
      {confirmDeleteId && (
        <div
          onClick={() => setConfirmDeleteId(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-claude-borderStrong bg-claude-sidebar p-5 shadow-2xl"
          >
            <div className="font-serif text-base font-medium text-claude-text">
              Delete conversation?
            </div>
            <p className="mt-1.5 text-xs text-claude-textMuted">
              This will permanently remove the conversation and all of its branches.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="rounded-xl border border-claude-border px-3.5 py-1.5 text-xs text-claude-textSecondary hover:bg-claude-surfaceHover"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDeleteConversation(confirmDeleteId)}
                className="rounded-xl bg-red-500 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-red-600"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Command Palette */}
      <CommandPalette
        open={showCommandPalette}
        conversations={conversations}
        projects={projects}
        hasActiveChat={Boolean(activeConversation)}
        onClose={() => setShowCommandPalette(false)}
        onNewChat={handleNewChat}
        onSelectConversation={(id) => {
          setMainView('chat');
          setDraftProjectId(null);
          setActiveConversationId(id);
          setArtifacts([]);
          setShowArtifactPanel(false);
        }}
        onSelectProject={(pid) => {
          setViewingProjectId(pid);
          setMainView('project-detail');
        }}
        onToggleTheme={handleToggleTheme}
        onOpenSettings={(t) => {
          setSettingsTab((t as SettingsTab) || 'general');
          setShowSettingsModal(true);
        }}
        onOpenSkills={() => setShowSkillsModal(true)}
        onOpenScheduled={() => setShowScheduledModal(true)}
        onToggleCowork={() => setShowCoworkPanel((v) => !v)}
        onToggleResearch={() => handleRunSlashAction('research')}
        onToggleBrowser={() => handleRunSlashAction('browser')}
        onOpenSandbox={() => handleRunSlashAction('sandbox')}
        onToggleSplit={() => handleRunSlashAction('split')}
        onToggleVoice={() => handleRunSlashAction('voice')}
        onCompactActive={() => handleCompactChat()}
        onOpenMcp={() => setShowMcpModal(true)}
        onExportActive={(fmt) => handleExport(fmt || 'md')}
      />

      {/* Modals */}
      {showSandboxModal && (
        <SandboxModal
          initialLanguage={sandboxInitial.language}
          initialCode={sandboxInitial.code}
          onInsertResultToChat={(txt) => setDraftAppendText(txt)}
          onClose={() => setShowSandboxModal(false)}
        />
      )}

      {showSkillsModal && (
        <SkillsModal
          skills={skills}
          defaultModel={activeModel}
          onRefresh={refreshSkills}
          onUseSkillInChat={(skillName) => setDraftAppendText(`[skill:${skillName}]`)}
          onClose={() => setShowSkillsModal(false)}
        />
      )}

      {showScheduledModal && (
        <ScheduledTasksModal
          tasks={scheduledTasks}
          projects={projects}
          models={models}
          defaultModel={activeModel}
          onRefresh={refreshScheduledTasks}
          onOpenConversation={(convId) => {
            setMainView('chat');
            setDraftProjectId(null);
            setActiveConversationId(convId);
            setArtifacts([]);
            setShowArtifactPanel(false);
          }}
          onClose={() => setShowScheduledModal(false)}
        />
      )}

      {showMcpModal && (
        <McpManagerModal
          servers={mcpServers}
          onRefresh={async () => {
            const reloaded = await window.openGravity.mcpReload();
            setMcpServers(reloaded);
          }}
          onServersUpdated={setMcpServers}
          onClose={() => setShowMcpModal(false)}
        />
      )}

      {showSettingsModal && settings && (
        <SettingsModal
          settings={settings}
          initialTab={settingsTab}
          appInfo={appInfo}
          updateState={updateState}
          models={models}
          opencodeHealth={opencodeHealth}
          memories={memories}
          skills={skills}
          styles={styles}
          onRefreshMemories={refreshMemories}
          onRefreshSkills={refreshSkills}
          onRefreshStyles={refreshStyles}
          onOpenMcpModal={() => setShowMcpModal(true)}
          onCheckUpdates={handleCheckUpdates}
          onDownloadUpdate={handleDownloadUpdate}
          onInstallUpdate={handleInstallUpdate}
          onApplySettings={handleSaveSettings}
          onSave={handleSaveSettings}
          onClose={() => setShowSettingsModal(false)}
        />
      )}

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
        onSaveMemory={async (toast) => {
          if (!toast.memoryCandidate) return;
          try {
            await window.openGravity.memoryAdd({
              ...toast.memoryCandidate,
              source: 'auto',
            });
            await refreshMemories();
            setToasts((prev) => prev.filter((t) => t.id !== toast.id));
            pushToast({ kind: 'success', title: 'Saved to memory' });
          } catch (e: any) {
            pushToast({ kind: 'error', title: 'Could not save memory', description: e?.message });
          }
        }}
      />
    </div>
  );
};

export default App;
