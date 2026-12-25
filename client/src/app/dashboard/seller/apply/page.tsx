import { Suspense } from 'react';

import { SellerApplyView } from '@/components/seller/seller-apply-view';
import { LoadingBlock } from '@/components/ui/feedback';

export const metadata = { title: 'Seller Application' };

export default function SellerApplyPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading seller application…" className="py-20" />}>
      <SellerApplyView />
    </Suspense>
  );
}
