import { Mail } from 'lucide-react';

import { buttonClasses } from '@/components/ui/button';

export const metadata = { title: 'Contact' };

export default function ContactPage() {
  return (
    <div className="page-wrap py-12 lg:py-16">
      <div className="surface mx-auto max-w-2xl p-7 sm:p-10">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-brand-100 text-brand-700"><Mail /></span>
        <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-brand-950">Contact Bechedaw</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">For help with an order, payment, listing or seller application, contact our support team. Include your order number when relevant. Never send passwords or payment card details.</p>
        <a href="mailto:support@bechedaw.com" className={buttonClasses('primary', 'md', 'mt-6')}>Email support</a>
        <p className="mt-4 text-sm text-slate-500">Serving all eight divisions of Bangladesh.</p>
      </div>
    </div>
  );
}
