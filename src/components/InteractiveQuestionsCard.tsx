import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ListChecks,
} from 'lucide-react';
import {
  formatSubmittedAnswers,
  getQuestionAnswerStrings,
  InteractiveQuestionBlock,
  InteractiveQuestionItem,
  QuestionAnswerState,
} from '../utils/questionParser';

export interface InteractiveQuestionsCardProps {
  block: InteractiveQuestionBlock;
  alreadyAnswered: boolean;
  disabled?: boolean;
  onSubmitAnswers: (formattedText: string) => void;
}

const EMPTY_ANSWER: QuestionAnswerState = {
  selectedIds: [],
  otherSelected: false,
  otherText: '',
};

export const InteractiveQuestionsCard: React.FC<InteractiveQuestionsCardProps> = ({
  block,
  alreadyAnswered,
  disabled = false,
  onSubmitAnswers,
}) => {
  const [activeIdx, setActiveIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, QuestionAnswerState>>({});
  const [submittedLocally, setSubmittedLocally] = useState(false);
  const [dismissedLocally, setDismissedLocally] = useState(false);
  const [expandedReview, setExpandedReview] = useState(false);
  const otherInputRef = useRef<HTMLInputElement | null>(null);

  const questions = block.questions;
  const safeIdx = Math.min(activeIdx, Math.max(0, questions.length - 1));
  const activeQuestion: InteractiveQuestionItem | undefined = questions[safeIdx];

  const isQuestionAnswered = (q: InteractiveQuestionItem): boolean =>
    getQuestionAnswerStrings(q, answers[q.id]).length > 0;

  const answeredCount = useMemo(
    () => questions.filter((q) => getQuestionAnswerStrings(q, answers[q.id]).length > 0).length,
    [questions, answers]
  );

  const formattedOutput = useMemo(
    () => formatSubmittedAnswers(questions, answers),
    [questions, answers]
  );

  // 1. Streaming state: partial <antQuestions> still arriving
  if (block.isStreaming) {
    return (
      <div
        data-questions-card="streaming"
        className="agy-card-sweep my-4 flex w-full max-w-[640px] items-center gap-3 rounded-2xl border border-claude-accent/35 bg-claude-surface/85 px-4 py-3 shadow-sm"
      >
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-claude-accentSoft text-claude-accent">
          <ListChecks className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <div className="agy-shimmer-text text-[13px] font-medium">
            Preparing interactive questions...
          </div>
          <div className="text-[11px] text-claude-textMuted">
            Options will appear in a moment
          </div>
        </div>
      </div>
    );
  }

  if (questions.length === 0) return null;

  // 2. Answered / read-only state (either submitted just now or later messages exist)
  if (alreadyAnswered || submittedLocally) {
    return (
      <div
        data-questions-card="answered"
        className="my-4 w-full max-w-[640px] overflow-hidden rounded-2xl border border-claude-border bg-claude-surface/60 shadow-sm"
      >
        <div className="flex items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-claude-accentSoft text-claude-accent">
              <CheckCircle2 className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-[13px] font-medium text-claude-text">
                {block.title || 'Questions answered'}
              </div>
              <div className="text-[11px] text-claude-textMuted">
                {questions.length}{' '}
                {questions.length === 1 ? 'question answered' : 'questions answered'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setExpandedReview((v) => !v)}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-claude-border px-2.5 py-1 text-xs font-medium text-claude-textSecondary transition hover:bg-claude-surfaceHover hover:text-claude-text"
          >
            <span>{expandedReview ? 'Hide' : 'View'}</span>
            {expandedReview ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {expandedReview && (
          <div className="space-y-3 border-t border-claude-border/75 bg-claude-bg/35 px-4 py-3">
            {questions.map((q, qIndex) => {
              const ansState = answers[q.id] || EMPTY_ANSWER;
              const chosenSet = new Set(ansState.selectedIds);
              const customVal =
                ansState.otherSelected && ansState.otherText.trim()
                  ? ansState.otherText.trim()
                  : '';

              return (
                <div key={q.id} className="space-y-1.5">
                  <div className="text-xs font-medium text-claude-text">
                    {questions.length > 1 ? `${qIndex + 1}. ` : ''}
                    {q.question}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {q.options.map((opt) => {
                      const picked = chosenSet.has(opt.id);
                      return (
                        <span
                          key={opt.id}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] ${
                            picked
                              ? 'border-claude-accent bg-claude-accentSoft font-medium text-claude-accent'
                              : 'border-claude-border bg-claude-surface/60 text-claude-textMuted'
                          }`}
                        >
                          {picked && <Check className="h-3 w-3" />}
                          <span>{opt.label}</span>
                        </span>
                      );
                    })}
                    {customVal && (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-claude-accent bg-claude-accentSoft px-2 py-0.5 text-[11px] font-medium text-claude-accent">
                        <Check className="h-3 w-3" />
                        <span>Other: {customVal}</span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // 3. Dismissed state
  if (dismissedLocally) {
    return (
      <div
        data-questions-card="dismissed"
        className="my-4 inline-flex items-center gap-2.5 rounded-xl border border-claude-border bg-claude-surface/60 px-3.5 py-2 text-xs text-claude-textMuted"
      >
        <ListChecks className="h-3.5 w-3.5 text-claude-accent" />
        <span>
          {questions.length} {questions.length === 1 ? 'question' : 'questions'} dismissed
        </span>
        <button
          type="button"
          onClick={() => setDismissedLocally(false)}
          className="font-medium text-claude-accent hover:underline"
        >
          Reopen
        </button>
      </div>
    );
  }

  if (!activeQuestion) return null;

  const currentAnswer = answers[activeQuestion.id] || EMPTY_ANSWER;

  const updateQuestionAnswer = (
    questionId: string,
    updater: (prev: QuestionAnswerState) => QuestionAnswerState
  ) => {
    setAnswers((prev) => {
      const existing = prev[questionId] || EMPTY_ANSWER;
      return {
        ...prev,
        [questionId]: updater(existing),
      };
    });
  };

  const handleToggleOption = (q: InteractiveQuestionItem, optionId: string) => {
    if (disabled) return;
    updateQuestionAnswer(q.id, (prev) => {
      if (q.multiSelect) {
        const exists = prev.selectedIds.includes(optionId);
        return {
          ...prev,
          selectedIds: exists
            ? prev.selectedIds.filter((id) => id !== optionId)
            : [...prev.selectedIds, optionId],
        };
      }
      return {
        ...prev,
        selectedIds: [optionId],
        otherSelected: false,
      };
    });
  };

  const handleActivateOther = (q: InteractiveQuestionItem) => {
    if (disabled) return;
    updateQuestionAnswer(q.id, (prev) => {
      if (q.multiSelect) {
        return { ...prev, otherSelected: !prev.otherSelected };
      }
      return {
        ...prev,
        selectedIds: [],
        otherSelected: true,
      };
    });
    window.requestAnimationFrame(() => {
      otherInputRef.current?.focus();
    });
  };

  const handleOtherTextChange = (q: InteractiveQuestionItem, value: string) => {
    if (disabled) return;
    updateQuestionAnswer(q.id, (prev) => {
      const hasText = value.length > 0;
      if (q.multiSelect) {
        return {
          ...prev,
          otherSelected: hasText ? true : prev.otherSelected,
          otherText: value,
        };
      }
      return {
        selectedIds: [],
        otherSelected: true,
        otherText: value,
      };
    });
  };

  const handleSubmit = () => {
    if (disabled || answeredCount === 0 || !formattedOutput.trim()) return;
    setSubmittedLocally(true);
    onSubmitAnswers(formattedOutput);
  };

  const isLastQuestion = safeIdx >= questions.length - 1;
  const showNextAsPrimary =
    questions.length > 1 && !isLastQuestion && answeredCount < questions.length;

  return (
    <div
      data-questions-card="active"
      className="my-4 w-full max-w-[640px] overflow-hidden rounded-2xl border border-claude-borderStrong bg-claude-surface/95 shadow-sm"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-claude-border/80 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-claude-accentSoft text-claude-accent">
            <ListChecks className="h-4 w-4" />
          </div>
          <span className="truncate text-[13px] font-semibold text-claude-text">
            {block.title || (questions.length > 1 ? 'Quick clarifications' : 'Quick question')}
          </span>
        </div>
        <span className="shrink-0 font-mono text-[11px] tabular-nums text-claude-textMuted">
          {answeredCount}/{questions.length} answered
        </span>
      </div>

      {/* Multi-question stepper tabs */}
      {questions.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5 px-4 pt-3">
          {questions.map((q, idx) => {
            const isActive = idx === safeIdx;
            const answered = isQuestionAnswered(q);
            return (
              <button
                key={q.id}
                type="button"
                data-question-tab={idx}
                onClick={() => setActiveIdx(idx)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition ${
                  isActive
                    ? 'border-claude-accent bg-claude-accentSoft font-medium text-claude-accent'
                    : answered
                    ? 'border-claude-borderStrong bg-claude-surfaceHover/65 text-claude-text'
                    : 'border-claude-border bg-transparent text-claude-textMuted hover:border-claude-borderStrong hover:text-claude-text'
                }`}
              >
                {answered && !isActive && (
                  <Check className="h-3 w-3 shrink-0 text-claude-accent" />
                )}
                <span className="max-w-[140px] truncate tabular-nums">
                  {q.header || `Q${idx + 1}`}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Active question + options */}
      <div className="px-4 py-3.5">
        <div className="text-[14px] font-medium leading-snug text-claude-text">
          {activeQuestion.question}
        </div>
        {activeQuestion.multiSelect && (
          <div className="mt-1 text-[11px] text-claude-textMuted">
            Select all that apply
          </div>
        )}

        <div className="mt-3 space-y-2">
          {activeQuestion.options.map((opt, optIdx) => {
            const isSelected = currentAnswer.selectedIds.includes(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                disabled={disabled}
                data-question-option={opt.id}
                aria-pressed={isSelected}
                onClick={() => handleToggleOption(activeQuestion, opt.id)}
                className={`agy-press flex w-full items-start gap-3 rounded-xl border px-3.5 py-2.5 text-left transition ${
                  isSelected
                    ? 'border-claude-accent bg-claude-accentSoft/70 ring-1 ring-claude-accent/25'
                    : 'border-claude-border bg-claude-bg/50 hover:border-claude-borderStrong hover:bg-claude-surfaceHover/70'
                } ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
              >
                <span
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center text-[11px] font-semibold transition ${
                    activeQuestion.multiSelect ? 'rounded-md' : 'rounded-full'
                  } ${
                    isSelected
                      ? 'bg-claude-accent text-white'
                      : 'border border-claude-borderStrong bg-claude-surface text-claude-textMuted'
                  }`}
                >
                  {isSelected ? <Check className="h-3 w-3 stroke-[2.5]" /> : optIdx + 1}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13px] font-medium leading-snug text-claude-text">
                      {opt.label}
                    </span>
                    {opt.recommended && (
                      <span className="rounded-full bg-claude-accentSoft px-2 py-0.5 text-[10px] font-medium text-claude-accent">
                        Recommended
                      </span>
                    )}
                  </div>
                  {opt.description && (
                    <div className="mt-0.5 text-xs leading-relaxed text-claude-textMuted">
                      {opt.description}
                    </div>
                  )}
                </div>
              </button>
            );
          })}

          {/* Built-in "Other" custom text option */}
          <div
            data-question-other-row="true"
            onClick={() => {
              if (!currentAnswer.otherSelected) {
                handleActivateOther(activeQuestion);
              } else {
                otherInputRef.current?.focus();
              }
            }}
            className={`flex w-full items-start gap-3 rounded-xl border px-3.5 py-2.5 text-left transition ${
              currentAnswer.otherSelected
                ? 'border-claude-accent bg-claude-accentSoft/70 ring-1 ring-claude-accent/25'
                : 'border-claude-border bg-claude-bg/50 hover:border-claude-borderStrong hover:bg-claude-surfaceHover/70'
            } ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
          >
            <button
              type="button"
              disabled={disabled}
              aria-label="Toggle custom Other answer"
              aria-pressed={currentAnswer.otherSelected}
              onClick={(e) => {
                e.stopPropagation();
                handleActivateOther(activeQuestion);
              }}
              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center text-[11px] font-semibold transition ${
                activeQuestion.multiSelect ? 'rounded-md' : 'rounded-full'
              } ${
                currentAnswer.otherSelected
                  ? 'bg-claude-accent text-white'
                  : 'border border-claude-borderStrong bg-claude-surface text-claude-textMuted'
              }`}
            >
              {currentAnswer.otherSelected ? (
                <Check className="h-3 w-3 stroke-[2.5]" />
              ) : (
                activeQuestion.options.length + 1
              )}
            </button>

            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-medium leading-snug text-claude-text">
                Other
              </div>
              <input
                ref={otherInputRef}
                type="text"
                disabled={disabled}
                data-question-other-input="true"
                value={currentAnswer.otherText}
                placeholder="Type your own answer..."
                onClick={(e) => e.stopPropagation()}
                onFocus={() => {
                  if (!currentAnswer.otherSelected) {
                    updateQuestionAnswer(activeQuestion.id, (prev) =>
                      activeQuestion.multiSelect
                        ? { ...prev, otherSelected: true }
                        : { selectedIds: [], otherSelected: true, otherText: prev.otherText }
                    );
                  }
                }}
                onChange={(e) => handleOtherTextChange(activeQuestion, e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (!isLastQuestion) {
                      setActiveIdx((i) => Math.min(questions.length - 1, i + 1));
                    } else if (answeredCount > 0 && !disabled) {
                      handleSubmit();
                    }
                  }
                }}
                className="mt-1.5 w-full rounded-lg border border-claude-border bg-claude-input px-2.5 py-1.5 text-xs text-claude-text placeholder:text-claude-textMuted focus:border-claude-accent focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between gap-3 border-t border-claude-border/80 bg-claude-bg/35 px-4 py-2.5">
        <div className="flex items-center gap-1.5">
          {questions.length > 1 && (
            <>
              <button
                type="button"
                disabled={safeIdx === 0}
                onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-claude-border px-2 py-1 text-xs text-claude-textSecondary transition hover:bg-claude-surfaceHover disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Prev</span>
              </button>
              <button
                type="button"
                disabled={isLastQuestion}
                onClick={() => setActiveIdx((i) => Math.min(questions.length - 1, i + 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-claude-border px-2 py-1 text-xs text-claude-textSecondary transition hover:bg-claude-surfaceHover disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setDismissedLocally(true)}
            className="rounded-lg px-2 py-1 text-xs text-claude-textMuted transition hover:bg-claude-surfaceHover hover:text-claude-text"
          >
            Dismiss
          </button>
        </div>

        <div className="flex items-center gap-2">
          {showNextAsPrimary ? (
            <>
              {answeredCount > 0 && (
                <button
                  type="button"
                  disabled={disabled}
                  data-question-submit="true"
                  onClick={handleSubmit}
                  className="rounded-xl border border-claude-border px-3 py-1.5 text-xs font-medium text-claude-textSecondary transition hover:bg-claude-surfaceHover hover:text-claude-text disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Submit ({answeredCount})
                </button>
              )}
              <button
                type="button"
                data-question-next="true"
                onClick={() => setActiveIdx((i) => Math.min(questions.length - 1, i + 1))}
                className="agy-press inline-flex items-center gap-1 rounded-xl bg-claude-accent px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-claude-accentHover"
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={disabled || answeredCount === 0}
              data-question-submit="true"
              onClick={handleSubmit}
              className="agy-press inline-flex items-center gap-1.5 rounded-xl bg-claude-accent px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-claude-accentHover disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span>Submit Answers</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
