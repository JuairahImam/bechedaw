import { InfoPage } from '@/components/info/info-page';

export const metadata = { title: 'About us' };

export default function AboutPage() {
  return <InfoPage
    eyebrow="About Bechedaw"
    title="A second home for good things."
    introduction="Bechedaw is a community marketplace for buying and selling pre-owned goods across Bangladesh."
    sections={[
      { title: 'Discover locally', text: 'Browse approved listings by category, condition, price and location. Save interesting finds to your wishlist.' },
      { title: 'Sell with confidence', text: 'Apply for seller approval, create listings and manage shipments and sales from your dashboard.' },
      { title: 'Community trust', text: 'Admins review seller applications and listings. Buyers can leave reviews after delivery to help others make informed choices.' },
      { title: 'Shop securely', text: 'Pay through the available checkout gateways and follow your order status from your account.' },
    ]}
  />;
}
