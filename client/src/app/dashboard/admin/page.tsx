import { Suspense } from 'react';

import { AdminOverviewView } from '@/components/admin/admin-overview-view';
import { AuthGuard } from '@/components/auth-guard';
import { LoadingBlock } from '@/components/ui/feedback';

export const metadata = { title: 'Admin Overview' };

export default function AdminPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading admin overview…" className="py-20" />}>
      <AuthGuard roles={['ADMIN']}>
        <AdminOverviewView />
      </AuthGuard>
    </Suspense>
  );
}
