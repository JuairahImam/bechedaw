import { Suspense } from 'react';

import { SellerListingsView } from '@/components/seller/seller-listings-view';
import { LoadingBlock } from '@/components/ui/feedback';

export const metadata = { title: 'My Listings' };

export default function SellerListingsPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading listings…" className="py-20" />}>
      <SellerListingsView />
    </Suspense>
  );
}
