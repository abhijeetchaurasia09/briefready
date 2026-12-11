import React, { useState } from 'react';
import { Check, Copy, RotateCcw } from 'lucide-react';

interface DraftBriefCardProps {
  value: string;
  onChange: (value: string) => void;
  onReset: () => void;
}

export const DraftBriefCard: React.FC<DraftBriefCardProps> = ({
  value,
  onChange,
  onReset,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section aria-labelledby="draft-brief-heading" className="clay-card p-6 sm:p-8 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 id="draft-brief-heading" className="text-xl font-extrabold text-[#1E293B]">
            Draft brief
          </h2>
          <p className="text-sm text-[#475569] mt-0.5">
            Includes the original request, confirmed deliverables, and open decisions marked to be confirmed.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onReset}
            className="clay-btn-secondary clay-btn-sm inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="clay-btn-primary clay-btn-sm inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" aria-hidden="true" />
                <span>Copy brief</span>
              </>
            )}
          </button>
        </div>
      </div>

      <textarea
        rows={10}
        aria-label="Draft brief"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="clay-input w-full px-5 py-4 text-sm sm:text-base leading-relaxed text-[#1E293B] resize-y"
      />
    </section>
  );
};
