import type { Listing, Ref } from './types';

export function sortedImages(listing: Pick<Listing, 'images'>): Listing['images'] {
  return [...(listing.images ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
}

export function primaryImage(listing: Pick<Listing, 'images'>): string | undefined {
  return sortedImages(listing)[0]?.url;
}

export function listingLocation(listing: Pick<Listing, 'location'>): string {
  const loc = listing.location;
  if (!loc) return '';
  return [loc.area, loc.district, loc.division].filter(Boolean).join(', ');
}

export function refLabel(ref: Ref | undefined | null, fallback = 'Seller'): string {
  if (!ref) return fallback;
  if (typeof ref === 'string') return fallback;
  return ref.businessName || ref.name || ref.email || ref.title || fallback;
}

export const conditionTone: Record<string, 'green' | 'lime' | 'amber' | 'slate'> = {
  NEW: 'green',
  LIKE_NEW: 'lime',
  GOOD: 'amber',
  FAIR: 'slate',
};

export const conditionText: Record<string, string> = {
  NEW: 'Brand New',
  LIKE_NEW: 'Like New',
  GOOD: 'Good',
  FAIR: 'Fair',
};

export const divisionFeeHint = (division?: string): string =>
  division?.trim().toLowerCase() === 'dhaka' ? '৳60 delivery inside Dhaka' : '৳120 delivery outside Dhaka';
