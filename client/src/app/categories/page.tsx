import { Suspense } from 'react';

import { CategoriesView } from '@/components/marketplace/categories-view';
import { CardGridSkeleton } from '@/components/ui/feedback';

export const metadata = { title: 'Categories' };

export default function CategoriesPage() {
  return (
    <Suspense
      fallback={
        <div className="page-wrap py-12">
          <CardGridSkeleton count={8} />
        </div>
      }
    >
      <CategoriesView />
    </Suspense>
  );
}
