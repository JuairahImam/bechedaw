import { Suspense } from 'react';

import { AdminReviewsView } from '@/components/admin/admin-reviews-view';
import { AuthGuard } from '@/components/auth-guard';
import { LoadingBlock } from '@/components/ui/feedback';

export const metadata = { title: 'Moderate Reviews' };

export default function AdminReviewsPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading reviews…" className="py-20" />}>
      <AuthGuard roles={['ADMIN']}>
        <AdminReviewsView />
      </AuthGuard>
    </Suspense>
  );
}
