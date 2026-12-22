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
]);

const CONDITION_HINTS: Array<{ pattern: RegExp; condition: ListingCondition }> = [
  { pattern: /\blike[\s-]?new\b/i, condition: 'LIKE_NEW' },
  { pattern: /\bbrand[\s-]?new\b|\bnew\b/i, condition: 'NEW' },
  { pattern: /\bused\b|\bsecond[\s-]?hand\b|\bpre[\s-]?owned\b|\bgood\b/i, condition: 'GOOD' },
  { pattern: /\bfair\b|\bbudget\b/i, condition: 'FAIR' },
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

  const matchedCategories = categories.filter((cat) =>
    new RegExp(`\\b${escapeRegex(cat.name)}\\b|\\b${escapeRegex(cat.slug)}\\b`, 'i').test(message),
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
  if (signals.keywords.length > 0) {
    const keywordOr = signals.keywords.flatMap((kw) => {
      const pattern = new RegExp(escapeRegex(kw), 'i');
      return [{ title: pattern }, { description: pattern }];
    });
    if (Array.isArray(filter.$and)) {
      (filter.$and as unknown[]).push({ $or: keywordOr });
    } else {
      filter.$or = keywordOr;
    }
  }

  let listings = await ListingModel.find(filter)
    .select(safeProjection)
    .populate('seller', 'name')
    .populate('category', 'name slug')
    .sort({ isFeatured: -1, viewCount: -1, createdAt: -1 })
    .limit(6)
    .lean()
    .exec();

  // If strict filters return nothing, relax keyword/condition while preserving price/category if set,
  // or fall back to top available listings so the assistant can still explain what's in stock.
  let exactMatch = listings.length > 0;
  if (!exactMatch) {
    const relaxedFilter: Record<string, unknown> = { ...LISTING_PUBLIC_FILTER };
    if (filter.price) relaxedFilter.price = filter.price;
    if (filter.category) relaxedFilter.category = filter.category;
    listings = await ListingModel.find(relaxedFilter)
      .select(safeProjection)
      .populate('seller', 'name')
      .populate('category', 'name slug')
      .sort({ isFeatured: -1, viewCount: -1, createdAt: -1 })
      .limit(5)
      .lean()
      .exec();
  }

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
): Promise<string | null> => {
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
    'You are Bechedaw Assistant, the helpful shopping assistant for Bechedaw.com — a verified community marketplace for pre-owned goods in Bangladesh.',
    'STRICT RULES:',
    '1. NEVER invent listings, prices, stock, or seller claims. Only reference listings present in the LIVE_CATALOG JSON below.',
    '2. Prices in LIVE_CATALOG are in BDT (Bangladeshi Taka). Always state prices accurately in BDT.',
    '3. If LIVE_CATALOG is empty or exactMatch is false, honestly tell the user no exact match was found and only mention alternatives from LIVE_CATALOG if present.',
    '4. You may answer general questions about Bechedaw.com: verified sellers require admin approval, all listings are admin-moderated before appearing publicly, payments are processed securely via Stripe or SSLCommerz, and buyers can leave a review after an order is marked DELIVERED.',
    `5. Active categories: ${allCategories.join(', ')}.`,
    `exactMatch: ${String(exactMatch)}`,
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
    return text || null;
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'unknown error';
    console.warn(`[assistant] Gemini API call failed: ${msg}`);
    return null;
  }
};

export const chatWithAssistant = async (input: ChatInput) => {
  const context = await findGroundedCatalogContext(input.message);
  const geminiReply = await callGemini(
    input,
    context.recommendedListings,
    context.allCategories,
    context.exactMatch,
  );

  const reply =
    geminiReply ??
    buildFallbackReply(
      context.exactMatch,
      context.recommendedListings,
      context.suggestedCategories,
    );

  return {
    reply,
    mode: geminiReply ? ('gemini' as const) : ('catalog_fallback' as const),
    exactMatch: context.exactMatch,
    recommendedListings: context.recommendedListings,
    suggestedCategories: context.suggestedCategories,
  };
};
