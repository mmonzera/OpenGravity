import React, { useEffect, useState } from 'react';
import { Sparkles, Send, Camera, ArrowUpRight, X } from 'lucide-react';
import { marked } from 'marked';
import { ModelOption, StreamEvent } from '../types';

export const SpotlightWindow: React.FC = () => {
  const [prompt, setPrompt] = useState('');
  const [reply, setReply] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [screenshot, setScreenshot] = useState<string | null>(null);
  const [models, setModels] = useState<ModelOption[]>([]);
  const [model, setModel] = useState('opencode-go/gemini-4-argon');
  const convId = 'spotlight-quick-session';

  useEffect(() => {
    window.openGravity.getInitialState().then((st) => {
      if (st?.settings?.defaultModel) setModel(st.settings.defaultModel);
    });
    window.openGravity.listModels().then((list) => {
      if (Array.isArray(list)) setModels(list);
    });

    const unsub = window.openGravity.onStreamEvent((ev: StreamEvent) => {
      if (ev.conversationId !== convId) return;
      if (ev.type === 'text-delta' && ev.delta) {
        setReply((prev) => prev + ev.delta);
      } else if (ev.type === 'done') {
        setIsStreaming(false);
      } else if (ev.type === 'error') {
        setReply((prev) => prev + `\n\nError: ${ev.error}`);
        setIsStreaming(false);
      }
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        window.openGravity.toggleSpotlight();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      unsub();
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const handleSend = () => {
    if (!prompt.trim() || isStreaming) return;
    setReply('');
    setIsStreaming(true);
    window.openGravity.sendMessage({
      conversationId: convId,
      messageId: `spot-${Date.now()}`,
      model,
      agentMode: 'chat',
      messages: [
        {
          role: 'user',
          content: prompt,
          attachments: screenshot
            ? [{ name: 'screen.png', mimeType: 'image/png', dataUrl: screenshot }]
            : [],
        },
      ],
    });
  };

  const handleScreenshot = async () => {
    const img = await window.openGravity.captureScreenshot();
    if (img) setScreenshot(img);
  };

  const handleOpenInMain = () => {
    window.openGravity.openMainWithPrompt(prompt, screenshot || undefined);
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden rounded-2xl border border-claude-borderStrong bg-claude-sidebar/95 text-claude-text shadow-2xl backdrop-blur-xl">
      {/* Top Drag Bar */}
      <div className="drag-region flex items-center justify-between border-b border-claude-border px-4 py-2.5">
        <div className="no-drag flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-claude-accent text-white">
            <Sparkles className="h-3.5 w-3.5" />
          </div>
          <span className="font-serif text-sm font-medium">OpenGravity Quick Launcher</span>
        </div>
        <div className="no-drag flex items-center gap-2">
          <select
            value={model}
            onChange={(e) => setModel(e.target.value)}
            className="rounded-lg border border-claude-border bg-claude-surface px-2 py-1 text-[11px] text-claude-textSecondary"
          >
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleOpenInMain}
            className="inline-flex items-center gap-1 rounded-lg border border-claude-border px-2 py-1 text-[11px] text-claude-textSecondary hover:bg-claude-surfaceHover"
          >
            Open Main <ArrowUpRight className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Input Row */}
      <div className="flex items-center gap-2 border-b border-claude-border px-4 py-2.5">
        <input
          autoFocus
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleSend();
          }}
          placeholder="Ask OpenCode Go anything..."
          className="flex-1 bg-transparent text-sm text-claude-text placeholder:text-claude-textMuted focus:outline-none"
        />
        <button
          type="button"
          onClick={handleScreenshot}
          title="Attach screen capture"
          className="rounded-lg p-1.5 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
        >
          <Camera className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={handleSend}
          disabled={isStreaming || !prompt.trim()}
          className="flex h-8 w-8 items-center justify-center rounded-lg bg-claude-accent text-white hover:bg-claude-accentHover disabled:opacity-40"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </div>

      {screenshot && (
        <div className="flex items-center gap-2 border-b border-claude-border bg-black/20 px-4 py-1.5 text-xs">
          <img src={screenshot} alt="capture" className="h-8 rounded border border-claude-border" />
          <span className="text-claude-textSecondary">Screen snapshot attached</span>
          <button
            type="button"
            onClick={() => setScreenshot(null)}
            className="ml-auto text-claude-textMuted hover:text-claude-text"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Quick Answer Area */}
      <div className="flex-1 overflow-y-auto px-4 py-3">
        {reply ? (
          <div
            className="claude-prose"
            dangerouslySetInnerHTML={{ __html: marked.parse(reply) as string }}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-claude-textMuted">
            Press Enter to ask • Esc or click outside to hide
          </div>
        )}
      </div>
    </div>
  );
};
