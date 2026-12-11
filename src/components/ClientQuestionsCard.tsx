import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { ClientQuestion, PriorityLevel } from '../types';

interface ClientQuestionsCardProps {
  questions: ClientQuestion[];
  onUpdateText: (id: string, text: string) => void;
  onRemove: (id: string) => void;
}

const PRIORITY_PILL_CLASS: Record<PriorityLevel, string> = {
  High: 'clay-pill-missing',
  Medium: 'clay-pill-unclear',
  Low: 'clay-pill-low',
};

const PRIORITY_ORDER: Record<PriorityLevel, number> = {
  High: 0,
  Medium: 1,
  Low: 2,
};

interface AutoResizeQuestionInputProps {
  value: string;
  onChange: (next: string) => void;
}

const AutoResizeQuestionInput: React.FC<AutoResizeQuestionInputProps> = ({ value, onChange }) => {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  return (
    <textarea
      ref={ref}
      rows={1}
      aria-label="Client question text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="clay-input flex-1 min-w-0 px-4 py-2.5 text-sm sm:text-base font-semibold text-[#1E293B] leading-snug resize-none overflow-hidden"
    />
  );
};

export const ClientQuestionsCard: React.FC<ClientQuestionsCardProps> = ({
  questions,
  onUpdateText,
  onRemove,
}) => {
  const [copied, setCopied] = useState(false);

  const sortedQuestions = useMemo(() => {
    return [...questions].sort(
      (a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]
    );
  }, [questions]);

  const handleCopyQuestions = async () => {
    const valid = sortedQuestions.filter((q) => q.text.trim().length > 0);
    const lines = valid.map((q, index) => `${index + 1}. ${q.text.trim()}`);
    const payload = ['Hi, a few quick questions before I start:', ...lines].join('\n');

    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <article className="clay-card p-6 sm:p-8 flex flex-col gap-5 h-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-extrabold text-[#1E293B]">Questions for the client</h2>

        <button
          type="button"
          onClick={handleCopyQuestions}
          disabled={sortedQuestions.length === 0}
          className="clay-btn-secondary clay-btn-sm inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-4 h-4 text-[#065F46]" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-4 h-4" aria-hidden="true" />
              <span>Copy questions</span>
            </>
          )}
        </button>
      </div>

      {sortedQuestions.length === 0 ? (
        <div className="clay-input p-5 text-sm font-semibold text-[#475569]">
          No open questions remaining for the client.
        </div>
      ) : (
        <ul className="flex flex-col gap-3.5">
          {sortedQuestions.map((question) => (
            <li key={question.id} className="flex items-start gap-3">
              <span className={`clay-pill ${PRIORITY_PILL_CLASS[question.priority]} shrink-0 mt-1.5`}>
                {question.priority}
              </span>

              <AutoResizeQuestionInput
                value={question.text}
                onChange={(next) => onUpdateText(question.id, next)}
              />

              <button
                type="button"
                onClick={() => onRemove(question.id)}
                aria-label="Remove client question"
                className="clay-btn-icon inline-flex items-center justify-center shrink-0 mt-1 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
};
