import { AuthGuard } from '@/components/auth-guard';
import { BuyerOrdersView } from '@/components/buyer/buyer-orders-view';

export const metadata = { title: 'Seller purchases' };

export default function SellerPurchasesPage() {
  return <AuthGuard requireApprovedSeller><BuyerOrdersView /></AuthGuard>;
}
