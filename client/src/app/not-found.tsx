import Link from 'next/link';

import { buttonClasses } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="page-wrap py-20 text-center">
      <p className="text-sm font-bold uppercase tracking-widest text-brand-700">404 · Page not found</p>
      <h1 className="mt-3 text-3xl font-extrabold text-brand-950">We couldn’t find this page.</h1>
      <p className="mt-3 text-sm text-slate-600">Check the address or return to the marketplace.</p>
      <Link href="/" className={buttonClasses('primary', 'md', 'mt-6')}>Back to home</Link>
    </div>
  );
}
