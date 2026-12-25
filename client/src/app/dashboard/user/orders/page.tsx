import { Suspense } from 'react';

import { BuyerOrdersView } from '@/components/buyer/buyer-orders-view';
import { LoadingBlock } from '@/components/ui/feedback';

export const metadata = { title: 'My Orders' };

export default function BuyerOrdersPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading orders…" className="py-20" />}>
      <BuyerOrdersView />
    </Suspense>
  );
}
