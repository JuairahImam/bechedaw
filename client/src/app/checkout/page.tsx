import { Suspense } from 'react';

import { CheckoutView } from '@/components/buyer/checkout-view';
import { LoadingBlock } from '@/components/ui/feedback';

export const metadata = { title: 'Checkout' };

export default function CheckoutPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading checkout…" className="py-24" />}>
      <CheckoutView />
    </Suspense>
  );
}
