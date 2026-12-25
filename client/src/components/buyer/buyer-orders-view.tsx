'use client';

import Link from 'next/link';

import { AuthGuard } from '@/components/auth-guard';
import { OrderList } from '@/components/orders/order-list';
import { buttonClasses } from '@/components/ui/button';

function BuyerOrdersContent() {
  return (
    <OrderList
      endpoint="/api/v1/orders/my"
      detailBasePath="/dashboard/user/orders"
      emptyTitle="No orders yet"
      emptyDescription="Browse the marketplace and place your first order — it will appear here with live status updates."
      emptyAction={
        <Link href="/listings" className={buttonClasses('primary', 'sm')}>
          Browse listings
        </Link>
      }
    />
  );
}

export function BuyerOrdersView() {
  return (
    <AuthGuard>
      <BuyerOrdersContent />
    </AuthGuard>
  );
}
