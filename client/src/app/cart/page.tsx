import { Suspense } from 'react';

import { CartView } from '@/components/buyer/cart-view';
import { LoadingBlock } from '@/components/ui/feedback';

export const metadata = { title: 'Shopping Cart' };

export default function CartPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading cart…" className="py-24" />}>
      <CartView />
    </Suspense>
  );
}
