import React, { useMemo } from 'react';
import { HighlightSpan } from '../types';

interface HighlightedRequestCardProps {
  originalRequest: string;
  highlights: HighlightSpan[];
  selectedReviewId: string | null;
  onSelectHighlight: (reviewItemId: string) => void;
}

interface TextSegment {
  text: string;
  highlight?: HighlightSpan;
}

function buildTextSegments(originalText: string, highlights: HighlightSpan[]): TextSegment[] {
  if (!originalText) return [];

  const lowerOriginal = originalText.toLowerCase();
  interface MatchRange {
    start: number;
    end: number;
    highlight: HighlightSpan;
  }

  const matches: MatchRange[] = [];

  for (const h of highlights) {
    const quote = h.exactQuote.trim();
    if (!quote) continue;

    let idx = originalText.indexOf(quote);
    if (idx === -1) {
      idx = lowerOriginal.indexOf(quote.toLowerCase());
    }

    if (idx !== -1) {
      matches.push({
        start: idx,
        end: idx + quote.length,
        highlight: h,
      });
    }
  }

  matches.sort((a, b) => a.start - b.start || b.end - a.end);

  const nonOverlapping: MatchRange[] = [];
  let cursor = 0;
  for (const match of matches) {
    if (match.start >= cursor) {
      nonOverlapping.push(match);
      cursor = match.end;
    }
  }

  const segments: TextSegment[] = [];
  let pos = 0;
  for (const match of nonOverlapping) {
    if (match.start > pos) {
      segments.push({ text: originalText.slice(pos, match.start) });
    }
    segments.push({
      text: originalText.slice(match.start, match.end),
      highlight: match.highlight,
    });
    pos = match.end;
  }

  if (pos < originalText.length) {
    segments.push({ text: originalText.slice(pos) });
  }

  return segments;
}

export const HighlightedRequestCard: React.FC<HighlightedRequestCardProps> = ({
  originalRequest,
  highlights,
  selectedReviewId,
  onSelectHighlight,
}) => {
  const segments = useMemo(
    () => buildTextSegments(originalRequest, highlights),
    [originalRequest, highlights]
  );

  return (
    <article className="clay-card p-6 sm:p-8 flex flex-col gap-5 h-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-extrabold text-[#1E293B]">Original request</h2>
        <div className="flex items-center gap-2">
          <span className="clay-pill clay-pill-confirmed">Confirmed</span>
          <span className="clay-pill clay-pill-unclear">Unclear</span>
        </div>
      </div>

      <div className="clay-input p-5 sm:p-6 text-base leading-[1.9] text-[#1E293B] whitespace-pre-wrap flex-1">
        {segments.map((seg, index) => {
          if (!seg.highlight) {
            return <React.Fragment key={index}>{seg.text}</React.Fragment>;
          }

          const isSelected = seg.highlight.reviewItemId === selectedReviewId;

          return (
            <button
              key={seg.highlight.id + '-' + index}
              type="button"
              onClick={() => onSelectHighlight(seg.highlight!.reviewItemId)}
              className={`clay-highlight ${
                seg.highlight.status === 'confirmed'
                  ? 'clay-highlight-confirmed'
                  : 'clay-highlight-unclear'
              } ${isSelected ? 'clay-highlight-selected' : ''}`}
            >
              {seg.text}
            </button>
          );
        })}
      </div>
    </article>
  );
};
