'use client';

import { useParams } from 'next/navigation';

import { ListingFormView } from '@/components/seller/listing-form-view';

export function EditListingPageView() {
  const params = useParams<{ id: string }>();
  const id = typeof params.id === 'string' ? params.id : params.id?.[0] ?? '';
  return <ListingFormView listingId={id} />;
}
