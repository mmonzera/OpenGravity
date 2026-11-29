import { ChatMessage } from '../types';

export interface InteractiveQuestionOption {
  id: string;
  label: string;
  description?: string;
  recommended?: boolean;
}

export interface InteractiveQuestionItem {
  id: string;
  header?: string;
  question: string;
  multiSelect: boolean;
  options: InteractiveQuestionOption[];
}

export interface InteractiveQuestionBlock {
  id: string;
  title?: string;
  questions: InteractiveQuestionItem[];
  isStreaming: boolean;
}

export interface QuestionAnswerState {
  selectedIds: string[];
  otherSelected: boolean;
  otherText: string;
}

const REDUNDANT_OTHER_LABELS = new Set([
  'other',
  'other...',
  'lainnya',
  'lainnya...',
]);

const RECOMMENDED_MARKER_REGEX = /^\s*(?:\(recommended\)|\[recommended\])\s*|\s*(?:\(recommended\)|\[recommended\])\s*$/gi;

function parseRecommendedLabel(rawLabel: string): { label: string; recommended: boolean } {
  const hasMarker = /\(recommended\)|\[recommended\]/i.test(rawLabel);
  const cleaned = rawLabel.replace(RECOMMENDED_MARKER_REGEX, '').trim();
  return {
    label: cleaned,
    recommended: hasMarker,
  };
}

function stripJsonCodeFences(rawInner: string): string {
  const trimmed = rawInner.trim();
  const fenced = trimmed.match(/^```(?:json|jsonc)?\s*\r?\n([\s\S]*?)\r?\n```\s*$/i);
  if (fenced) {
    return fenced[1].trim();
  }
  return trimmed
    .replace(/^```(?:json|jsonc)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function tryParseJsonTolerantly(rawJson: string): unknown {
  const stripped = stripJsonCodeFences(rawJson);
  if (!stripped) return null;
  try {
    return JSON.parse(stripped);
  } catch {
    try {
      const noTrailingCommas = stripped.replace(/,\s*([}\]])/g, '$1');
      return JSON.parse(noTrailingCommas);
    } catch {
      return null;
    }
  }
}

export function normalizeQuestionsPayload(
  payload: unknown,
  blockPrefix: string
): { title?: string; questions: InteractiveQuestionItem[] } | null {
  if (!payload) return null;

  let title: string | undefined;
  let rawList: unknown[] = [];

  if (Array.isArray(payload)) {
    rawList = payload;
  } else if (typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    if (typeof obj.title === 'string' && obj.title.trim()) {
      title = obj.title.trim();
    }
    if (Array.isArray(obj.questions)) {
      rawList = obj.questions;
    } else if (typeof obj.questions === 'string') {
      const parsedQuestions = tryParseJsonTolerantly(obj.questions);
      if (Array.isArray(parsedQuestions)) {
        rawList = parsedQuestions;
      }
    }
    if (
      rawList.length === 0 &&
      typeof obj.question === 'string' &&
      (obj.options !== undefined || obj.choices !== undefined)
    ) {
      rawList = [obj];
    }
  }

  if (!rawList.length) return null;

  const questions: InteractiveQuestionItem[] = [];
  rawList.forEach((rawQ, qIdx) => {
    if (!rawQ || typeof rawQ !== 'object') return;
    const qObj = rawQ as Record<string, unknown>;
    const questionText = String(qObj.question || qObj.text || qObj.prompt || '').trim();
    if (!questionText) return;

    const multiSelect = Boolean(
      qObj.multiSelect ?? qObj.isMultiSelect ?? qObj.is_multi_select ?? qObj.multiple
    );

    let rawOptions: unknown[] = [];
    if (Array.isArray(qObj.options)) {
      rawOptions = qObj.options;
    } else if (typeof qObj.options === 'string') {
      const parsedOpts = tryParseJsonTolerantly(qObj.options);
      if (Array.isArray(parsedOpts)) rawOptions = parsedOpts;
    } else if (Array.isArray(qObj.choices)) {
      rawOptions = qObj.choices;
    } else if (typeof qObj.choices === 'string') {
      const parsedChoices = tryParseJsonTolerantly(qObj.choices);
      if (Array.isArray(parsedChoices)) rawOptions = parsedChoices;
    }

    const options: InteractiveQuestionOption[] = [];
    rawOptions.forEach((rawOpt, oIdx) => {
      if (typeof rawOpt === 'string') {
        const parsed = parseRecommendedLabel(rawOpt.trim());
        if (!parsed.label || REDUNDANT_OTHER_LABELS.has(parsed.label.toLowerCase())) {
          return;
        }
        options.push({
          id: `${blockPrefix}-q${qIdx}-o${oIdx}`,
          label: parsed.label,
          recommended: parsed.recommended || undefined,
        });
        return;
      }

      if (rawOpt && typeof rawOpt === 'object') {
        const optObj = rawOpt as Record<string, unknown>;
        const rawLabel = String(optObj.label || optObj.text || optObj.title || '').trim();
        if (!rawLabel) return;
        const parsed = parseRecommendedLabel(rawLabel);
        if (!parsed.label || REDUNDANT_OTHER_LABELS.has(parsed.label.toLowerCase())) {
          return;
        }
        const rawDesc = optObj.description ?? optObj.subtitle;
        const description =
          typeof rawDesc === 'string' && rawDesc.trim() ? rawDesc.trim() : undefined;
        const recommended = Boolean(
          optObj.recommended ?? optObj.isRecommended ?? parsed.recommended
        );

        options.push({
          id: `${blockPrefix}-q${qIdx}-o${oIdx}`,
          label: parsed.label,
          description,
          recommended: recommended || undefined,
        });
      }
    });

    if (options.length > 0) {
      const rawHeader = typeof qObj.header === 'string' ? qObj.header.trim() : '';
      questions.push({
        id:
          typeof qObj.id === 'string' && qObj.id.trim()
            ? qObj.id.trim()
            : `${blockPrefix}-q${qIdx}`,
        header: rawHeader ? rawHeader.slice(0, 32) : undefined,
        question: questionText,
        multiSelect,
        options,
      });
    }
  });

  if (!questions.length) return null;
  return { title, questions };
}

export function extractQuestionsFromText(
  rawText: string,
  messageId: string
): { cleanMarkdown: string; questionBlocks: InteractiveQuestionBlock[] } {
  const text = String(rawText || '');
  if (!/<antQuestions\b/i.test(text)) {
    return { cleanMarkdown: text, questionBlocks: [] };
  }

  const questionBlocks: InteractiveQuestionBlock[] = [];
  let idx = 0;

  const cleanMarkdown = text.replace(
    /<antQuestions(?:\s+[^>]*)?>([\s\S]*?)(?:<\/antQuestions>|$)/gi,
    (fullMatch, innerBody: string) => {
      const currentIdx = idx++;
      const blockId = `qblk-${messageId}-${currentIdx}`;
      const hasClosingTag = /<\/antQuestions>\s*$/i.test(fullMatch);

      if (!hasClosingTag) {
        questionBlocks.push({
          id: blockId,
          questions: [],
          isStreaming: true,
        });
        return `\n\n:::questions[${blockId}|streaming]:::\n\n`;
      }

      const parsedJson = tryParseJsonTolerantly(innerBody);
      const normalized = normalizeQuestionsPayload(parsedJson, blockId);
      if (!normalized || normalized.questions.length === 0) {
        return fullMatch;
      }

      questionBlocks.push({
        id: blockId,
        title: normalized.title,
        questions: normalized.questions,
        isStreaming: false,
      });
      return `\n\n:::questions[${blockId}|done]:::\n\n`;
    }
  );

  return { cleanMarkdown, questionBlocks };
}

export function extractQuestionsFromToolCalls(
  toolCalls: ChatMessage['toolCalls'],
  messageId: string
): InteractiveQuestionBlock[] {
  if (!toolCalls || toolCalls.length === 0) return [];

  const blocks: InteractiveQuestionBlock[] = [];
  for (const tc of toolCalls) {
    const rawName = String(tc.name || '').trim();
    if (!/^<?antquestions\b|^ask_question$|^question$/i.test(rawName)) {
      continue;
    }

    if (/<antQuestions\b/i.test(rawName)) {
      const parsed = extractQuestionsFromText(rawName, `${messageId}-${tc.id}`);
      if (parsed.questionBlocks.length > 0) {
        blocks.push(...parsed.questionBlocks);
        continue;
      }
    }

    const blockId = `qblk-tool-${messageId}-${tc.id}`;
    const normalized = normalizeQuestionsPayload(tc.args, blockId);
    if (normalized && normalized.questions.length > 0) {
      blocks.push({
        id: blockId,
        title: normalized.title,
        questions: normalized.questions,
        isStreaming: false,
      });
    }
  }

  return blocks;
}

export function getQuestionAnswerStrings(
  question: InteractiveQuestionItem,
  answerState?: QuestionAnswerState
): string[] {
  if (!answerState) return [];
  const chosen: string[] = [];
  for (const id of answerState.selectedIds) {
    const opt = question.options.find((o) => o.id === id);
    if (opt) chosen.push(opt.label);
  }
  if (answerState.otherSelected && answerState.otherText.trim()) {
    chosen.push(answerState.otherText.trim());
  }
  return chosen;
}

export function formatSubmittedAnswers(
  questions: InteractiveQuestionItem[],
  answers: Record<string, QuestionAnswerState>
): string {
  const answeredItems = questions
    .map((q) => ({
      question: q.question,
      values: getQuestionAnswerStrings(q, answers[q.id]),
    }))
    .filter((item) => item.values.length > 0);

  if (answeredItems.length === 0) return '';

  if (questions.length === 1 && answeredItems.length === 1) {
    return `Q: ${answeredItems[0].question}\nA: ${answeredItems[0].values.join(', ')}`;
  }

  return answeredItems
    .map((item, index) => `${index + 1}. ${item.question}\n   → ${item.values.join(', ')}`)
    .join('\n\n');
}
