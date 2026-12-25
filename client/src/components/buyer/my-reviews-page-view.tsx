'use client';

import { MyReviewsView } from '@/components/buyer/my-reviews-view';
import { AuthGuard } from '@/components/auth-guard';

export function MyReviewsPageView() {
  return (
    <AuthGuard>
      <MyReviewsView />
    </AuthGuard>
  );
}
