import React, { useEffect, useMemo, useState } from 'react';
import { PanelLeftOpen, Minus, Square, X, Layers } from 'lucide-react';
import {
  AgentMode,
  AppSettings,
  ArtifactItem,
  AttachmentItem,
  ChatMessage,
  Conversation,
  McpServerConfig,
  ModelOption,
  Project,
  StreamEvent,
} from './types';
import { Sidebar } from './components/Sidebar';
import { ChatArea } from './components/ChatArea';
import { ArtifactPanel } from './components/ArtifactPanel';
import { ProjectsModal } from './components/ProjectsModal';
import { McpManagerModal } from './components/McpManagerModal';
import { SettingsModal } from './components/SettingsModal';
import { SpotlightWindow } from './components/SpotlightWindow';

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
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [models, setModels] = useState<ModelOption[]>([]);
  const [mcpServers, setMcpServers] = useState<McpServerConfig[]>([]);
  const [opencodeHealth, setOpencodeHealth] = useState({
    available: false,
    version: 'checking...',
    binaryPath: '',
  });

  const [selectedModel, setSelectedModel] = useState('opencode-go/gemini-4-argon');
  const [agentMode, setAgentMode] = useState<AgentMode>('harness-ask');

  // Split Artifacts State
  const [artifacts, setArtifacts] = useState<ArtifactItem[]>([]);
  const [activeArtifactId, setActiveArtifactId] = useState<string | null>(null);
  const [showArtifactPanel, setShowArtifactPanel] = useState(false);

  // Modals
  const [showProjectsModal, setShowProjectsModal] = useState(false);
  const [showMcpModal, setShowMcpModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  // Load initial data from Electron
  useEffect(() => {
    const boot = async () => {
      const state = await window.openGravity.getInitialState();
      setConversations(state.conversations || []);
      setProjects(state.projects || []);
      setSettings(state.settings);
      if (state.settings?.defaultModel) setSelectedModel(state.settings.defaultModel);
      if (state.settings?.defaultAgentMode) setAgentMode(state.settings.defaultAgentMode);
      if (state.conversations?.length) {
        setActiveConversationId(state.conversations[0].id);
      }

      const [health, modelList, mcpList] = await Promise.all([
        window.openGravity.checkOpencodeHealth(),
        window.openGravity.listModels(),
        window.openGravity.mcpListServers(),
      ]);
      setOpencodeHealth(health);
      setModels(modelList);
      setMcpServers(mcpList);
    };
    boot();
  }, []);

  // Apply theme
  useEffect(() => {
    const theme = settings?.theme || 'dark';
    const root = document.documentElement;
    root.classList.remove('dark', 'light');
    root.classList.add(theme);
  }, [settings?.theme]);

  // Global keyboard shortcuts (Ctrl+N)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        handleNewChat();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Listen for streaming events from Electron Main
  useEffect(() => {
    const unsubStream = window.openGravity.onStreamEvent((ev: StreamEvent) => {
      setConversations((prev) => {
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
              return { ...msg, thinking: (msg.thinking || '') + ev.delta };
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
              return { ...msg, isStreaming: false };
            }
            if (ev.type === 'error') {
              return { ...msg, isStreaming: false, error: ev.error };
            }
            return msg;
          });

          return {
            ...conv,
            opencodeSessionId: nextSessionId,
            messages: nextMsgs,
            updatedAt: Date.now(),
          };
        });

        if (ev.type === 'done' || ev.type === 'error') {
          window.openGravity.saveConversations(updated);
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
        handleSendMessage(data.prompt, atts);
      }
    });

    return () => {
      unsubStream();
      unsubSpotlight();
    };
  }, [selectedModel, agentMode, activeProjectId, activeConversationId]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) || null,
    [conversations, activeConversationId]
  );

  const activeProject = useMemo(() => {
    const pid = activeConversation?.projectId ?? activeProjectId;
    return projects.find((p) => p.id === pid);
  }, [projects, activeConversation?.projectId, activeProjectId]);

  const isStreaming = Boolean(
    activeConversation?.messages.some((m) => m.isStreaming)
  );

  const visibleConversations = useMemo(() => {
    if (!activeProjectId) return conversations;
    return conversations.filter((c) => c.projectId === activeProjectId);
  }, [conversations, activeProjectId]);

  const handleNewChat = () => {
    setActiveConversationId(null);
    setArtifacts([]);
    setShowArtifactPanel(false);
  };

  const handleSendMessage = (text: string, attachments: AttachmentItem[]) => {
    const userMsg: ChatMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      content: text,
      attachments,
      createdAt: Date.now(),
    };
    const assistantMsg: ChatMessage = {
      id: `msg-a-${Date.now() + 1}`,
      role: 'assistant',
      content: '',
      thinking: '',
      toolCalls: [],
      model: selectedModel,
      createdAt: Date.now() + 1,
      isStreaming: true,
    };

    let targetConvId = activeConversationId;
    let nextConversations: Conversation[];
    let historyForBridge: ChatMessage[] = [];
    let ocSessionId: string | undefined = undefined;

    if (!targetConvId || !conversations.some((c) => c.id === targetConvId)) {
      targetConvId = `conv-${Date.now()}`;
      const newConv: Conversation = {
        id: targetConvId,
        title: text.slice(0, 46) || 'New Chat',
        projectId: activeProjectId || undefined,
        model: selectedModel,
        agentMode,
        messages: [userMsg, assistantMsg],
        artifacts: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      nextConversations = [newConv, ...conversations];
      historyForBridge = [userMsg];
    } else {
      nextConversations = conversations.map((c) => {
        if (c.id !== targetConvId) return c;
        ocSessionId = c.opencodeSessionId;
        historyForBridge = [...c.messages, userMsg];
        return {
          ...c,
          model: selectedModel,
          agentMode,
          messages: [...c.messages, userMsg, assistantMsg],
          updatedAt: Date.now(),
        };
      });
    }

    setConversations(nextConversations);
    setActiveConversationId(targetConvId);
    window.openGravity.saveConversations(nextConversations);

    window.openGravity.sendMessage({
      conversationId: targetConvId,
      messageId: assistantMsg.id,
      model: selectedModel,
      agentMode,
      projectId: activeProject?.id,
      workspacePath: activeProject?.workspacePath,
      opencodeSessionId: ocSessionId,
      messages: historyForBridge.map((m) => ({
        role: m.role,
        content: m.content,
        attachments: m.attachments,
      })),
    });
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

  const handleDeleteConversation = (id: string) => {
    const next = conversations.filter((c) => c.id !== id);
    setConversations(next);
    window.openGravity.saveConversations(next);
    if (activeConversationId === id) {
      setActiveConversationId(next[0]?.id || null);
    }
  };

  const handleToggleStar = (id: string) => {
    const next = conversations.map((c) => (c.id === id ? { ...c, starred: !c.starred } : c));
    setConversations(next);
    window.openGravity.saveConversations(next);
  };

  const handleToolDecision = (
    toolCallId: string,
    decision: 'approve' | 'always-allow' | 'deny'
  ) => {
    window.openGravity.resolvePermission({ toolCallId, decision });
  };

  const handleSaveProjects = (nextProjects: Project[]) => {
    setProjects(nextProjects);
    window.openGravity.saveProjects(nextProjects);
  };

  const handleSaveSettings = async (nextSettings: AppSettings) => {
    const saved = await window.openGravity.updateSettings(nextSettings);
    setSettings(saved);
    const health = await window.openGravity.checkOpencodeHealth();
    setOpencodeHealth(health);
    const modelList = await window.openGravity.listModels();
    setModels(modelList);
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-claude-bg text-claude-text">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(true)}
        conversations={visibleConversations}
        activeConversationId={activeConversationId}
        onSelectConversation={(id) => {
          setActiveConversationId(id);
          setArtifacts([]);
          setShowArtifactPanel(false);
        }}
        onNewChat={handleNewChat}
        onDeleteConversation={handleDeleteConversation}
        onToggleStar={handleToggleStar}
        projects={projects}
        activeProjectId={activeProjectId}
        onSelectProject={(pid) => setActiveProjectId(pid)}
        onOpenProjectsModal={() => setShowProjectsModal(true)}
        onOpenMcpModal={() => setShowMcpModal(true)}
        onOpenSettingsModal={() => setShowSettingsModal(true)}
        onOpenSpotlight={() => window.openGravity.toggleSpotlight()}
        mcpServers={mcpServers}
        opencodeHealth={opencodeHealth}
        userName={settings?.userName || 'Katsumi'}
      />

      {/* Main Content Wrapper */}
      <div className="flex min-w-0 min-h-0 flex-1 flex-col overflow-hidden">
        {/* Custom Frameless Titlebar */}
        <header className="drag-region flex h-12 shrink-0 items-center justify-between border-b border-claude-border pl-3.5 pr-1">
          <div className="no-drag flex min-w-0 items-center gap-2.5">
            {sidebarCollapsed && (
              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                className="rounded-lg p-1.5 text-claude-textMuted transition hover:bg-claude-surfaceHover hover:text-claude-text"
                title="Expand sidebar"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            )}
            <span className="truncate text-xs font-medium text-claude-textSecondary">
              {activeConversation?.title || 'New Chat'}
            </span>
          </div>

          <div className="no-drag flex h-full shrink-0 items-center gap-1">
            {artifacts.length > 0 && (
              <button
                type="button"
                onClick={() => setShowArtifactPanel((v) => !v)}
                className={`mr-2 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                  showArtifactPanel
                    ? 'border-claude-accent bg-claude-accentSoft text-claude-accent'
                    : 'border-claude-border bg-claude-surface text-claude-textSecondary hover:text-claude-text'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                Artifacts ({artifacts.length})
              </button>
            )}

            <button
              type="button"
              onClick={() => window.openGravity.windowControl('minimize')}
              title="Minimize"
              className="flex h-full w-11 items-center justify-center text-claude-textMuted transition hover:bg-claude-surfaceHover hover:text-claude-text"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => window.openGravity.windowControl('maximize')}
              title="Maximize"
              className="flex h-full w-11 items-center justify-center text-claude-textMuted transition hover:bg-claude-surfaceHover hover:text-claude-text"
            >
              <Square className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => window.openGravity.windowControl('close')}
              title="Close"
              className="flex h-full w-11 items-center justify-center text-claude-textMuted transition hover:bg-red-500/80 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Split View: Chat + Artifacts */}
        <div className="flex min-w-0 min-h-0 flex-1 overflow-hidden">
          <ChatArea
            messages={activeConversation?.messages || []}
            models={models}
            selectedModel={selectedModel}
            onSelectModel={setSelectedModel}
            agentMode={agentMode}
            onSelectAgentMode={setAgentMode}
            activeProject={activeProject}
            isStreaming={isStreaming}
            userName={settings?.userName || 'Katsumi'}
            connectedMcpCount={mcpServers.filter((s) => s.status === 'connected').length}
            onSendMessage={handleSendMessage}
            onStopStreaming={handleStopStreaming}
            onOpenArtifact={(id) => {
              setActiveArtifactId(id);
              setShowArtifactPanel(true);
            }}
            onSyncArtifacts={(list) => {
              setArtifacts(list);
              if (!activeArtifactId && list.length > 0) {
                setActiveArtifactId(list[list.length - 1].id);
                setShowArtifactPanel(true);
              }
            }}
            onToolDecision={handleToolDecision}
            onOpenMcpModal={() => setShowMcpModal(true)}
          />

          {showArtifactPanel && artifacts.length > 0 && (
            <ArtifactPanel
              artifacts={artifacts}
              activeArtifactId={activeArtifactId}
              onSelectArtifact={setActiveArtifactId}
              onClose={() => setShowArtifactPanel(false)}
            />
          )}
        </div>
      </div>

      {/* Modals */}
      {showProjectsModal && (
        <ProjectsModal
          projects={projects}
          activeProjectId={activeProjectId}
          onSaveProjects={handleSaveProjects}
          onSelectProject={(pid) => setActiveProjectId(pid)}
          onClose={() => setShowProjectsModal(false)}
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
          models={models}
          opencodeHealth={opencodeHealth}
          onSave={handleSaveSettings}
          onClose={() => setShowSettingsModal(false)}
        />
      )}
    </div>
  );
};

export default App;
