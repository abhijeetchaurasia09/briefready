import React from 'react';
import { ReviewItem, ReviewStatus } from '../types';

interface RequirementsCardProps {
  reviewItems: ReviewItem[];
  selectedReviewId: string | null;
  onSelectItem: (id: string) => void;
}

const STATUS_LABEL: Record<ReviewStatus, string> = {
  confirmed: 'Confirmed',
  unclear: 'Unclear',
  missing: 'Missing',
};

const STATUS_PILL_CLASS: Record<ReviewStatus, string> = {
  confirmed: 'clay-pill-confirmed',
  unclear: 'clay-pill-unclear',
  missing: 'clay-pill-missing',
};

export const RequirementsCard: React.FC<RequirementsCardProps> = ({
  reviewItems,
  selectedReviewId,
  onSelectItem,
}) => {
  return (
    <article className="clay-card p-6 sm:p-8 flex flex-col gap-5 h-full">
      <h2 className="text-xl font-extrabold text-[#1E293B]">Review</h2>

      <div className="flex flex-col gap-4">
        {reviewItems.map((item, idx) => {
          const isSelected = item.id === selectedReviewId;
          return (
            <React.Fragment key={item.id}>
              {idx > 0 && <div className="clay-divider" />}
              <div
                onClick={() => onSelectItem(item.id)}
                className={`rounded-[20px] p-3.5 transition-colors duration-150 cursor-pointer ${
                  isSelected ? 'bg-[#FFFFFF]' : 'hover:bg-[#FFFFFF]/65'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2.5 mb-2">
                  <span className={`clay-pill ${STATUS_PILL_CLASS[item.status]}`}>
                    {STATUS_LABEL[item.status]}
                  </span>
                  <span className="text-xs font-extrabold text-[#475569]">{item.category}</span>
                </div>

                <p className="text-sm sm:text-base font-bold text-[#1E293B] leading-snug">
                  {item.text}
                </p>

                {item.quote && (
                  <p className="text-xs sm:text-sm font-semibold text-[#475569] mt-1.5 leading-relaxed">
                    Quote: "{item.quote}"
                  </p>
                )}
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </article>
  );
};
