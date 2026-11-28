import React, { useState } from 'react';
import {
  Plus,
  Paperclip,
  Camera,
  FolderKanban,
  Sparkles,
  Globe,
  EyeOff,
  SlidersHorizontal,
  ShieldCheck,
  Terminal,
  MessageSquare,
  Plug,
  Paintbrush,
  Brain,
  Check,
  ChevronDown,
  Telescope,
} from 'lucide-react';
import {
  AgentMode,
  McpServerConfig,
  SkillItem,
  StyleItem,
  ThinkingLevel,
} from '../types';

interface PlusMenuProps {
  onAttachFiles: () => void;
  onCaptureScreen: () => void;
  onOpenProjects: () => void;
  onInsertSkillPrompt: (skillName: string) => void;
  skills: SkillItem[];
  webEnabled: boolean;
  onToggleWeb: () => void;
  researchMode: boolean;
  onToggleResearchMode: () => void;
  incognito: boolean;
  onToggleIncognito: () => void;
}

export const PlusMenu: React.FC<PlusMenuProps> = ({
  onAttachFiles,
  onCaptureScreen,
  onOpenProjects,
  onInsertSkillPrompt,
  skills,
  webEnabled,
  onToggleWeb,
  researchMode,
  onToggleResearchMode,
  incognito,
  onToggleIncognito,
}) => {
  const [open, setOpen] = useState(false);
  const [showSkills, setShowSkills] = useState(false);
  const enabledSkills = skills.filter((s) => s.enabled);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          setShowSkills(false);
        }}
        aria-label="Add files, web search, or skills"
        className="flex h-7 w-7 items-center justify-center rounded-lg text-claude-textMuted transition hover:bg-claude-surfaceHover hover:text-claude-text"
      >
        <Plus className="h-4 w-4" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute bottom-full left-0 z-50 mb-2 w-60 overflow-hidden rounded-xl border border-claude-borderStrong bg-claude-sidebar p-1.5 text-xs shadow-xl">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onAttachFiles();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-claude-textSecondary transition hover:bg-claude-surfaceHover hover:text-claude-text"
            >
              <Paperclip className="h-3.5 w-3.5 text-claude-textMuted" />
              <span>Add files or photos</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onCaptureScreen();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-claude-textSecondary transition hover:bg-claude-surfaceHover hover:text-claude-text"
            >
              <Camera className="h-3.5 w-3.5 text-claude-textMuted" />
              <span>Take screenshot</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenProjects();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-claude-textSecondary transition hover:bg-claude-surfaceHover hover:text-claude-text"
            >
              <FolderKanban className="h-3.5 w-3.5 text-claude-textMuted" />
              <span>Add to project</span>
            </button>

            <div className="my-1 border-t border-claude-border" />

            <button
              type="button"
              onClick={() => {
                onToggleWeb();
                setOpen(false);
              }}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-claude-textSecondary transition hover:bg-claude-surfaceHover hover:text-claude-text"
            >
              <span className="flex items-center gap-2.5">
                <Globe className={`h-3.5 w-3.5 ${webEnabled ? 'text-claude-accent' : 'text-claude-textMuted'}`} />
                <span>Web search</span>
              </span>
              {webEnabled && <Check className="h-3.5 w-3.5 text-claude-accent" />}
            </button>

            <button
              type="button"
              onClick={() => {
                onToggleResearchMode();
                setOpen(false);
              }}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-claude-textSecondary transition hover:bg-claude-surfaceHover hover:text-claude-text"
            >
              <span className="flex items-center gap-2.5">
                <Telescope className={`h-3.5 w-3.5 ${researchMode ? 'text-claude-accent' : 'text-claude-textMuted'}`} />
                <span>Deep research</span>
              </span>
              {researchMode && <Check className="h-3.5 w-3.5 text-claude-accent" />}
            </button>

            <button
              type="button"
              onClick={() => {
                onToggleIncognito();
                setOpen(false);
              }}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-claude-textSecondary transition hover:bg-claude-surfaceHover hover:text-claude-text"
            >
              <span className="flex items-center gap-2.5">
                <EyeOff className={`h-3.5 w-3.5 ${incognito ? 'text-claude-accent' : 'text-claude-textMuted'}`} />
                <span>Incognito chat</span>
              </span>
              {incognito && <Check className="h-3.5 w-3.5 text-claude-accent" />}
            </button>

            {enabledSkills.length > 0 && (
              <>
                <div className="my-1 border-t border-claude-border" />
                <button
                  type="button"
                  onClick={() => setShowSkills((v) => !v)}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-claude-textSecondary transition hover:bg-claude-surfaceHover hover:text-claude-text"
                >
                  <span className="flex items-center gap-2.5">
                    <Sparkles className="h-3.5 w-3.5 text-claude-accent" />
                    <span>Use skill</span>
                  </span>
                  <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showSkills ? 'rotate-180' : ''}`} />
                </button>
                {showSkills && (
                  <div className="mt-1 max-h-36 space-y-0.5 overflow-y-auto pl-2">
                    {enabledSkills.map((sk) => (
                      <button
                        key={sk.name}
                        type="button"
                        onClick={() => {
                          onInsertSkillPrompt(sk.name);
                          setOpen(false);
                        }}
                        className="block w-full truncate rounded-md px-2 py-1 text-left font-mono text-[11px] text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text"
                      >
                        /{sk.name}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
};

interface ToolsPopoverProps {
  agentMode: AgentMode;
  onSelectAgentMode: (m: AgentMode) => void;
  mcpServers: McpServerConfig[];
  onToggleMcpServer: (name: string, disabled: boolean) => void;
  onOpenMcpModal: () => void;
}

export const ToolsPopover: React.FC<ToolsPopoverProps> = ({
  agentMode,
  onSelectAgentMode,
  mcpServers,
  onToggleMcpServer,
  onOpenMcpModal,
}) => {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Tools and connectors"
        className={`flex h-7 items-center gap-1 rounded-lg px-2 text-xs transition ${
          agentMode !== 'chat'
            ? 'bg-claude-accentSoft text-claude-accent'
            : 'text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text'
        }`}
      >
        <SlidersHorizontal className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">
          {agentMode === 'chat' ? 'Chat' : agentMode === 'harness-ask' ? 'Harness' : 'Auto'}
        </span>
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute bottom-full left-0 z-50 mb-2 w-72 overflow-hidden rounded-xl border border-claude-borderStrong bg-claude-sidebar p-2.5 text-xs shadow-xl">
            <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-claude-textMuted">
              Execution Mode
            </div>
            <div className="space-y-1">
              {[
                { id: 'chat' as const, label: 'Chat Only', desc: 'Pure conversation & artifacts', icon: MessageSquare },
                { id: 'harness-ask' as const, label: 'Harness (Ask)', desc: 'Approve edits & commands', icon: ShieldCheck },
                { id: 'harness-auto' as const, label: 'Harness (Auto)', desc: 'Auto-run inside workspace', icon: Terminal },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = agentMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onSelectAgentMode(opt.id);
                      setOpen(false);
                    }}
                    className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition ${
                      active
                        ? 'bg-claude-accentSoft text-claude-accent'
                        : 'text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text'
                    }`}
                  >
                    <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="font-medium">{opt.label}</div>
                      <div className="text-[10px] opacity-80">{opt.desc}</div>
                    </div>
                    {active && <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>

            <div className="my-2 border-t border-claude-border" />
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-claude-textMuted">
                MCP Connectors
              </span>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenMcpModal();
                }}
                className="text-[11px] font-medium text-claude-accent hover:underline"
              >
                Manage Hub
              </button>
            </div>
            <div className="max-h-36 space-y-1 overflow-y-auto">
              {mcpServers.length === 0 ? (
                <div className="px-2 py-1.5 text-[11px] text-claude-textMuted">No MCP servers configured</div>
              ) : (
                mcpServers.map((srv) => (
                  <div
                    key={srv.name}
                    className="flex items-center justify-between rounded-lg px-2 py-1.5 hover:bg-claude-surfaceHover"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Plug className="h-3 w-3 shrink-0 text-claude-accent" />
                      <span className="truncate text-claude-text">{srv.name}</span>
                    </div>
                    <input
                      type="checkbox"
                      aria-label={`Enable ${srv.name}`}
                      checked={!srv.disabled}
                      onChange={(e) => onToggleMcpServer(srv.name, !e.target.checked)}
                      className="accent-claude-accent"
                    />
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

interface StylePickerProps {
  styles: StyleItem[];
  activeStyleId: string;
  onSelectStyle: (styleId: string) => void;
  onManageStyles: () => void;
}

export const StylePicker: React.FC<StylePickerProps> = ({
  styles,
  activeStyleId,
  onSelectStyle,
  onManageStyles,
}) => {
  const [open, setOpen] = useState(false);
  const current = styles.find((s) => s.id === activeStyleId) || styles[0];

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Choose response style"
        className="flex h-7 items-center gap-1 rounded-lg px-2 text-xs text-claude-textSecondary transition hover:bg-claude-surfaceHover hover:text-claude-text"
      >
        <Paintbrush className="h-3.5 w-3.5 text-claude-textMuted" />
        <span className="max-w-[90px] truncate">{current?.name || 'Normal'}</span>
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute bottom-full left-0 z-50 mb-2 w-56 overflow-hidden rounded-xl border border-claude-borderStrong bg-claude-sidebar p-1.5 text-xs shadow-xl">
            <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-claude-textMuted">
              Response Style
            </div>
            {styles.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  onSelectStyle(st.id);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition ${
                  st.id === activeStyleId
                    ? 'bg-claude-accentSoft font-medium text-claude-accent'
                    : 'text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text'
                }`}
              >
                <span className="truncate">{st.name}</span>
                {st.id === activeStyleId && <Check className="h-3.5 w-3.5 shrink-0" />}
              </button>
            ))}
            <div className="my-1 border-t border-claude-border" />
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onManageStyles();
              }}
              className="w-full rounded-lg px-2.5 py-1.5 text-left text-[11px] font-medium text-claude-accent hover:bg-claude-surfaceHover"
            >
              Create &amp; edit styles...
            </button>
          </div>
        </>
      )}
    </div>
  );
};

interface ThinkingControlProps {
  visible: boolean;
  level: ThinkingLevel;
  onChange: (level: ThinkingLevel) => void;
}

export const ThinkingControl: React.FC<ThinkingControlProps> = ({
  visible,
  level,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  if (!visible) return null;

  const isOn = level !== 'off';

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Configure extended thinking"
        className={`flex h-7 items-center gap-1 rounded-lg px-2 text-xs transition ${
          isOn
            ? 'bg-claude-accentSoft text-claude-accent'
            : 'text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text'
        }`}
      >
        <Brain className="h-3.5 w-3.5" />
        <span className="hidden sm:inline capitalize">{isOn ? level : 'Off'}</span>
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute bottom-full right-0 z-50 mb-2 w-44 overflow-hidden rounded-xl border border-claude-borderStrong bg-claude-sidebar p-1.5 text-xs shadow-xl">
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-claude-textMuted">
              Extended Thinking
            </div>
            {(['off', 'low', 'med', 'high'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => {
                  onChange(lvl);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left capitalize transition ${
                  level === lvl
                    ? 'bg-claude-accentSoft font-medium text-claude-accent'
                    : 'text-claude-textSecondary hover:bg-claude-surfaceHover hover:text-claude-text'
                }`}
              >
                <span>{lvl === 'off' ? 'Off' : `On (${lvl})`}</span>
                {level === lvl && <Check className="h-3.5 w-3.5" />}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
