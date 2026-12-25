import { Suspense } from 'react';

import { AdminListingsView } from '@/components/admin/admin-listings-view';
import { AuthGuard } from '@/components/auth-guard';
import { LoadingBlock } from '@/components/ui/feedback';

export const metadata = { title: 'Moderate Listings' };

export default function AdminListingsPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading listings…" className="py-20" />}>
      <AuthGuard roles={['ADMIN']}>
        <AdminListingsView />
      </AuthGuard>
    </Suspense>
  );
}
