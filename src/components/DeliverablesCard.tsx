import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Plus, X } from 'lucide-react';
import { DeliverableItem } from '../types';

interface DeliverablesCardProps {
  items: DeliverableItem[];
  onToggle: (id: string) => void;
  onUpdateText: (id: string, text: string) => void;
  onRemove: (id: string) => void;
  onAdd: () => void;
}

interface AutoResizeDeliverableInputProps {
  value: string;
  completed: boolean;
  onChange: (next: string) => void;
}

const AutoResizeDeliverableInput: React.FC<AutoResizeDeliverableInputProps> = ({
  value,
  completed,
  onChange,
}) => {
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
      aria-label="Deliverable item text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder="Enter deliverable..."
      className={`clay-input flex-1 min-w-0 px-4 py-2.5 text-sm sm:text-base font-semibold leading-snug resize-none overflow-hidden ${
        completed ? 'line-through text-[#475569]' : 'text-[#1E293B]'
      }`}
    />
  );
};

export const DeliverablesCard: React.FC<DeliverablesCardProps> = ({
  items,
  onToggle,
  onUpdateText,
  onRemove,
  onAdd,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopyChecklist = async () => {
    const formatted = items
      .filter((item) => item.text.trim().length > 0)
      .map((item) => `[${item.completed ? 'x' : ' '}] ${item.text.trim()}`)
      .join('\n');

    try {
      await navigator.clipboard.writeText(formatted);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <article className="clay-card p-6 sm:p-8 flex flex-col gap-5 h-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-extrabold text-[#1E293B]">Deliverables checklist</h2>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onAdd}
            className="clay-btn-secondary clay-btn-sm inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add item</span>
          </button>

          <button
            type="button"
            onClick={handleCopyChecklist}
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
                <span>Copy checklist</span>
              </>
            )}
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="clay-input p-5 text-sm font-semibold text-[#475569]">
          No deliverable items yet. Click "Add item" to create one.
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((item) => (
            <li key={item.id} className="flex items-start gap-3">
              <button
                type="button"
                role="checkbox"
                aria-checked={item.completed}
                aria-label={`Toggle deliverable: ${item.text}`}
                onClick={() => onToggle(item.id)}
                className="clay-checkbox mt-1.5"
              >
                {item.completed && <Check className="w-4 h-4 stroke-[3]" aria-hidden="true" />}
              </button>

              <AutoResizeDeliverableInput
                value={item.text}
                completed={item.completed}
                onChange={(next) => onUpdateText(item.id, next)}
              />

              <button
                type="button"
                onClick={() => onRemove(item.id)}
                aria-label="Remove deliverable item"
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
