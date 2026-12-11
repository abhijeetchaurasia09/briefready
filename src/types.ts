export type ReviewStatus = 'confirmed' | 'unclear' | 'missing';
export type HighlightStatus = 'confirmed' | 'unclear';
export type PriorityLevel = 'High' | 'Medium' | 'Low';
export type ReviewMode = 'AI + validator' | 'rules only';

export interface HighlightSpan {
  id: string;
  exactQuote: string;
  status: HighlightStatus;
  reviewItemId: string;
}

export interface ReviewItem {
  id: string;
  status: ReviewStatus;
  category: string;
  text: string;
  quote?: string;
}

export interface DeliverableItem {
  id: string;
  text: string;
  completed: boolean;
}

export interface ClientQuestion {
  id: string;
  text: string;
  priority: PriorityLevel;
}

export interface BriefReviewResult {
  mode: ReviewMode;
  fallbackNote?: string;
  originalRequest: string;
  highlights: HighlightSpan[];
  reviewItems: ReviewItem[];
  draftBrief: string;
  deliverables: DeliverableItem[];
  questions: ClientQuestion[];
}
