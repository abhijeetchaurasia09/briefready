import { useMemo, useState } from 'react';
import { RotateCw } from 'lucide-react';
import { ClientQuestionsCard } from './components/ClientQuestionsCard';
import { DeliverablesCard } from './components/DeliverablesCard';
import { DraftBriefCard } from './components/DraftBriefCard';
import { HighlightedRequestCard } from './components/HighlightedRequestCard';
import { RequestComposer } from './components/RequestComposer';
import { RequirementsCard } from './components/RequirementsCard';
import { ExampleRequest } from './data/samples';
import { BriefReviewResult } from './types';

export default function App() {
  const [requestText, setRequestText] = useState('');
  const [review, setReview] = useState<BriefReviewResult | null>(null);
  const [draftBriefText, setDraftBriefText] = useState('');
  const [selectedReviewId, setSelectedReviewId] = useState<string | null>(null);
  const [isReviewing, setIsReviewing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runReview = async (textToReview: string) => {
    const cleaned = textToReview.trim();
    if (cleaned.length < 5) {
      setError('Please paste a client request (at least 5 characters) to review.');
      return;
    }

    setError(null);
    setIsReviewing(true);
    setSelectedReviewId(null);

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestText: cleaned }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Unable to review request right now.');
      }

      const result = data as BriefReviewResult;
      setReview(result);
      setDraftBriefText(result.draftBrief);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Something went wrong while reviewing.';
      setError(message);
    } finally {
      setIsReviewing(false);
    }
  };

  const handleSelectExample = (example: ExampleRequest) => {
    setRequestText(example.text);
    void runReview(example.text);
  };

  const counts = useMemo(() => {
    if (!review) return { confirmed: 0, unclear: 0, missing: 0 };
    return {
      confirmed: review.reviewItems.filter((item) => item.status === 'confirmed').length,
      unclear: review.reviewItems.filter((item) => item.status === 'unclear').length,
      missing: review.reviewItems.filter((item) => item.status === 'missing').length,
    };
  }, [review]);

  const handleToggleDeliverable = (id: string) => {
    setReview((prev) =>
      prev
        ? {
            ...prev,
            deliverables: prev.deliverables.map((item) =>
              item.id === id ? { ...item, completed: !item.completed } : item
            ),
          }
        : null
    );
  };

  const handleUpdateDeliverableText = (id: string, text: string) => {
    setReview((prev) =>
      prev
        ? {
            ...prev,
            deliverables: prev.deliverables.map((item) =>
              item.id === id ? { ...item, text } : item
            ),
          }
        : null
    );
  };

  const handleRemoveDeliverable = (id: string) => {
    setReview((prev) =>
      prev
        ? {
            ...prev,
            deliverables: prev.deliverables.filter((item) => item.id !== id),
          }
        : null
    );
  };

  const handleAddDeliverable = () => {
    setReview((prev) =>
      prev
        ? {
            ...prev,
            deliverables: [
              ...prev.deliverables,
              { id: `del-${Date.now()}`, text: '', completed: false },
            ],
          }
        : null
    );
  };

  const handleUpdateQuestionText = (id: string, text: string) => {
    setReview((prev) =>
      prev
        ? {
            ...prev,
            questions: prev.questions.map((q) => (q.id === id ? { ...q, text } : q)),
          }
        : null
    );
  };

  const handleRemoveQuestion = (id: string) => {
    setReview((prev) =>
      prev
        ? {
            ...prev,
            questions: prev.questions.filter((q) => q.id !== id),
          }
        : null
    );
  };

  return (
    <div className="min-h-screen bg-[#E8EEFB] text-[#1E293B]">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 sm:py-10 flex flex-col gap-7 sm:gap-8">
        <header className="flex flex-col gap-1.5 text-left">
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1E293B]">
            BriefReady
          </h1>
          <p className="text-base sm:text-lg font-semibold text-[#475569]">
            Paste a vague client request. Get a brief you can trust.
          </p>
        </header>

        <RequestComposer
          requestText={requestText}
          isReviewing={isReviewing}
          error={error}
          onRequestTextChange={setRequestText}
          onReview={() => runReview(requestText)}
          onSelectExample={handleSelectExample}
        />

        {review && (
          <div className="flex flex-col gap-7 sm:gap-8">
            <section
              aria-label="Review summary"
              className="clay-card px-6 py-4 sm:px-8 sm:py-5 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="flex flex-wrap items-center gap-3">
                <span className="clay-pill clay-pill-confirmed tabular-nums">
                  Confirmed: {counts.confirmed}
                </span>
                <span className="clay-pill clay-pill-unclear tabular-nums">
                  Unclear: {counts.unclear}
                </span>
                <span className="clay-pill clay-pill-missing tabular-nums">
                  Missing: {counts.missing}
                </span>
              </div>

              <div className="flex flex-col items-start sm:items-end gap-1.5">
                <span className="text-sm font-extrabold text-[#475569]">
                  Mode: {review.mode}
                </span>
                {review.fallbackNote && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-xs font-bold text-[#7A4A00]">
                      {review.fallbackNote}
                    </span>
                    <button
                      type="button"
                      disabled={isReviewing}
                      onClick={() => void runReview(review.originalRequest)}
                      className="clay-btn-secondary clay-btn-sm inline-flex items-center gap-1.5 text-xs whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RotateCw
                        className={`w-3.5 h-3.5 ${isReviewing ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>{isReviewing ? 'Retrying...' : 'Retry with AI'}</span>
                    </button>
                  </div>
                )}
              </div>
            </section>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-7 sm:gap-8 items-stretch">
              <HighlightedRequestCard
                originalRequest={review.originalRequest}
                highlights={review.highlights}
                selectedReviewId={selectedReviewId}
                onSelectHighlight={setSelectedReviewId}
              />

              <RequirementsCard
                reviewItems={review.reviewItems}
                selectedReviewId={selectedReviewId}
                onSelectItem={setSelectedReviewId}
              />
            </div>

            <DraftBriefCard
              value={draftBriefText}
              onChange={setDraftBriefText}
              onReset={() => setDraftBriefText(review.draftBrief)}
            />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-7 sm:gap-8 items-stretch">
              <DeliverablesCard
                items={review.deliverables}
                onToggle={handleToggleDeliverable}
                onUpdateText={handleUpdateDeliverableText}
                onRemove={handleRemoveDeliverable}
                onAdd={handleAddDeliverable}
              />

              <ClientQuestionsCard
                questions={review.questions}
                onUpdateText={handleUpdateQuestionText}
                onRemove={handleRemoveQuestion}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
