import { Suspense } from 'react';

import { MyReviewsPageView } from '@/components/buyer/my-reviews-page-view';
import { LoadingBlock } from '@/components/ui/feedback';

export const metadata = { title: 'My Reviews' };

export default function MyReviewsPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading reviews…" className="py-20" />}>
      <MyReviewsPageView />
    </Suspense>
  );
}
