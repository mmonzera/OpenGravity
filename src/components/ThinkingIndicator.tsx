import React from 'react';
import { Sparkles } from 'lucide-react';

export const ThinkingIndicator: React.FC<{ label?: string }> = ({ label = 'Thinking' }) => (
  <div className="inline-flex items-center gap-2 py-1 text-xs text-claude-textMuted">
    <Sparkles className="h-3.5 w-3.5 animate-pulse text-claude-accent" />
    <span>{label}...</span>
  </div>
);
