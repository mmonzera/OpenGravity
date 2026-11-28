import { ChatMessage, ToolCallItem } from '../types';

export type ToolCategory =
  | 'read'
  | 'edit'
  | 'command'
  | 'search'
  | 'web'
  | 'mcp'
  | 'sandbox'
  | 'browser'
  | 'skill'
  | 'subagent'
  | 'task'
  | 'other';

export interface ToolDescription {
  category: ToolCategory;
  verb: string;
  target: string;
  detail?: string;
  diffStats: { added: number; removed: number } | null;
}

export interface ToolGroupSummary {
  total: number;
  runningCount: number;
  pendingApprovalCount: number;
  errorCount: number;
  summaryParts: string[];
  summaryText: string;
  totalAdded: number;
  totalRemoved: number;
  totalDurationMs: number;
}

export interface LiveFocusInfo {
  phase: 'approval' | 'tool' | 'artifact' | 'thinking' | 'writing' | 'booting';
  text: string;
}

function shortPath(raw: any): string {
  if (!raw) return '';
  const clean = String(raw).replace(/\\/g, '/').trim();
  const parts = clean.split('/').filter(Boolean);
  if (parts.length <= 2) return clean;
  return `${parts[parts.length - 2]}/${parts[parts.length - 1]}`;
}

function extractDomain(rawUrl: any): string {
  try {
    return new URL(String(rawUrl)).hostname.replace(/^www\./, '');
  } catch {
    return String(rawUrl || '').slice(0, 48);
  }
}

function countLines(text: string | undefined): number {
  if (!text) return 0;
  return text.split(/\r?\n/).length;
}

function computeDiffStats(tc: ToolCallItem): { added: number; removed: number } | null {
  if (tc.diff && (tc.diff.before !== undefined || tc.diff.after !== undefined)) {
    const beforeLines = (tc.diff.before || '').split(/\r?\n/);
    const afterLines = (tc.diff.after || '').split(/\r?\n/);
    if (!tc.diff.before) {
      return { added: afterLines.filter((l) => l.length > 0).length || 1, removed: 0 };
    }
    const beforeSet = new Set(beforeLines);
    const afterSet = new Set(afterLines);
    let added = 0;
    let removed = 0;
    for (const l of afterLines) {
      if (!beforeSet.has(l)) added++;
    }
    for (const l of beforeLines) {
      if (!afterSet.has(l)) removed++;
    }
    if (added === 0 && removed === 0) {
      return { added: Math.max(0, afterLines.length - beforeLines.length), removed: 0 };
    }
    return { added, removed };
  }

  const args = tc.args || {};
  const lower = (tc.name || '').toLowerCase();
  if ((lower === 'edit_file' || lower === 'edit') && (args.target || args.oldString || args.replacement || args.newString)) {
    const oldTxt = String(args.target || args.oldString || '');
    const newTxt = String(args.replacement || args.newString || '');
    return {
      added: countLines(newTxt),
      removed: countLines(oldTxt),
    };
  }
  if ((lower === 'write_file' || lower === 'write') && typeof args.content === 'string') {
    return { added: countLines(args.content), removed: 0 };
  }
  return null;
}

export function describeToolCall(tc: ToolCallItem): ToolDescription {
  const args = tc.args || {};
  const name = tc.name || 'tool';
  const lower = name.toLowerCase();
  const isActive = tc.status === 'running' || tc.status === 'pending-approval';
  const diffStats = computeDiffStats(tc);

  if (lower === 'read_file' || lower === 'read') {
    const start = args.startLine ?? args.offset;
    const end = args.endLine ?? (start && args.limit ? Number(start) + Number(args.limit) : undefined);
    return {
      category: 'read',
      verb: isActive ? 'Reading' : 'Read',
      target: shortPath(args.path || args.filePath),
      detail: start ? `L${start}${end ? `–${end}` : ''}` : undefined,
      diffStats: null,
    };
  }

  if (lower === 'edit_file' || lower === 'edit') {
    return {
      category: 'edit',
      verb: isActive ? 'Editing' : 'Edited',
      target: shortPath(args.path || args.filePath),
      diffStats,
    };
  }

  if (lower === 'write_file' || lower === 'write') {
    return {
      category: 'edit',
      verb: isActive ? 'Writing' : 'Wrote',
      target: shortPath(args.path || args.filePath),
      diffStats,
    };
  }

  if (lower === 'list_directory' || lower === 'list') {
    return {
      category: 'read',
      verb: isActive ? 'Listing' : 'Listed',
      target: shortPath(args.path || '.') || '.',
      diffStats: null,
    };
  }

  if (lower === 'search_files' || lower === 'grep' || lower === 'glob') {
    const pat = String(args.query || args.pattern || '').slice(0, 42);
    return {
      category: 'search',
      verb: isActive ? 'Searching' : 'Searched',
      target: pat ? `"${pat}"` : shortPath(args.path || '.'),
      diffStats: null,
    };
  }

  if (lower === 'execute_command' || lower === 'bash') {
    const cmd = String(args.command || '').trim().split(/\r?\n/)[0].slice(0, 56);
    return {
      category: 'command',
      verb: isActive ? 'Running' : 'Ran',
      target: cmd || 'shell command',
      diffStats: null,
    };
  }

  if (lower === 'web_search' || lower === 'websearch') {
    return {
      category: 'web',
      verb: isActive ? 'Searching web for' : 'Searched web for',
      target: String(args.query || '').slice(0, 52),
      diffStats: null,
    };
  }

  if (lower === 'web_fetch' || lower === 'webfetch') {
    return {
      category: 'web',
      verb: isActive ? 'Fetching' : 'Fetched',
      target: extractDomain(args.url),
      diffStats: null,
    };
  }

  if (lower === 'run_code') {
    return {
      category: 'sandbox',
      verb: isActive ? 'Executing' : 'Executed',
      target: args.language === 'python' ? 'Python sandbox' : 'JavaScript sandbox',
      diffStats: null,
    };
  }

  if (lower === 'load_skill' || lower === 'skill') {
    return {
      category: 'skill',
      verb: isActive ? 'Loading skill' : 'Loaded skill',
      target: String(args.name || ''),
      diffStats: null,
    };
  }

  if (lower === 'manage_tasks' || lower.includes('todo')) {
    const count = Array.isArray(args.tasks) ? args.tasks.length : Array.isArray(args.todos) ? args.todos.length : undefined;
    return {
      category: 'task',
      verb: isActive ? 'Updating plan' : 'Updated plan',
      target: count !== undefined ? `${count} steps` : 'checklist',
      diffStats: null,
    };
  }

  if (lower === 'delegate_subagent' || lower === 'task') {
    return {
      category: 'subagent',
      verb: isActive ? 'Delegating to' : 'Delegated to',
      target: String(args.role || args.subagent_type || args.description || 'subagent').slice(0, 40),
      diffStats: null,
    };
  }

  if (lower.startsWith('browser_')) {
    return {
      category: 'browser',
      verb: isActive ? 'Browsing' : 'Browsed',
      target: args.url ? extractDomain(args.url) : args.selector || lower.replace('browser_', ''),
      diffStats: null,
    };
  }

  if (lower === 'capture_screen') {
    return {
      category: 'browser',
      verb: isActive ? 'Capturing screen' : 'Captured screen',
      target: 'display',
      diffStats: null,
    };
  }

  if (tc.source === 'mcp' || lower.startsWith('mcp')) {
    if (lower === 'mcp_search_tools') {
      return {
        category: 'mcp',
        verb: isActive ? 'Discovering MCP tools' : 'Discovered MCP tools',
        target: String(args.query || args.server || 'all servers'),
        diffStats: null,
      };
    }
    if (lower === 'mcp_call_tool') {
      return {
        category: 'mcp',
        verb: isActive ? 'Calling MCP' : 'Called MCP',
        target: `${args.server || 'hub'} · ${args.tool || ''}`.trim(),
        diffStats: null,
      };
    }
    const parts = name.replace(/^mcp__/, '').split('__');
    return {
      category: 'mcp',
      verb: isActive ? 'Calling MCP' : 'Called MCP',
      target: parts.length > 1 ? `${parts[0]} · ${parts.slice(1).join('__')}` : name,
      diffStats: null,
    };
  }

  return {
    category: 'other',
    verb: isActive ? 'Running' : 'Ran',
    target: name,
    diffStats,
  };
}

export function summarizeToolGroup(toolCalls: ToolCallItem[]): ToolGroupSummary {
  let runningCount = 0;
  let pendingApprovalCount = 0;
  let errorCount = 0;
  let totalAdded = 0;
  let totalRemoved = 0;
  let totalDurationMs = 0;

  const counts = {
    read: 0,
    edit: 0,
    command: 0,
    search: 0,
    web: 0,
    mcp: 0,
    sandbox: 0,
    browser: 0,
    other: 0,
  };

  for (const tc of toolCalls) {
    if (tc.status === 'running') runningCount++;
    if (tc.status === 'pending-approval') pendingApprovalCount++;
    if (tc.status === 'error') errorCount++;
    if (tc.finishedAt && tc.startedAt) {
      totalDurationMs += Math.max(0, tc.finishedAt - tc.startedAt);
    }

    const desc = describeToolCall(tc);
    if (desc.diffStats) {
      totalAdded += desc.diffStats.added;
      totalRemoved += desc.diffStats.removed;
    }

    if (desc.category === 'read') counts.read++;
    else if (desc.category === 'edit') counts.edit++;
    else if (desc.category === 'command') counts.command++;
    else if (desc.category === 'search') counts.search++;
    else if (desc.category === 'web') counts.web++;
    else if (desc.category === 'mcp') counts.mcp++;
    else if (desc.category === 'sandbox') counts.sandbox++;
    else if (desc.category === 'browser') counts.browser++;
    else counts.other++;
  }

  const parts: string[] = [];
  const plural = (n: number, s: string, p?: string) => `${n} ${n === 1 ? s : p || `${s}s`}`;
  if (counts.read) parts.push(`Read ${plural(counts.read, 'file')}`);
  if (counts.search) parts.push(`Searched ${plural(counts.search, 'query', 'queries')}`);
  if (counts.edit) parts.push(`Edited ${plural(counts.edit, 'file')}`);
  if (counts.command) parts.push(`Ran ${plural(counts.command, 'command')}`);
  if (counts.web) parts.push(`Checked ${plural(counts.web, 'web source')}`);
  if (counts.sandbox) parts.push(`Ran ${plural(counts.sandbox, 'script')}`);
  if (counts.browser) parts.push(`Browser ${plural(counts.browser, 'action')}`);
  if (counts.mcp) parts.push(`MCP ${plural(counts.mcp, 'call')}`);
  if (counts.other && parts.length === 0) parts.push(`${plural(counts.other, 'action')}`);

  return {
    total: toolCalls.length,
    runningCount,
    pendingApprovalCount,
    errorCount,
    summaryParts: parts,
    summaryText: parts.join(' · ') || `${toolCalls.length} actions`,
    totalAdded,
    totalRemoved,
    totalDurationMs,
  };
}

export function deriveLiveFocus(
  msg: ChatMessage,
  streamingArtifactTitle?: string | null
): LiveFocusInfo {
  const calls = msg.toolCalls || [];
  const pending = calls.find((c) => c.status === 'pending-approval');
  if (pending) {
    const desc = describeToolCall(pending);
    return {
      phase: 'approval',
      text: `Waiting for approval to ${desc.verb.toLowerCase()} ${desc.target || pending.name}...`,
    };
  }

  const running = [...calls].reverse().find((c) => c.status === 'running');
  if (running) {
    const desc = describeToolCall(running);
    return {
      phase: 'tool',
      text: `${desc.verb} ${desc.target || running.name}...`.trim(),
    };
  }

  if (streamingArtifactTitle) {
    return {
      phase: 'artifact',
      text: `Crafting artifact: ${streamingArtifactTitle}...`,
    };
  }

  if (msg.thinking && !msg.content.trim()) {
    return {
      phase: 'thinking',
      text: 'Thinking deeply through the problem...',
    };
  }

  if (msg.content.trim()) {
    return {
      phase: 'writing',
      text: 'Writing response...',
    };
  }

  return {
    phase: 'booting',
    text: 'Analyzing context & planning...',
  };
}
