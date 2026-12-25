import type { z } from 'zod';

import { env } from '../config/env.js';
import { CategoryModel } from '../models/category.model.js';
import { ListingModel } from '../models/listing.model.js';
import type { ListingCondition } from '../types/domain.js';
import type { assistantChatSchema } from '../validation/assistant.schemas.js';
import {
  LISTING_PUBLIC_FILTER,
  safeProjection,
  toPublicListingView,
  type ListingViewDoc,
} from './listing.service.js';

type ChatInput = z.infer<typeof assistantChatSchema>;

const STOP_WORDS = new Set([
  'i', 'me', 'my', 'need', 'want', 'looking', 'for', 'a', 'an', 'the', 'in', 'at', 'on',
  'under', 'below', 'above', 'over', 'between', 'around', 'bdt', 'taka', 'tk', 'please',
  'show', 'find', 'buy', 'get', 'some', 'any', 'with', 'used', 'new', 'good', 'fair',
  'condition', 'price', 'cheap', 'best', 'available', 'have', 'do', 'you', 'is', 'are',
  'what', 'which', 'where', 'how', 'can', 'could', 'would', 'some', 'currently', 'list',
  'suitable', 'for', 'small', 'apartment', 'looking', 'show', 'me', 'budget',
]);

const CONDITION_HINTS: Array<{ pattern: RegExp; condition: ListingCondition }> = [
  { pattern: /\blike[\s-]?new\b/i, condition: 'LIKE_NEW' },
  { pattern: /\bbrand[\s-]?new\b|\bnew\b/i, condition: 'NEW' },
  { pattern: /\bused\b|\bsecond[\s-]?hand\b|\bpre[\s-]?owned\b|\bgood\b/i, condition: 'GOOD' },
  { pattern: /\bfair\b/i, condition: 'FAIR' },
];

const LOCATION_HINTS = [
  'Dhaka', 'Chattogram', 'Chittagong', 'Sylhet', 'Rajshahi', 'Khulna',
  'Barishal', 'Rangpur', 'Mymensingh', 'Banani', 'Gulshan', 'Dhanmondi',
  'Uttara', 'Mirpur', 'Bashundhara', 'Mohammadpur',
];

const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parseBdtAmountToPaisa = (rawNumber: string, suffix?: string): number | undefined => {
  const cleaned = Number(rawNumber.replaceAll(',', ''));
  if (!Number.isFinite(cleaned) || cleaned <= 0) return undefined;
  const multiplier = suffix && suffix.toLowerCase() === 'k' ? 1000 : 1;
  return Math.round(cleaned * multiplier * 100);
};

interface ExtractedSignals {
  maxPricePaisa?: number;
  minPricePaisa?: number;
  condition?: ListingCondition;
  locationTerm?: string;
  keywords: string[];
}

const extractSignals = (message: string): ExtractedSignals => {
  let maxPricePaisa: number | undefined;
  let minPricePaisa: number | undefined;

  const underMatch = message.match(
    /(?:under|below|less than|max|upto|up to|within)\s*(?:bdt|tk|৳)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k)?/i,
  );
  if (underMatch) {
    maxPricePaisa = parseBdtAmountToPaisa(underMatch[1], underMatch[2]);
  }

  const overMatch = message.match(
    /(?:above|over|more than|min|at least)\s*(?:bdt|tk|৳)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k)?/i,
  );
  if (overMatch) {
    minPricePaisa = parseBdtAmountToPaisa(overMatch[1], overMatch[2]);
  }

  let condition: ListingCondition | undefined;
  for (const hint of CONDITION_HINTS) {
    if (hint.pattern.test(message)) {
      condition = hint.condition;
      break;
    }
  }

  const locationTerm = LOCATION_HINTS.find((loc) =>
    new RegExp(`\\b${escapeRegex(loc)}\\b`, 'i').test(message),
  );

  const tokens = message
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token) && !/^\d+k?$/.test(token));

  const locLower = locationTerm?.toLowerCase();
  const keywords = [...new Set(tokens.filter((token) => token !== locLower))].slice(0, 6);

  return { maxPricePaisa, minPricePaisa, condition, locationTerm, keywords };
};

const findGroundedCatalogContext = async (message: string) => {
  const signals = extractSignals(message);

  const categories = await CategoryModel.find({ isActive: true })
    .select('name slug description')
    .sort({ name: 1 })
    .lean()
    .exec();

  // Match meaningful words in category names as well as full names and slugs.
  // For example, "furniture" identifies "Home & Furniture".
  const categoryWords = (name: string) => name.toLowerCase().split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 4 && !STOP_WORDS.has(word));
  const matchedCategories = categories.filter((cat) =>
    categoryWords(cat.name).some((word) => {
      const stem = word.endsWith('s') ? word.slice(0, -1) : word;
      return new RegExp(`\\b${escapeRegex(stem)}s?\\b`, 'i').test(message);
    }) || new RegExp(`\\b${escapeRegex(cat.slug)}\\b`, 'i').test(message),
  );

  const filter: Record<string, unknown> = { ...LISTING_PUBLIC_FILTER };
  if (signals.maxPricePaisa !== undefined || signals.minPricePaisa !== undefined) {
    const price: Record<string, number> = {};
    if (signals.minPricePaisa !== undefined) price.$gte = signals.minPricePaisa;
    if (signals.maxPricePaisa !== undefined) price.$lte = signals.maxPricePaisa;
    filter.price = price;
  }
  if (signals.condition) {
    filter.condition = signals.condition;
  }
  if (signals.locationTerm) {
    const locPattern = new RegExp(escapeRegex(signals.locationTerm), 'i');
    filter.$and = [
      {
        $or: [
          { 'location.division': locPattern },
          { 'location.district': locPattern },
          { 'location.area': locPattern },
        ],
      },
    ];
  }
  if (matchedCategories.length > 0) {
    filter.category = { $in: matchedCategories.map((c) => c._id) };
  }
  const categoryTerms = new Set(matchedCategories.flatMap((cat) => categoryWords(cat.name))
    .flatMap((word) => [word, word.endsWith('s') ? word.slice(0, -1) : word + 's']));
  const keywords = signals.keywords.filter((word) => !categoryTerms.has(word));
  if (keywords.length > 0) {
    const keywordOr = keywords.flatMap((kw) => {
      const pattern = new RegExp(escapeRegex(kw), 'i');
      return [{ title: pattern }, { description: pattern }];
    });
    if (Array.isArray(filter.$and)) {
      (filter.$and as unknown[]).push({ $or: keywordOr });
    } else {
      filter.$or = keywordOr;
    }
  }

  const listings = await ListingModel.find(filter)
    .select(safeProjection)
    .populate('seller', 'name')
    .populate('category', 'name slug')
    .sort({ isFeatured: -1, viewCount: -1, createdAt: -1 })
    .limit(6)
    .lean()
    .exec();

  const exactMatch = listings.length > 0;

  const publicListings = listings.map((doc) => toPublicListingView(doc as unknown as ListingViewDoc));

  return {
    signals,
    exactMatch,
    recommendedListings: publicListings,
    suggestedCategories: (matchedCategories.length > 0 ? matchedCategories : categories.slice(0, 6)).map(
      (cat) => ({
        id: String(cat._id),
        name: cat.name,
        slug: cat.slug,
      }),
    ),
    allCategories: categories.map((cat) => cat.name),
  };
};

const formatBdt = (paisa: number): string => `BDT ${(paisa / 100).toLocaleString('en-US')}`;

const FAQ_RULES: Array<{ pattern: RegExp; reply: string }> = [
  {
    pattern:
      /\b(become a (verified )?seller|start selling|seller (account|application|registration|approval|status))\b|\bhow (do|can|to) (i )?(sell|become a seller|apply as a seller)\b/i,
    reply:
      'To sell on Bechedaw.com, register as a seller (or apply from your profile). Your account starts with sellerStatus PENDING while an admin reviews your application and NID/document. Once approved, you can create listings; every new or edited listing is also checked by an admin before it appears publicly.',
  },
  {
    pattern:
      /\b(payment (method|methods|option|options|gateway|gateways|work|works|status|receipt)|how (do|can|to) (i )?pay|pay (with|using|via)|stripe|sslcommerz|checkout|do you (accept|take) (bkash|nagad|rocket|card|credit card))\b/i,
    reply:
      'Bechedaw.com supports secure online payments through Stripe and SSLCommerz. After checkout the gateway verifies the transaction and your order is marked PAID automatically. You can view payment history and download a receipt from your account.',
  },
  {
    pattern:
      /\b(delivery (fee|charge|cost|time|option)|shipping (fee|charge|cost)|how (long|much).*(deliver|ship)|how (do|can).*(deliver|ship)|do you (deliver|ship))\b/i,
    reply:
      'Delivery is BDT 60 inside Dhaka and BDT 120 anywhere else in Bangladesh. Sellers update orders through CONFIRMED, PROCESSING, SHIPPED and DELIVERED, and you can track the status from your orders dashboard.',
  },
  {
    pattern:
      /\b(refund|money back|return (policy|item|order)|cancel (my |an |the )?order|order cancellation|how (do|can) (i )?cancel)\b/i,
    reply:
      'Paid orders can be refunded by an administrator, which marks the order CANCELLED and REFUNDED and restores the listing stock. To request a refund or cancel an order, contact the seller or an admin with your order number.',
  },
  {
    pattern:
      /\b(leave a (review|rating)|write a review|review (system|policy)|trust score|how (do|can) (i )?(review|rate))\b/i,
    reply:
      'Buyers can leave one verified review per delivered order. Reviews include a 1-5 rating and comment, contribute to the seller trust score, and can be moderated by an admin.',
  },
  {
    pattern: /\b(wishlist|favourites?|favorites?|save (a |the )?listing)\b/i,
    reply:
      'Use the wishlist to save listings you are interested in. Open any listing and choose Add to Wishlist, then review or remove saved items from your wishlist page.',
  },
  {
    pattern:
      /\b(listing (approval|moderation|status)|approve (my |a )?listing|moderation process|why.*(pending|rejected))\b/i,
    reply:
      'Every new or edited listing starts as PENDING and is reviewed by an admin. Approved listings become publicly searchable; rejected listings show a reason so the seller can fix and resubmit them.',
  },
  {
    pattern:
      /\b(sign ?up|register|create (an )?account|log ?in|sign ?in|forgot password|reset password|how (do|can) (i )?(sign up|register|log in))\b/i,
    reply:
      'Create an account with your name, email and password, choosing buyer or seller registration. Sellers start as PENDING until an admin approves their application. Signed-in users receive a short-lived JWT used for protected API requests.',
  },
  {
    pattern:
      /^(hi|hello|hey|salam|assalamu? ?alaikum|good (morning|afternoon|evening))\b[\s!.?]*$/i,
    reply:
      'Hello! I am the Bechedaw shopping assistant. Tell me what you are looking for (for example a used phone under BDT 30,000 in Dhaka), or ask me about buying, selling, payments, delivery or reviews.',
  },
];

const detectFaqReply = (message: string): string | null =>
  FAQ_RULES.find((rule) => rule.pattern.test(message.trim()))?.reply ?? null;

const buildFallbackReply = (
  exactMatch: boolean,
  recommendedListings: ReturnType<typeof toPublicListingView>[],
  suggestedCategories: Array<{ name: string }>,
): string => {
  if (recommendedListings.length === 0) {
    const cats = suggestedCategories.map((c) => c.name).join(', ');
    return `I could not find any active listings matching your request right now. You can browse our available categories (${cats || 'Electronics, Furniture, Vehicles, Books, Fashion'}) or adjust your price range and location filters.`;
  }

  const header = exactMatch
    ? `Here are ${recommendedListings.length} matching listing(s) currently available on Bechedaw.com:`
    : `I did not find an exact match for every filter, but here are ${recommendedListings.length} available listing(s) you may like:`;

  const lines = recommendedListings.slice(0, 4).map((item, idx) => {
    const loc = item.location as { area?: string; district?: string; division?: string };
    const area = [loc?.area, loc?.district, loc?.division].filter(Boolean).join(', ');
    return `${idx + 1}. **${item.title}** — ${formatBdt(item.price)} (${item.condition}${area ? `, ${area}` : ''})`;
  });

  return `${header}\n\n${lines.join('\n')}`;
};

const callGemini = async (
  input: ChatInput,
  catalogListings: ReturnType<typeof toPublicListingView>[],
  allCategories: string[],
  exactMatch: boolean,
): Promise<string[] | null> => {
  if (!env.geminiApiKey) return null;

  const safeCatalogSummary = catalogListings.map((item) => ({
    id: item.id,
    title: item.title,
    priceBDT: Math.round(item.price / 100),
    condition: item.condition,
    category: typeof item.category === 'object' ? item.category.name : item.category,
    location: item.location,
  }));

  const systemInstruction = [
    'Rank the provided marketplace listings by relevance to the user request.',
    'Return a JSON object with a listingIds array containing only IDs from LIVE_CATALOG.',
    'Do not include prose, prices, claims or invented IDs.',
    `Active categories: ${allCategories.join(', ')}. exactMatch: ${String(exactMatch)}`,
    `LIVE_CATALOG: ${JSON.stringify(safeCatalogSummary)}`,
  ].join('\n');

  const contents = [
    ...input.history.map((turn) => ({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: turn.content }],
    })),
    { role: 'user', parts: [{ text: input.message }] },
  ];

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.geminiModel)}:generateContent`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': env.geminiApiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents,
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 512,
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            properties: { listingIds: { type: 'ARRAY', items: { type: 'STRING' } } },
            required: ['listingIds'],
          },
        },
      }),
      signal: AbortSignal.timeout(12000),
    });

    if (!response.ok) {
      console.warn(`[assistant] Gemini API returned HTTP ${response.status}`);
      return null;
    }

    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) return null;
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || !('listingIds' in parsed) ||
      !Array.isArray(parsed.listingIds)) return null;
    const allowed = new Set(catalogListings.map((item) => item.id));
    const ids = parsed.listingIds.filter((id): id is string => typeof id === 'string' && allowed.has(id));
    return [...new Set(ids)];
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'unknown error';
    console.warn(`[assistant] Gemini API call failed: ${msg}`);
    return null;
  }
};

export const chatWithAssistant = async (input: ChatInput) => {
  const context = await findGroundedCatalogContext(input.message);
  const faqReply = detectFaqReply(input.message);
  const rankedIds = faqReply || !context.recommendedListings.length ? null : await callGemini(
    input,
    context.recommendedListings,
    context.allCategories,
    context.exactMatch,
  );

  const byId = new Map(context.recommendedListings.map((item) => [item.id, item]));
  const ordered = [...new Set([...(rankedIds ?? []), ...byId.keys()])]
    .map((id) => byId.get(id)!)
    .filter(Boolean);
  // All listing facts and cards come from the same database records.
  const reply = faqReply ?? buildFallbackReply(context.exactMatch, ordered, context.suggestedCategories);

  return {
    reply,
    mode: rankedIds ? ('gemini' as const) : ('catalog_fallback' as const),
    exactMatch: faqReply ? false : context.exactMatch,
    recommendedListings: faqReply ? [] : ordered,
    suggestedCategories: context.suggestedCategories,
  };
};
