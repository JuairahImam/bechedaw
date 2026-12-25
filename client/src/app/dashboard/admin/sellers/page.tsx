import { Suspense } from 'react';

import { AdminSellersView } from '@/components/admin/admin-sellers-view';
import { AuthGuard } from '@/components/auth-guard';
import { LoadingBlock } from '@/components/ui/feedback';

export const metadata = { title: 'Manage Sellers' };

export default function AdminSellersPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading sellers…" className="py-20" />}>
      <AuthGuard roles={['ADMIN']}>
        <AdminSellersView />
      </AuthGuard>
    </Suspense>
  );
}
