import { Suspense } from 'react';

import { AdminCategoriesView } from '@/components/admin/admin-categories-view';
import { AuthGuard } from '@/components/auth-guard';
import { LoadingBlock } from '@/components/ui/feedback';

export const metadata = { title: 'Manage Categories' };

export default function AdminCategoriesPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading categories…" className="py-20" />}>
      <AuthGuard roles={['ADMIN']}>
        <AdminCategoriesView />
      </AuthGuard>
    </Suspense>
  );
}
