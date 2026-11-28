import React, { useState } from 'react';
import { ChevronDown, ChevronRight, ExternalLink, Globe } from 'lucide-react';
import { WebCitation } from '../types';

interface SourcesPanelProps {
  citations: WebCitation[];
}

export const SourcesPanel: React.FC<SourcesPanelProps> = ({ citations }) => {
  const [open, setOpen] = useState(false);

  if (!citations || citations.length === 0) return null;

  return (
    <div className="my-2 overflow-hidden rounded-xl border border-claude-border bg-claude-surface/60">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Toggle web sources"
        className="flex w-full items-center justify-between px-3 py-2 text-left text-xs text-claude-textSecondary transition hover:bg-claude-surfaceHover"
      >
        <span className="flex items-center gap-2 font-medium">
          <Globe className="h-3.5 w-3.5 text-claude-accent" />
          Sources ({citations.length})
        </span>
        {open ? (
          <ChevronDown className="h-3.5 w-3.5 text-claude-textMuted" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 text-claude-textMuted" />
        )}
      </button>

      {open && (
        <div className="divide-y divide-claude-border border-t border-claude-border">
          {citations.map((c) => (
            <a
              key={`${c.index}-${c.url}`}
              href={c.url}
              target="_blank"
              rel="noreferrer"
              className="flex items-start justify-between gap-3 px-3 py-2 text-xs transition hover:bg-claude-surfaceHover"
            >
              <div className="flex min-w-0 items-start gap-2">
                <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-claude-accentSoft text-[10px] font-semibold text-claude-accent">
                  {c.index}
                </span>
                <div className="min-w-0">
                  <div className="truncate font-medium text-claude-text">{c.title}</div>
                  <div className="truncate text-[11px] text-claude-textMuted">{c.domain}</div>
                </div>
              </div>
              <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-claude-textMuted" />
            </a>
          ))}
        </div>
      )}
    </div>
  );
};
