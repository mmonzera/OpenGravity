import { marked } from 'marked';
import { ChatMessage, Conversation } from '../types';

/**
 * Walk from activeLeafId up through parentId pointers to produce the active linear thread.
 * Falls back cleanly to the flat array order for legacy messages without parentId.
 */
export function getActiveThread(conv: Conversation | null | undefined): ChatMessage[] {
  if (!conv || !Array.isArray(conv.messages) || conv.messages.length === 0) {
    return [];
  }

  const msgs = conv.messages;
  const hasTreeLinks = msgs.some((m) => m.parentId !== undefined);
  if (!hasTreeLinks) {
    return msgs;
  }

  const byId = new Map<string, ChatMessage>();
  for (const m of msgs) byId.set(m.id, m);

  let cursor: ChatMessage | undefined =
    (conv.activeLeafId ? byId.get(conv.activeLeafId) : undefined) || msgs[msgs.length - 1];

  const thread: ChatMessage[] = [];
  const visited = new Set<string>();
  while (cursor && !visited.has(cursor.id)) {
    visited.add(cursor.id);
    thread.push(cursor);
    cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined;
  }
  return thread.reverse();
}

export function findLatestLeafUnder(messages: ChatMessage[], nodeId: string): string {
  const childrenMap = new Map<string, ChatMessage[]>();
  for (const m of messages) {
    if (!m.parentId) continue;
    const list = childrenMap.get(m.parentId) || [];
    list.push(m);
    childrenMap.set(m.parentId, list);
  }

  let current = nodeId;
  const visited = new Set<string>([current]);
  while (true) {
    const kids = childrenMap.get(current);
    if (!kids || kids.length === 0) break;
    const latestChild = kids[kids.length - 1];
    if (visited.has(latestChild.id)) break;
    visited.add(latestChild.id);
    current = latestChild.id;
  }
  return current;
}

export interface SiblingBranchInfo {
  index: number; // 1-based
  total: number;
  prevLeafId: string | null;
  nextLeafId: string | null;
}

export function getSiblingInfo(messages: ChatMessage[], msgId: string): SiblingBranchInfo {
  const target = messages.find((m) => m.id === msgId);
  if (!target) return { index: 1, total: 1, prevLeafId: null, nextLeafId: null };

  const parentKey = target.parentId ?? null;
  const siblings = messages.filter(
    (m) => (m.parentId ?? null) === parentKey && m.role === target.role
  );

  if (siblings.length <= 1) {
    return { index: 1, total: 1, prevLeafId: null, nextLeafId: null };
  }

  const pos = siblings.findIndex((s) => s.id === msgId);
  const prevSibling = pos > 0 ? siblings[pos - 1] : null;
  const nextSibling = pos < siblings.length - 1 ? siblings[pos + 1] : null;

  return {
    index: pos + 1,
    total: siblings.length,
    prevLeafId: prevSibling ? findLatestLeafUnder(messages, prevSibling.id) : null,
    nextLeafId: nextSibling ? findLatestLeafUnder(messages, nextSibling.id) : null,
  };
}

export function exportConversationMarkdown(conv: Conversation, thread: ChatMessage[]): string {
  const lines: string[] = [
    `# ${conv.title || 'OpenGravity Conversation'}`,
    ``,
    `- **Model:** ${conv.model}`,
    `- **Date:** ${new Date(conv.createdAt).toLocaleString()}`,
    ``,
    `---`,
    ``,
  ];

  for (const m of thread) {
    const speaker = m.role === 'user' ? 'User' : 'Assistant';
    lines.push(`## ${speaker}`);
    lines.push('');
    if (m.thinking) {
      lines.push(`<details><summary>Thinking</summary>\n\n${m.thinking}\n\n</details>\n`);
    }
    lines.push(m.content || '');
    if (m.citations && m.citations.length > 0) {
      lines.push('');
      lines.push('**Sources:**');
      for (const c of m.citations) {
        lines.push(`- [${c.index}] [${c.title}](${c.url}) (${c.domain})`);
      }
    }
    lines.push('');
  }

  return lines.join('\n');
}

export function exportConversationJson(conv: Conversation, thread: ChatMessage[]): string {
  return JSON.stringify(
    {
      id: conv.id,
      title: conv.title,
      model: conv.model,
      styleId: conv.styleId,
      thinking: conv.thinking,
      createdAt: conv.createdAt,
      updatedAt: conv.updatedAt,
      activeThread: thread,
      allBranchNodes: conv.messages,
    },
    null,
    2
  );
}

export function exportConversationPdfHtml(conv: Conversation, thread: ChatMessage[]): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const titleHtml = esc(conv.title || 'OpenGravity Conversation');
  const metaHtml = `Model: ${esc(conv.model)} &bull; Exported: ${esc(new Date().toLocaleString())}`;

  const msgBlocks = thread
    .map((m) => {
      const roleClass = m.role === 'user' ? 'role user' : 'role';
      const roleLabel = m.role === 'user' ? 'User' : 'Assistant';
      const bodyHtml =
        m.role === 'user'
          ? `<div class="bubble">${esc(m.content || '').replace(/\n/g, '<br/>')}</div>`
          : `<div>${marked.parse(m.content || '')}</div>`;
      const sourcesHtml =
        m.citations && m.citations.length > 0
          ? `<div style="margin-top:8px;font-size:11px;color:#4b5563;"><strong>Sources:</strong> ${m.citations
              .map((c) => `[${c.index}] ${esc(c.title)} (${esc(c.domain)})`)
              .join(' &middot; ')}</div>`
          : '';
      return `<div class="msg"><div class="${roleClass}">${roleLabel}</div>${bodyHtml}${sourcesHtml}</div>`;
    })
    .join('\n');

  return `<h1>${titleHtml}</h1><div class="meta">${metaHtml}</div>${msgBlocks}`;
}
