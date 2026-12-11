import React from 'react';
import { Loader2 } from 'lucide-react';
import { EXAMPLE_REQUESTS, ExampleRequest } from '../data/samples';

interface RequestComposerProps {
  requestText: string;
  isReviewing: boolean;
  error: string | null;
  onRequestTextChange: (value: string) => void;
  onReview: () => void;
  onSelectExample: (example: ExampleRequest) => void;
}

export const RequestComposer: React.FC<RequestComposerProps> = ({
  requestText,
  isReviewing,
  error,
  onRequestTextChange,
  onReview,
  onSelectExample,
}) => {
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onReview();
  };

  return (
    <section aria-label="Client request input" className="clay-card p-6 sm:p-8">
      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <label htmlFor="client-request-textarea" className="text-sm font-bold text-[#1E293B]">
            Client request
          </label>
          <textarea
            id="client-request-textarea"
            rows={5}
            value={requestText}
            onChange={(e) => onRequestTextChange(e.target.value)}
            placeholder="Paste an email, message, or rough project request here..."
            className="clay-input w-full px-5 py-4 text-base leading-relaxed text-[#1E293B] resize-y min-h-[140px]"
          />
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-[20px] bg-[#FBD0D0] px-5 py-3.5 text-sm font-bold text-[#8F1D1D] shadow-[6px_6px_14px_rgba(120,130,170,0.20),-4px_-4px_10px_rgba(255,255,255,0.85)]"
          >
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="submit"
            disabled={isReviewing || requestText.trim().length < 5}
            className="clay-btn-primary inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isReviewing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Reviewing...</span>
              </>
            ) : (
              <span>Review request</span>
            )}
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            {EXAMPLE_REQUESTS.map((example) => (
              <button
                key={example.id}
                type="button"
                onClick={() => onSelectExample(example)}
                disabled={isReviewing}
                className="clay-btn-secondary clay-btn-sm whitespace-nowrap shrink-0 cursor-pointer"
              >
                {example.label}
              </button>
            ))}
          </div>
        </div>
      </form>
    </section>
  );
};
