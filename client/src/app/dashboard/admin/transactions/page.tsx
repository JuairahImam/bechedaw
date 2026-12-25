import { Suspense } from 'react';

import { AdminTransactionsView } from '@/components/admin/admin-transactions-view';
import { AuthGuard } from '@/components/auth-guard';
import { LoadingBlock } from '@/components/ui/feedback';

export const metadata = { title: 'Transactions' };

export default function AdminTransactionsPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading transactions…" className="py-20" />}>
      <AuthGuard roles={['ADMIN']}>
        <AdminTransactionsView />
      </AuthGuard>
    </Suspense>
  );
}
