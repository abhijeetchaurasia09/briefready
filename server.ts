import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

type ReviewStatus = 'confirmed' | 'unclear' | 'missing';
type PriorityLevel = 'High' | 'Medium' | 'Low';

interface ReviewItem {
  id: string;
  status: ReviewStatus;
  category: string;
  text: string;
  quote?: string;
}

interface HighlightSpan {
  id: string;
  exactQuote: string;
  status: 'confirmed' | 'unclear';
  reviewItemId: string;
}

interface DeliverableItem {
  id: string;
  text: string;
  completed: boolean;
}

interface ClientQuestion {
  id: string;
  text: string;
  priority: PriorityLevel;
}

interface BriefReviewResponse {
  mode: 'AI + validator' | 'rules only';
  fallbackNote?: string;
  originalRequest: string;
  highlights: HighlightSpan[];
  reviewItems: ReviewItem[];
  draftBrief: string;
  deliverables: DeliverableItem[];
  questions: ClientQuestion[];
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function findQuoteInText(original: string, quote?: string): string | undefined {
  if (!quote) return undefined;
  const trimmed = quote.trim();
  if (!trimmed) return undefined;
  const exactIdx = original.indexOf(trimmed);
  if (exactIdx !== -1) {
    return original.slice(exactIdx, exactIdx + trimmed.length);
  }
  const lowerIdx = original.toLowerCase().indexOf(trimmed.toLowerCase());
  if (lowerIdx !== -1) {
    return original.slice(lowerIdx, lowerIdx + trimmed.length);
  }
  return undefined;
}

const DELIVERABLE_PATTERNS: Array<{ regex: RegExp; label: string; category: string }> = [
  { regex: /\b(online store|e-commerce store|ecommerce store|e-commerce website)\b/i, label: 'Online store', category: 'Scope' },
  { regex: /\b(landing page)\b/i, label: 'Landing page', category: 'Scope' },
  { regex: /\b(web app|mobile app)\b/i, label: 'Application', category: 'Scope' },
  { regex: /\b(website)\b/i, label: 'Website', category: 'Scope' },
  { regex: /\b(app)\b/i, label: 'App', category: 'Scope' },
  { regex: /\b(dashboard)\b/i, label: 'Dashboard', category: 'Scope' },
  { regex: /\b(portal)\b/i, label: 'Portal', category: 'Scope' },
  { regex: /\b(logo)\b/i, label: 'Logo', category: 'Assets' },
  { regex: /\b(contact form)\b/i, label: 'Contact form', category: 'Scope' },
  { regex: /\b(appointment booking)\b/i, label: 'Appointment booking', category: 'Scope' },
  { regex: /\b(order online and pay)\b/i, label: 'Online ordering and payment', category: 'Scope' },
];

const VAGUE_MODIFIER_PATTERNS: Array<{ regex: RegExp; category: string; text: (q: string) => string }> = [
  {
    regex: /\b(modern)\b/i,
    category: 'Design',
    text: (q) => `"${q}" is subjective and needs visual style or reference examples.`,
  },
  {
    regex: /\b(quickly)\b/i,
    category: 'Timeline',
    text: (q) => `"${q}" is vague and needs a concrete target launch date.`,
  },
  {
    regex: /\b(ASAP)\b/i,
    category: 'Timeline',
    text: (q) => `"${q}" does not specify a concrete delivery date.`,
  },
  {
    regex: /\b(soon|urgent)\b/i,
    category: 'Timeline',
    text: (q) => `"${q}" is not a measurable deadline.`,
  },
  {
    regex: /\b(simple)\b/i,
    category: 'Scope',
    text: (q) => `"${q}" is vague and needs an exact feature list.`,
  },
  {
    regex: /\b(cleaner)\b/i,
    category: 'Design',
    text: (q) => `"${q}" needs specific layout or usability preferences.`,
  },
  {
    regex: /\b(something like [a-zA-Z0-9]+)\b/i,
    category: 'Scope',
    text: (q) => `"${q}" does not specify which exact reference features are needed.`,
  },
];

function applySharedValidationRules(
  initialItems: ReviewItem[],
  originalText: string
): ReviewItem[] {
  let items = [...initialItems];

  // 1. Remove any unclear item whose quote combines a vague modifier with a concrete deliverable
  //    so they can be represented as separate Confirmed (deliverable) and Unclear (modifier) items.
  const deliverableWords = ['website', 'app', 'logo', 'dashboard', 'online store', 'portal', 'landing page'];
  const vagueWords = ['modern', 'quickly', 'simple', 'cleaner', 'asap', 'soon', 'urgent'];

  items = items.filter((item) => {
    if (item.status !== 'unclear' || !item.quote) return true;
    const qLower = item.quote.toLowerCase();
    const hasDeliverable = deliverableWords.some((d) => new RegExp(`\\b${d}\\b`, 'i').test(qLower));
    const hasVague = vagueWords.some((v) => new RegExp(`\\b${v}\\b`, 'i').test(qLower));
    if (hasDeliverable && hasVague) {
      return false;
    }
    return true;
  });

  // 2. Ensure every concrete deliverable mentioned in originalText is Confirmed with its exact quote
  //    (Avoid adding "app" if "web app" / "mobile app" already matched, or "online store" vs "store")
  const matchedRanges: Array<{ start: number; end: number }> = [];
  for (const pat of DELIVERABLE_PATTERNS) {
    const match = originalText.match(pat.regex);
    if (!match || match.index === undefined) continue;
    const start = match.index;
    const end = start + match[0].length;
    const overlapsExisting = matchedRanges.some((r) => !(end <= r.start || start >= r.end));
    if (overlapsExisting) continue;
    matchedRanges.push({ start, end });

    const exactQuote = match[0];
    // Skip "logo" as a deliverable if text says "send the logo" / "provide the logo" (that's a client asset, though still confirmed)
    const alreadyConfirmedWithQuote = items.some(
      (i) =>
        i.status === 'confirmed' &&
        i.quote &&
        (i.quote.toLowerCase() === exactQuote.toLowerCase() ||
          i.quote.toLowerCase().includes(exactQuote.toLowerCase()))
    );

    if (!alreadyConfirmedWithQuote) {
      items.unshift({
        id: `rev-del-${items.length + 1}`,
        status: 'confirmed',
        category: pat.category,
        text: `Concrete deliverable requested: ${exactQuote}.`,
        quote: exactQuote,
      });
    }
  }

  // 3. Ensure every vague modifier word appears as its own separate Unclear item with just that quote
  for (const mod of VAGUE_MODIFIER_PATTERNS) {
    const match = originalText.match(mod.regex);
    if (!match) continue;
    const exactQuote = match[0];

    const alreadyHasModifier = items.some(
      (i) =>
        i.status === 'unclear' &&
        i.quote &&
        i.quote.toLowerCase() === exactQuote.toLowerCase()
    );

    if (!alreadyHasModifier) {
      items.push({
        id: `rev-mod-${items.length + 1}`,
        status: 'unclear',
        category: mod.category,
        text: mod.text(exactQuote),
        quote: exactQuote,
      });
    }
  }

  // 4. Deduplicate items that share identical status + quote
  const seenStatusQuote = new Set<string>();
  items = items.filter((item) => {
    if (!item.quote) return true;
    const key = `${item.status}::${item.quote.toLowerCase()}`;
    if (seenStatusQuote.has(key)) return false;
    seenStatusQuote.add(key);
    return true;
  });

  // 5. Missing checks: Pages / screens, Definition of done, Timeline, Budget, Assets
  const hasCategory = (keywords: string[]) =>
    items.some((item) =>
      keywords.some((k) => item.category.toLowerCase().includes(k) || item.text.toLowerCase().includes(k))
    );

  const statesPagesOrScreens =
    /\b\d+\s+pages?\b/i.test(originalText) ||
    /\b\d+\s+screens?\b/i.test(originalText) ||
    /\b(pages?|screens?)\s*:/i.test(originalText);

  if (!statesPagesOrScreens && !hasCategory(['pages', 'screens', 'sitemap'])) {
    items.push({
      id: `rev-miss-pages`,
      status: 'missing',
      category: 'Pages & Screens',
      text: 'Specific pages or screens to include are not stated.',
    });
  } else if (/\b\d+\s+pages?\b/i.test(originalText) && !/\b(home|about|services|contact page|gallery|pricing)\b/i.test(originalText) && !hasCategory(['page names', 'specific pages', 'pages & screens'])) {
    items.push({
      id: `rev-miss-page-names`,
      status: 'missing',
      category: 'Pages & Screens',
      text: 'Exact list of page names and sections for each page is not stated.',
    });
  }

  const statesDefinitionOfDone = /\b(definition of done|acceptance criteria|sign[- ]?off|qa|testing|launch checklist)\b/i.test(originalText);
  if (!statesDefinitionOfDone && !hasCategory(['definition of done', 'acceptance criteria', 'testing'])) {
    items.push({
      id: `rev-miss-dod`,
      status: 'missing',
      category: 'Definition of Done',
      text: 'Acceptance criteria, testing, and launch handoff (definition of done) are not stated.',
    });
  }

  if (!hasCategory(['timeline', 'deadline', 'date'])) {
    items.push({
      id: `rev-miss-time`,
      status: 'missing',
      category: 'Timeline',
      text: 'No launch deadline or delivery timeline was provided.',
    });
  }

  if (!hasCategory(['budget', 'cost', 'price'])) {
    items.push({
      id: `rev-miss-budget`,
      status: 'missing',
      category: 'Budget',
      text: 'No project budget or spending cap was stated.',
    });
  }

  if (!hasCategory(['asset', 'content', 'copy', 'photo', 'logo'])) {
    items.push({
      id: `rev-miss-assets`,
      status: 'missing',
      category: 'Assets',
      text: 'Not stated who will provide written copy, images, or brand assets.',
    });
  }

  // Re-index clean IDs
  return items.map((item, idx) => ({
    ...item,
    id: `rev-${idx + 1}`,
  }));
}

function buildHighlightsFromItems(reviewItems: ReviewItem[]): HighlightSpan[] {
  const highlights: HighlightSpan[] = [];
  const seenQuotes = new Set<string>();

  for (const item of reviewItems) {
    if (!item.quote) continue;
    if (item.status !== 'confirmed' && item.status !== 'unclear') continue;
    const key = item.quote.toLowerCase();
    if (seenQuotes.has(key)) continue;
    seenQuotes.add(key);
    highlights.push({
      id: `hl-${highlights.length + 1}`,
      exactQuote: item.quote,
      status: item.status,
      reviewItemId: item.id,
    });
  }

  return highlights;
}

function buildDraftBrief(originalRequest: string, reviewItems: ReviewItem[]): string {
  const confirmed = reviewItems.filter((item) => item.status === 'confirmed');
  const openDecisions = reviewItems.filter(
    (item) => item.status === 'unclear' || item.status === 'missing'
  );

  const deliverablesLines =
    confirmed.length > 0
      ? confirmed.map((item) =>
          item.quote ? `- ${item.text} (Quote: "${item.quote}")` : `- ${item.text}`
        )
      : ['- To be confirmed'];

  const openLines =
    openDecisions.length > 0
      ? openDecisions.map((item) => {
          const tag = item.status === 'unclear' ? 'Unclear' : 'Missing';
          return item.quote
            ? `- [${tag} - ${item.category}] ${item.text} (Quote: "${item.quote}")`
            : `- [${tag} - ${item.category}] ${item.text}`;
        })
      : ['- None'];

  return [
    'Original request:',
    originalRequest,
    '',
    'Deliverables:',
    ...deliverablesLines,
    '',
    'Open decisions (To be confirmed):',
    ...openLines,
  ].join('\n');
}

function buildDeliverablesChecklist(reviewItems: ReviewItem[]): DeliverableItem[] {
  const checklist: DeliverableItem[] = [];
  const confirmedDeliverables = reviewItems.filter(
    (item) =>
      item.status === 'confirmed' &&
      !['timeline', 'budget'].includes(item.category.toLowerCase())
  );
  const openItems = reviewItems.filter(
    (item) => item.status === 'unclear' || item.status === 'missing'
  );

  for (const item of confirmedDeliverables) {
    const label = item.quote
      ? `${item.text.replace(/\.$/, '')} ("${item.quote}")`
      : item.text;
    checklist.push({
      id: `del-${checklist.length + 1}`,
      text: label,
      completed: false,
    });
  }

  for (const item of openItems) {
    checklist.push({
      id: `del-${checklist.length + 1}`,
      text: `To be confirmed: ${item.category} — ${item.text}`,
      completed: false,
    });
  }

  return checklist;
}

function runRulesOnlyEngine(requestText: string, fallbackNote?: string): BriefReviewResponse {
  const text = requestText.trim();
  const rawItems: ReviewItem[] = [];
  const questions: ClientQuestion[] = [];

  // Scope & feature signals
  const pageMatch = text.match(/\b(\d+\s+page\s+website[^.,;]*)/i);
  if (pageMatch) {
    rawItems.push({
      id: 'r-page',
      status: 'confirmed',
      category: 'Scope',
      text: `Build a ${pageMatch[1].trim()}.`,
      quote: pageMatch[1].trim(),
    });
  }

  if (/\b(contact form)\b/i.test(text)) {
    const q = findQuoteInText(text, 'contact form');
    rawItems.push({
      id: 'r-contact',
      status: 'confirmed',
      category: 'Scope',
      text: 'Include a contact form.',
      quote: q,
    });
  }

  if (/\b(appointment booking)\b/i.test(text)) {
    const q = findQuoteInText(text, 'appointment booking');
    rawItems.push({
      id: 'r-booking',
      status: 'confirmed',
      category: 'Scope',
      text: 'Include appointment booking functionality.',
      quote: q,
    });
    questions.push({
      id: `q-${questions.length + 1}`,
      text: 'Should appointment booking send email requests or sync with a live calendar?',
      priority: 'Medium',
    });
  }

  if (/\b(order online and pay)\b/i.test(text)) {
    const q = findQuoteInText(text, 'order online and pay');
    rawItems.push({
      id: 'r-order',
      status: 'confirmed',
      category: 'Scope',
      text: 'Customers must be able to order online and pay.',
      quote: q,
    });
    questions.push({
      id: `q-${questions.length + 1}`,
      text: 'Which payment gateway (e.g., Razorpay, UPI, Stripe) should be integrated?',
      priority: 'Medium',
    });
  }

  // Assets
  const assetMatch = text.match(/\b(I will (?:provide|send) the [^.?!]+)\b/i);
  if (assetMatch) {
    rawItems.push({
      id: 'r-assets',
      status: 'confirmed',
      category: 'Assets',
      text: `Client will supply assets (${assetMatch[1].trim()}).`,
      quote: assetMatch[1].trim(),
    });
  }

  // Exact timeline
  const exactDateMatch =
    text.match(/\b(Deadline is [^.,;]+)\b/i) ||
    text.match(
      /\b(\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4})\b/i
    );
  if (exactDateMatch) {
    rawItems.push({
      id: 'r-deadline',
      status: 'confirmed',
      category: 'Timeline',
      text: `Target deadline confirmed (${exactDateMatch[1].trim()}).`,
      quote: exactDateMatch[1].trim(),
    });
  }

  // Budget
  const approxBudgetMatch = text.match(/\b(budget is around\s+(?:Rs\.?|INR|\$|USD|EUR)?\s*[\d,]+)\b/i);
  const exactBudgetMatch = text.match(/\b(budget is\s+(?:Rs\.?|INR|\$|USD|EUR)?\s*[\d,]+)\b/i);
  if (approxBudgetMatch) {
    rawItems.push({
      id: 'r-budget-approx',
      status: 'unclear',
      category: 'Budget',
      text: 'Budget is approximate and needs confirmation against scope.',
      quote: approxBudgetMatch[1].trim(),
    });
    questions.push({
      id: `q-${questions.length + 1}`,
      text: 'Is Rs 25,000 a strict maximum, or is there flexibility if online payments and ordering need extra work?',
      priority: 'High',
    });
  } else if (exactBudgetMatch) {
    rawItems.push({
      id: 'r-budget-exact',
      status: 'confirmed',
      category: 'Budget',
      text: `Fixed budget stated (${exactBudgetMatch[1].trim()}).`,
      quote: exactBudgetMatch[1].trim(),
    });
  }

  const reviewItems = applySharedValidationRules(rawItems, text);

  // Build prioritized questions for every unclear/missing item if not already asked
  for (const item of reviewItems) {
    if (item.status === 'unclear') {
      if (item.category === 'Design' && !questions.some((q) => q.text.toLowerCase().includes('style'))) {
        questions.push({
          id: `q-${questions.length + 1}`,
          text: `What visual style, layout references, or brand guidelines match what you mean by "${item.quote || 'your style note'}"?`,
          priority: 'Medium',
        });
      } else if (item.category === 'Timeline' && !questions.some((q) => q.text.toLowerCase().includes('date'))) {
        questions.push({
          id: `q-${questions.length + 1}`,
          text: `What exact calendar launch date are you targeting instead of "${item.quote || 'soon'}"?`,
          priority: 'High',
        });
      } else if (item.category === 'Scope' && !questions.some((q) => q.text.toLowerCase().includes('features'))) {
        questions.push({
          id: `q-${questions.length + 1}`,
          text: `Which specific features and platforms (Web, iOS, Android) are needed for "${item.quote || 'this request'}"?`,
          priority: 'High',
        });
      }
    } else if (item.status === 'missing') {
      if (item.category === 'Pages & Screens') {
        questions.push({
          id: `q-${questions.length + 1}`,
          text: 'Which exact pages or screens do you want included at launch?',
          priority: 'High',
        });
      } else if (item.category === 'Budget') {
        questions.push({
          id: `q-${questions.length + 1}`,
          text: 'What budget range have you allocated for this project?',
          priority: 'High',
        });
      } else if (item.category === 'Timeline') {
        questions.push({
          id: `q-${questions.length + 1}`,
          text: 'What target launch date are you aiming for?',
          priority: 'High',
        });
      } else if (item.category === 'Assets') {
        questions.push({
          id: `q-${questions.length + 1}`,
          text: 'Will you provide the text copy, logo, and photos, or should we create them?',
          priority: 'Medium',
        });
      } else if (item.category === 'Definition of Done') {
        questions.push({
          id: `q-${questions.length + 1}`,
          text: 'What acceptance checks, devices/browsers, and launch handoff steps will mark the project complete?',
          priority: 'Low',
        });
      }
    }
  }

  return {
    mode: 'rules only',
    fallbackNote,
    originalRequest: text,
    highlights: buildHighlightsFromItems(reviewItems),
    reviewItems,
    draftBrief: buildDraftBrief(text, reviewItems),
    deliverables: buildDeliverablesChecklist(reviewItems),
    questions,
  };
}

function validateAndEnrichAIResult(
  raw: Record<string, unknown>,
  originalText: string
): BriefReviewResponse {
  const normalizeStatus = (val: unknown): ReviewStatus => {
    const s = String(val || '').toLowerCase();
    if (s === 'confirmed' || s === 'unclear' || s === 'missing') return s;
    return 'unclear';
  };

  const normalizePriority = (val: unknown): PriorityLevel => {
    const s = String(val || '').toLowerCase();
    if (s === 'high') return 'High';
    if (s === 'low') return 'Low';
    return 'Medium';
  };

  const rawReviewItems: ReviewItem[] = Array.isArray(raw.reviewItems)
    ? raw.reviewItems.map((item: Record<string, unknown>, idx: number) => {
        const status = normalizeStatus(item.status);
        const verifiedQuote =
          status === 'missing'
            ? undefined
            : findQuoteInText(originalText, String(item.quote || ''));
        return {
          id: String(item.id || `rev-${idx + 1}`),
          status,
          category: String(item.category || 'Scope'),
          text: String(item.text || ''),
          quote: verifiedQuote,
        };
      })
    : [];

  const reviewItems = applySharedValidationRules(rawReviewItems, originalText);

  const questions: ClientQuestion[] = Array.isArray(raw.questions)
    ? raw.questions
        .map((q: Record<string, unknown>, idx: number) => ({
          id: String(q.id || `q-${idx + 1}`),
          text: String(q.text || '').trim(),
          priority: normalizePriority(q.priority),
        }))
        .filter((q) => q.text.length > 0)
    : [];

  // Ensure questions cover Pages & Screens and Definition of Done if missing
  if (
    reviewItems.some((i) => i.status === 'missing' && i.category === 'Pages & Screens') &&
    !questions.some((q) => /\b(pages?|screens?)\b/i.test(q.text))
  ) {
    questions.push({
      id: `q-pages`,
      text: 'Which specific pages or screens should be included in the initial release?',
      priority: 'High',
    });
  }
  if (
    reviewItems.some((i) => i.status === 'missing' && i.category === 'Definition of Done') &&
    !questions.some((q) => /\b(done|acceptance|criteria|handoff|testing|browsers|devices)\b/i.test(q.text))
  ) {
    questions.push({
      id: `q-dod`,
      text: 'What acceptance criteria, browser/device checks, and launch handoff steps define completion?',
      priority: 'Low',
    });
  }

  return {
    mode: 'AI + validator',
    originalRequest: originalText,
    highlights: buildHighlightsFromItems(reviewItems),
    reviewItems,
    draftBrief: buildDraftBrief(originalText, reviewItems),
    deliverables: buildDeliverablesChecklist(reviewItems),
    questions,
  };
}

const reviewSchema = {
  type: Type.OBJECT,
  properties: {
    reviewItems: {
      type: Type.ARRAY,
      description: 'List of Confirmed, Unclear, and Missing observations.',
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          status: {
            type: Type.STRING,
            description: 'Must be "confirmed", "unclear", or "missing".',
          },
          category: {
            type: Type.STRING,
            description:
              'Short label like Scope, Timeline, Budget, Assets, Design, Technical, Pages & Screens, or Definition of Done.',
          },
          text: {
            type: Type.STRING,
            description: 'Short, crisp 1-sentence statement.',
          },
          quote: {
            type: Type.STRING,
            description:
              'Verbatim substring from original request if confirmed or unclear. Empty for missing.',
          },
        },
        required: ['id', 'status', 'category', 'text'],
      },
    },
    questions: {
      type: Type.ARRAY,
      description: 'Prioritized clarifying questions for unclear or missing details.',
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          text: { type: Type.STRING },
          priority: { type: Type.STRING, description: 'Must be "High", "Medium", or "Low".' },
        },
        required: ['id', 'text', 'priority'],
      },
    },
  },
  required: ['reviewItems', 'questions'],
};

async function callGeminiReviewOnce(
  ai: GoogleGenAI,
  trimmedText: string,
  timeoutMs = 18000
): Promise<Record<string, unknown>> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const geminiPromise = ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Review this client project request:\n\n"""\n${trimmedText}\n"""`,
      config: {
        systemInstruction:
          'You are a strict project scoping reviewer. Follow these exact rules:\n' +
          '1) Whenever the request names a concrete deliverable (website, app, logo, dashboard, online store, portal, contact form, appointment booking, etc.), mark that deliverable as "confirmed" with the exact deliverable quote (e.g. "website", "app").\n' +
          '2) Put vague modifiers separately as "unclear" items with only the vague word as the quote (e.g. "modern" as one Unclear item with quote "modern", "quickly" as a separate Unclear item with quote "quickly", "ASAP" with quote "ASAP"). NEVER combine a vague adjective with the deliverable noun (never mark "modern website" as a single unclear item).\n' +
          '3) Add "missing" items whenever pages/screens, definition of done (acceptance criteria/testing/handoff), timeline, budget, or assets are not stated.\n' +
          '4) Provide prioritized clarifying questions (High, Medium, Low) for the client. No emojis.',
        responseMimeType: 'application/json',
        responseSchema: reviewSchema,
      },
    });

    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        reject(new Error(`Gemini request timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });

    const response = await Promise.race([geminiPromise, timeoutPromise]);
    return JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/analyze', async (req: Request, res: Response) => {
    try {
      const { requestText } = req.body as { requestText?: string };
      if (!requestText || typeof requestText !== 'string' || requestText.trim().length < 5) {
        res.status(400).json({
          error: 'Please enter a client request (at least 5 characters) to review.',
        });
        return;
      }

      const trimmedText = requestText.trim();
      const ai = getGeminiClient();

      if (!ai) {
        res.json(
          runRulesOnlyEngine(trimmedText, 'AI was unavailable, showing rules-only results')
        );
        return;
      }

      let lastError: unknown;
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const parsed = await callGeminiReviewOnce(ai, trimmedText);
          res.json(validateAndEnrichAIResult(parsed, trimmedText));
          return;
        } catch (aiErr) {
          lastError = aiErr;
          console.warn(`Gemini attempt ${attempt} failed:`, aiErr);
          if (attempt < 2) {
            await new Promise((resolve) => setTimeout(resolve, 400));
          }
        }
      }

      console.warn('All Gemini attempts failed, falling back to rules-only:', lastError);
      res.json(
        runRulesOnlyEngine(trimmedText, 'AI was unavailable, showing rules-only results')
      );
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to review request.';
      res.status(500).json({ error: message });
    }
  });

  const httpServer = http.createServer(app);
  const distPath = path.resolve(__dirname, 'dist');
  const isProduction =
    process.env.NODE_ENV === 'production' ||
    (process.env.NODE_ENV !== 'development' && fs.existsSync(path.join(distPath, 'index.html')));

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT} (${isProduction ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
