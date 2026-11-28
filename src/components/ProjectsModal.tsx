import React, { useState } from 'react';
import { X, Plus, FolderOpen, FilePlus2, Trash2, FolderKanban } from 'lucide-react';
import { KnowledgeDoc, Project } from '../types';

interface ProjectsModalProps {
  projects: Project[];
  activeProjectId: string | null;
  onSaveProjects: (projects: Project[]) => void;
  onSelectProject: (id: string) => void;
  onClose: () => void;
}

export const ProjectsModal: React.FC<ProjectsModalProps> = ({
  projects,
  activeProjectId,
  onSaveProjects,
  onSelectProject,
  onClose,
}) => {
  const [selectedId, setSelectedId] = useState<string>(
    activeProjectId || projects[0]?.id || ''
  );

  const selected = projects.find((p) => p.id === selectedId);

  const handleCreate = () => {
    const newProj: Project = {
      id: `proj-${Date.now()}`,
      name: 'New Project',
      description: '',
      workspacePath: projects[0]?.workspacePath || '',
      customInstructions: '',
      knowledgeDocs: [],
      alwaysAllowedTools: ['read_file', 'list_directory', 'search_files'],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const next = [newProj, ...projects];
    onSaveProjects(next);
    setSelectedId(newProj.id);
  };

  const updateSelected = (patch: Partial<Project>) => {
    if (!selected) return;
    const next = projects.map((p) =>
      p.id === selected.id ? { ...p, ...patch, updatedAt: Date.now() } : p
    );
    onSaveProjects(next);
  };

  const handlePickFolder = async () => {
    const dir = await window.openGravity.pickDirectory();
    if (dir) updateSelected({ workspacePath: dir });
  };

  const handleAddKnowledgeFiles = async () => {
    if (!selected) return;
    const files = await window.openGravity.pickFiles();
    if (!files?.length) return;
    const docs: KnowledgeDoc[] = files
      .filter((f) => f.textContent)
      .map((f) => ({
        id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: f.name,
        path: f.path,
        content: f.textContent || '',
        sizeBytes: f.size,
        addedAt: Date.now(),
      }));
    updateSelected({ knowledgeDocs: [...selected.knowledgeDocs, ...docs] });
  };

  const handleDeleteProject = (id: string) => {
    const next = projects.filter((p) => p.id !== id);
    onSaveProjects(next);
    if (selectedId === id) setSelectedId(next[0]?.id || '');
  };

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[82vh] w-full max-w-4xl overflow-hidden rounded-2xl border border-claude-borderStrong bg-claude-sidebar shadow-2xl"
      >
        {/* Left Project List */}
        <div className="flex w-64 shrink-0 flex-col border-r border-claude-border bg-claude-bg/40">
          <div className="flex items-center justify-between border-b border-claude-border px-4 py-3">
            <span className="font-serif text-base font-medium text-claude-text">Projects</span>
            <button
              type="button"
              onClick={handleCreate}
              className="rounded-lg bg-claude-accent px-2.5 py-1 text-xs font-medium text-white hover:bg-claude-accentHover"
            >
              <Plus className="inline h-3.5 w-3.5" /> New
            </button>
          </div>
          <div className="flex-1 space-y-1 overflow-y-auto p-2">
            {projects.map((p) => (
              <div
                key={p.id}
                onClick={() => setSelectedId(p.id)}
                className={`group flex cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-xs transition ${
                  p.id === selectedId
                    ? 'bg-claude-accentSoft font-medium text-claude-accent'
                    : 'text-claude-textSecondary hover:bg-claude-surfaceHover'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <FolderKanban className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{p.name}</span>
                </div>
                {projects.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteProject(p.id);
                    }}
                    className="opacity-0 hover:text-red-400 group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Right Project Editor */}
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-claude-border px-5 py-3">
            <div className="text-sm font-medium text-claude-text">
              Project Knowledge & Workspace Harness
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {selected ? (
            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block truncate text-xs font-medium text-claude-textSecondary">
                    Project Name
                  </label>
                  <input
                    type="text"
                    value={selected.name}
                    onChange={(e) => updateSelected({ name: e.target.value })}
                    className="h-10 w-full rounded-xl border border-claude-border bg-claude-input px-3 text-sm text-claude-text focus:border-claude-accent focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block truncate text-xs font-medium text-claude-textSecondary">
                    Local Workspace
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={selected.workspacePath}
                      onChange={(e) => updateSelected({ workspacePath: e.target.value })}
                      placeholder="Select workspace folder..."
                      className="h-10 min-w-0 flex-1 rounded-xl border border-claude-border bg-claude-input px-3 font-mono text-xs text-claude-text focus:border-claude-accent focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handlePickFolder}
                      title="Browse workspace folder"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-claude-border bg-claude-surface text-claude-textSecondary transition hover:bg-claude-surfaceHover hover:text-claude-text"
                    >
                      <FolderOpen className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-claude-textSecondary">
                  Custom Instructions (System Prompt)
                </label>
                <textarea
                  rows={4}
                  value={selected.customInstructions}
                  onChange={(e) => updateSelected({ customInstructions: e.target.value })}
                  placeholder="Set coding conventions, persona, architecture rules..."
                  className="w-full rounded-xl border border-claude-border bg-claude-input p-3 text-xs leading-relaxed text-claude-text focus:border-claude-accent focus:outline-none"
                />
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-medium text-claude-textSecondary">
                      Project Knowledge Base ({selected.knowledgeDocs.length} files)
                    </div>
                    <div className="text-[11px] text-claude-textMuted">
                      Injected automatically into OpenCode Go context for every chat in this project.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddKnowledgeFiles}
                    className="flex items-center gap-1.5 rounded-xl border border-claude-borderStrong bg-claude-surface px-3 py-1.5 text-xs font-medium text-claude-text hover:bg-claude-surfaceHover"
                  >
                    <FilePlus2 className="h-3.5 w-3.5 text-claude-accent" />
                    Add Knowledge Files
                  </button>
                </div>

                <div className="space-y-1.5 rounded-xl border border-claude-border bg-claude-bg/50 p-3">
                  {selected.knowledgeDocs.length === 0 ? (
                    <div className="py-4 text-center text-xs text-claude-textMuted">
                      No knowledge documents attached yet.
                    </div>
                  ) : (
                    selected.knowledgeDocs.map((doc) => (
                      <div
                        key={doc.id}
                        className="flex items-center justify-between rounded-lg bg-claude-surface px-3 py-2 text-xs"
                      >
                        <div>
                          <div className="font-medium text-claude-text">{doc.name}</div>
                          <div className="text-[10px] text-claude-textMuted">
                            {(doc.sizeBytes / 1024).toFixed(1)} KB
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            updateSelected({
                              knowledgeDocs: selected.knowledgeDocs.filter((d) => d.id !== doc.id),
                            })
                          }
                          className="text-claude-textMuted hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onSelectProject(selected.id);
                    onClose();
                  }}
                  className="rounded-xl bg-claude-accent px-4 py-2 text-xs font-medium text-white hover:bg-claude-accentHover"
                >
                  Use This Project
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center text-sm text-claude-textMuted">
              Create or select a project.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
