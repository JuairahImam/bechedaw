import { Suspense } from 'react';

import { AuthGuard } from '@/components/auth-guard';
import { EditListingPageView } from '@/components/seller/edit-listing-page-view';
import { LoadingBlock } from '@/components/ui/feedback';

export const metadata = { title: 'Edit Listing' };

export default function EditListingPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading listing…" className="py-20" />}>
      <AuthGuard requireApprovedSeller>
        <EditListingPageView />
      </AuthGuard>
    </Suspense>
  );
}
