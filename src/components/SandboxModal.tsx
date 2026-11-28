import React, { useEffect, useState } from 'react';
import {
  X,
  Play,
  TerminalSquare,
  CheckCircle2,
  AlertCircle,
  ArrowUpRight,
  Loader2,
} from 'lucide-react';
import { SandboxResult } from '../types';

interface SandboxModalProps {
  initialLanguage?: 'javascript' | 'python';
  initialCode?: string;
  onInsertResultToChat: (text: string) => void;
  onClose: () => void;
}

const DEFAULT_SNIPPETS: Record<'javascript' | 'python', string> = {
  javascript: `// Isolated Node Sandbox (no access to API keys or secrets)\nconst data = [12, 19, 7, 25, 16];\nconst avg = data.reduce((a, b) => a + b, 0) / data.length;\nconsole.log('Node version:', process.version);\nconsole.log(JSON.stringify({ count: data.length, avg }, null, 2));\n`,
  python: `# Isolated Python 3 Sandbox\nimport math, sys\nprint("Python:", sys.version.split()[0])\nvalues = [2**i for i in range(1, 7)]\nprint("Squares & roots:", [(v, round(math.sqrt(v), 2)) for v in values])\n`,
};

export const SandboxModal: React.FC<SandboxModalProps> = ({
  initialLanguage = 'javascript',
  initialCode,
  onInsertResultToChat,
  onClose,
}) => {
  const [language, setLanguage] = useState<'javascript' | 'python'>(initialLanguage);
  const [code, setCode] = useState(initialCode || DEFAULT_SNIPPETS[initialLanguage]);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<SandboxResult | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleRun = async () => {
    if (!code.trim() || running) return;
    setRunning(true);
    try {
      const res = await window.openGravity.sandboxRun({ language, code, timeoutMs: 15000 });
      setResult(res);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Code Execution Sandbox"
        className="flex h-[84vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-claude-borderStrong bg-claude-sidebar shadow-2xl"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-claude-border px-5 py-3">
          <div className="flex items-center gap-3">
            <TerminalSquare className="h-4 w-4 text-claude-accent" />
            <span className="font-serif text-lg font-medium text-claude-text">
              Code Execution Sandbox
            </span>
            <div className="flex rounded-xl border border-claude-border bg-claude-bg/50 p-0.5 text-xs">
              {(['javascript', 'python'] as const).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => {
                    setLanguage(lang);
                    if (!initialCode && (code === DEFAULT_SNIPPETS.javascript || code === DEFAULT_SNIPPETS.python)) {
                      setCode(DEFAULT_SNIPPETS[lang]);
                    }
                  }}
                  className={`rounded-lg px-3 py-1 font-medium capitalize transition ${
                    language === lang
                      ? 'bg-claude-surface text-claude-text'
                      : 'text-claude-textMuted hover:text-claude-text'
                  }`}
                >
                  {lang === 'javascript' ? 'JavaScript (Node)' : 'Python 3'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {result && (
              <button
                type="button"
                onClick={() => {
                  const summary = [
                    `Sandbox result (${result.language}, exit ${result.exitCode}, ${result.durationMs}ms):`,
                    result.stdout ? `\`\`\`\n${result.stdout.trim()}\n\`\`\`` : '',
                    result.stderr ? `Stderr:\n\`\`\`\n${result.stderr.trim()}\n\`\`\`` : '',
                  ]
                    .filter(Boolean)
                    .join('\n\n');
                  onInsertResultToChat(summary);
                  onClose();
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-claude-border px-2.5 py-1.5 text-xs text-claude-accent hover:bg-claude-surfaceHover"
              >
                <ArrowUpRight className="h-3.5 w-3.5" />
                Send Output to Chat
              </button>
            )}
            <button
              type="button"
              disabled={running || !code.trim()}
              onClick={handleRun}
              className="inline-flex items-center gap-1.5 rounded-lg bg-claude-accent px-3.5 py-1.5 text-xs font-medium text-white hover:bg-claude-accentHover disabled:opacity-50"
            >
              {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
              {running ? 'Running...' : 'Run (Ctrl+Enter)'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close sandbox modal"
              className="rounded-lg p-1.5 text-claude-textMuted hover:bg-claude-surfaceHover hover:text-claude-text"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-claude-border lg:grid-cols-2 lg:divide-x lg:divide-y-0">
          {/* Code Editor */}
          <div className="flex min-h-0 flex-col bg-claude-code">
            <div className="border-b border-claude-border px-4 py-1.5 text-[11px] text-claude-textMuted">
              Isolated temp directory • Sanitized env • 15s timeout
            </div>
            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  handleRun();
                }
              }}
              spellCheck={false}
              className="flex-1 resize-none bg-transparent p-4 font-mono text-xs leading-relaxed text-claude-text focus:outline-none"
            />
          </div>

          {/* Output Console */}
          <div className="flex min-h-0 flex-col bg-claude-bg p-4 text-xs">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-claude-textMuted">
                Execution Output
              </span>
              {result && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] ${
                    result.success
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'bg-red-500/15 text-red-400'
                  }`}
                >
                  {result.success ? <CheckCircle2 className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
                  exit {result.exitCode ?? '?'} • {result.durationMs}ms
                </span>
              )}
            </div>

            {!result ? (
              <div className="flex flex-1 items-center justify-center rounded-xl border border-claude-border bg-claude-surface/40 p-6 text-center text-claude-textMuted">
                Click Run (or press Ctrl+Enter) to execute code safely in an isolated sandbox.
              </div>
            ) : (
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto">
                {result.stdout && (
                  <pre className="whitespace-pre-wrap rounded-xl border border-claude-border bg-claude-surface p-3 font-mono text-[11px] text-claude-text">
                    {result.stdout}
                  </pre>
                )}
                {result.stderr && (
                  <pre className="whitespace-pre-wrap rounded-xl border border-red-500/30 bg-red-500/10 p-3 font-mono text-[11px] text-red-300">
                    {result.stderr}
                  </pre>
                )}
                {!result.stdout && !result.stderr && (
                  <div className="rounded-xl border border-claude-border bg-claude-surface p-3 text-claude-textMuted">
                    (Process exited with no output)
                  </div>
                )}
                {result.images?.map((img) => (
                  <div key={img.name} className="space-y-1 rounded-xl border border-claude-border bg-claude-surface p-2">
                    <div className="font-mono text-[10px] text-claude-textMuted">{img.name}</div>
                    <img src={img.dataUrl} alt={img.name} className="max-h-64 rounded-lg object-contain" />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
