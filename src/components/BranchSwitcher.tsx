import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { SiblingBranchInfo } from '../utils/conversationTree';

interface BranchSwitcherProps {
  info: SiblingBranchInfo;
  onSelectLeaf: (leafId: string) => void;
}

export const BranchSwitcher: React.FC<BranchSwitcherProps> = ({ info, onSelectLeaf }) => {
  if (info.total <= 1) return null;

  return (
    <div className="inline-flex items-center gap-0.5 rounded-lg border border-claude-border bg-claude-surface/80 px-1 py-0.5 text-[11px] text-claude-textSecondary">
      <button
        type="button"
        disabled={!info.prevLeafId}
        onClick={() => info.prevLeafId && onSelectLeaf(info.prevLeafId)}
        aria-label="Previous response branch"
        className="rounded p-0.5 transition hover:bg-claude-surfaceHover hover:text-claude-text disabled:cursor-not-allowed disabled:opacity-30"
      >
        <ChevronLeft className="h-3.5 w-3.5" />
      </button>
      <span className="px-1 font-mono text-[10px]">
        {info.index}/{info.total}
      </span>
      <button
        type="button"
        disabled={!info.nextLeafId}
        onClick={() => info.nextLeafId && onSelectLeaf(info.nextLeafId)}
        aria-label="Next response branch"
        className="rounded p-0.5 transition hover:bg-claude-surfaceHover hover:text-claude-text disabled:cursor-not-allowed disabled:opacity-30"
      >
        <ChevronRight className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};
