import { Suspense } from 'react';

import { SellerDashboardView } from '@/components/seller/seller-dashboard-view';
import { LoadingBlock } from '@/components/ui/feedback';

export const metadata = { title: 'Seller Hub' };

export default function SellerDashboardPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading seller hub…" className="py-20" />}>
      <SellerDashboardView />
    </Suspense>
  );
}
