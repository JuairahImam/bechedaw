import { Suspense } from 'react';

import { OrderDetailView } from '@/components/buyer/order-detail-view';
import { LoadingBlock } from '@/components/ui/feedback';

export const metadata = { title: 'Order Details' };

export default function OrderDetailPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading order…" className="py-20" />}>
      <OrderDetailView />
    </Suspense>
  );
}
