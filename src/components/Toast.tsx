import React from 'react';
import { X, Brain, CheckCircle2, AlertCircle, Info } from 'lucide-react';

export interface ToastItem {
  id: string;
  kind: 'info' | 'success' | 'error' | 'memory';
  title: string;
  description?: string;
  memoryCandidate?: {
    text: string;
    scope: 'global' | 'project';
    projectId?: string;
    convId?: string;
  };
}

interface ToastProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
  onSaveMemory?: (toast: ToastItem) => void;
}

export const ToastContainer: React.FC<ToastProps> = ({
  toasts,
  onDismiss,
  onSaveMemory,
}) => {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto rounded-xl border border-claude-borderStrong bg-claude-surface p-3.5 shadow-lg transition duration-150 ease-out"
        >
          <div className="flex items-start gap-2.5">
            {t.kind === 'memory' ? (
              <Brain className="mt-0.5 h-4 w-4 shrink-0 text-claude-accent" />
            ) : t.kind === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            ) : t.kind === 'error' ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            ) : (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-claude-accent" />
            )}
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-claude-text">{t.title}</div>
              {t.description && (
                <div className="mt-1 text-xs leading-relaxed text-claude-textSecondary">
                  {t.description}
                </div>
              )}
              {t.kind === 'memory' && t.memoryCandidate && onSaveMemory && (
                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSaveMemory(t)}
                    className="rounded-lg bg-claude-accent px-2.5 py-1 text-[11px] font-medium text-white hover:bg-claude-accentHover"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => onDismiss(t.id)}
                    className="rounded-lg border border-claude-border px-2.5 py-1 text-[11px] text-claude-textSecondary hover:bg-claude-surfaceHover"
                  >
                    Skip
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss notification"
              className="rounded-md p-1 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
};
