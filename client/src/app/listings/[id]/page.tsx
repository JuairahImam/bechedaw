import { Suspense } from 'react';

import { ListingDetailView } from '@/components/marketplace/listing-detail-view';
import { LoadingBlock } from '@/components/ui/feedback';

export default function ListingDetailPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading listing…" className="py-24" />}>
      <ListingDetailView />
    </Suspense>
  );
}
