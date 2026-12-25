import { InfoPage } from '@/components/info/info-page';

export const metadata = { title: 'Marketplace terms' };

export default function TermsPage() {
  return <InfoPage
    eyebrow="Marketplace guide"
    title="Terms of use"
    introduction="Please follow these marketplace rules when using Bechedaw."
    sections={[
      { title: 'Accounts', text: 'Provide accurate account information and keep your sign-in credentials private. Seller access requires admin approval.' },
      { title: 'Listings', text: 'Describe items and their condition accurately. Listings are reviewed before appearing in the public marketplace.' },
      { title: 'Orders and payments', text: 'Check delivery details before paying through checkout. Contact support about a paid order that needs cancellation or a refund.' },
      { title: 'Reviews', text: 'Review delivered orders honestly and respectfully. Each order can be reviewed once. Abusive or fraudulent reviews may be removed.' },
    ]}
  />;
}
