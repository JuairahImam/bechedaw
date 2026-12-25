import { Suspense } from 'react';

import { WishlistView } from '@/components/marketplace/wishlist-view';
import { LoadingBlock } from '@/components/ui/feedback';

export const metadata = { title: 'My Wishlist' };

export default function WishlistPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading wishlist…" className="py-24" />}>
      <WishlistView />
    </Suspense>
  );
}
