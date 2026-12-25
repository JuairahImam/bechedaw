import { Suspense } from 'react';

import { ListingsBrowser } from '@/components/marketplace/listings-browser';
import { CardGridSkeleton } from '@/components/ui/feedback';

export const metadata = { title: 'Browse listings' };

export default function ListingsPage() {
  return (
    <Suspense
      fallback={
        <div className="page-wrap py-12">
          <CardGridSkeleton count={9} />
        </div>
      }
    >
      <ListingsBrowser />
    </Suspense>
  );
}
