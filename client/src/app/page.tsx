import { Suspense } from 'react';

import { HomeView } from '@/components/home/home-view';
import { CardGridSkeleton } from '@/components/ui/feedback';

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="page-wrap py-16">
          <CardGridSkeleton count={8} />
        </div>
      }
    >
      <HomeView />
    </Suspense>
  );
}
