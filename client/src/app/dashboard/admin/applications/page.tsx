import { Suspense } from 'react';

import { AdminApplicationsView } from '@/components/admin/admin-applications-view';
import { AuthGuard } from '@/components/auth-guard';
import { LoadingBlock } from '@/components/ui/feedback';

export const metadata = { title: 'Seller Applications' };

export default function AdminApplicationsPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading applications…" className="py-20" />}>
      <AuthGuard roles={['ADMIN']}>
        <AdminApplicationsView />
      </AuthGuard>
    </Suspense>
  );
}
