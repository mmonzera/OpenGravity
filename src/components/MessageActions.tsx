import React, { useState } from 'react';
import { Check, Copy, Pencil, RotateCcw, Sparkles, ThumbsDown, ThumbsUp, Volume2, VolumeX } from 'lucide-react';
import { ChatMessage } from '../types';
import { SiblingBranchInfo } from '../utils/conversationTree';
import { BranchSwitcher } from './BranchSwitcher';
import { speakText, stopSpeaking } from '../utils/voice';

interface MessageActionsProps {
  message: ChatMessage;
  isLastAssistant?: boolean;
  branchInfo: SiblingBranchInfo;
  onSelectLeaf: (leafId: string) => void;
  onRetry?: () => void;
  onEdit?: () => void;
  onFeedback?: (feedback: 'up' | 'down' | null) => void;
  voiceLanguage?: string;
}

export const MessageActions: React.FC<MessageActionsProps> = ({
  message,
  isLastAssistant,
  branchInfo,
  onSelectLeaf,
  onRetry,
  onEdit,
  onFeedback,
  voiceLanguage,
}) => {
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  const handleToggleSpeak = () => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const ok = speakText(message.content || '', voiceLanguage, () => setSpeaking(false));
    if (ok) setSpeaking(true);
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(message.content || '');
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  if (message.role === 'user') {
    return (
      <div className="mt-1 flex items-center justify-end gap-1 opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-within:opacity-100">
        <BranchSwitcher info={branchInfo} onSelectLeaf={onSelectLeaf} />
        {onEdit && (
          <button
            type="button"
            onClick={onEdit}
            aria-label="Edit message"
            className="rounded-lg p-1.5 text-claude-textMuted transition hover:bg-claude-surfaceHover hover:text-claude-text"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={handleCopy}
          aria-label="Copy message"
          className="rounded-lg p-1.5 text-claude-textMuted transition hover:bg-claude-surfaceHover hover:text-claude-text"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
        </button>
      </div>
    );
  }

  return (
    <div
      className={`mt-2 flex items-center justify-between gap-2 transition-opacity duration-150 ${
        isLastAssistant || branchInfo.total > 1
          ? 'opacity-100'
          : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
      }`}
    >
      <div className="flex items-center gap-1.5">
        <Sparkles className="h-3.5 w-3.5 text-claude-accent/80" aria-hidden="true" />
        <button
          type="button"
          onClick={handleCopy}
          aria-label="Copy response"
          className="rounded-lg p-1.5 text-claude-textMuted transition hover:bg-claude-surfaceHover hover:text-claude-text"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
        </button>

        <button
          type="button"
          onClick={handleToggleSpeak}
          aria-label={speaking ? 'Stop reading aloud' : 'Read response aloud'}
          className={`rounded-lg p-1.5 transition hover:bg-claude-surfaceHover ${
            speaking ? 'text-claude-accent' : 'text-claude-textMuted hover:text-claude-text'
          }`}
        >
          {speaking ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
        </button>

        {onFeedback && (
          <>
            <button
              type="button"
              onClick={() => onFeedback(message.feedback === 'up' ? null : 'up')}
              aria-label="Good response"
              className={`rounded-lg p-1.5 transition hover:bg-claude-surfaceHover ${
                message.feedback === 'up'
                  ? 'text-emerald-400'
                  : 'text-claude-textMuted hover:text-claude-text'
              }`}
            >
              <ThumbsUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onFeedback(message.feedback === 'down' ? null : 'down')}
              aria-label="Bad response"
              className={`rounded-lg p-1.5 transition hover:bg-claude-surfaceHover ${
                message.feedback === 'down'
                  ? 'text-red-400'
                  : 'text-claude-textMuted hover:text-claude-text'
              }`}
            >
              <ThumbsDown className="h-3.5 w-3.5" />
            </button>
          </>
        )}

        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            aria-label="Retry response"
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-claude-textMuted transition hover:bg-claude-surfaceHover hover:text-claude-text"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </button>
        )}

        <BranchSwitcher info={branchInfo} onSelectLeaf={onSelectLeaf} />
      </div>
    </div>
  );
};
