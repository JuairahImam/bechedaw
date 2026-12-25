import { Suspense } from 'react';

import { AuthGuard } from '@/components/auth-guard';
import { ListingFormView } from '@/components/seller/listing-form-view';
import { LoadingBlock } from '@/components/ui/feedback';

export const metadata = { title: 'New Listing' };

export default function NewListingPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading form…" className="py-20" />}>
      <AuthGuard requireApprovedSeller>
        <ListingFormView />
      </AuthGuard>
    </Suspense>
  );
}
