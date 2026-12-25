import { Suspense } from 'react';

import { AdminUsersView } from '@/components/admin/admin-users-view';
import { AuthGuard } from '@/components/auth-guard';
import { LoadingBlock } from '@/components/ui/feedback';

export const metadata = { title: 'Manage Users' };

export default function AdminUsersPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading users…" className="py-20" />}>
      <AuthGuard roles={['ADMIN']}>
        <AdminUsersView />
      </AuthGuard>
    </Suspense>
  );
}
