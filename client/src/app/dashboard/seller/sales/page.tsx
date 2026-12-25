import { Suspense } from 'react';

import { SellerSalesView } from '@/components/seller/seller-sales-view';
import { LoadingBlock } from '@/components/ui/feedback';

export const metadata = { title: 'Sales Orders' };

export default function SellerSalesPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading sales orders…" className="py-20" />}>
      <SellerSalesView />
    </Suspense>
  );
}
