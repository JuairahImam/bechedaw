import { Suspense } from 'react';

import { AdminOrdersView } from '@/components/admin/admin-orders-view';
import { AuthGuard } from '@/components/auth-guard';
import { LoadingBlock } from '@/components/ui/feedback';

export const metadata = { title: 'Manage Orders' };

export default function AdminOrdersPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading orders…" className="py-20" />}>
      <AuthGuard roles={['ADMIN']}>
        <AdminOrdersView />
      </AuthGuard>
    </Suspense>
  );
}
