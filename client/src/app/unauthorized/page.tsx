import { ShieldAlert } from 'lucide-react';
import Link from 'next/link';

import { buttonClasses } from '@/components/ui/button';

export const metadata = { title: 'Access restricted' };

export default function UnauthorizedPage() {
  return (
    <div className="page-wrap py-20 text-center">
      <ShieldAlert className="mx-auto size-10 text-amber-600" />
      <h1 className="mt-4 text-3xl font-extrabold text-brand-950">Access restricted</h1>
      <p className="mt-3 text-sm text-slate-600">Your account does not have permission to access this area.</p>
      <Link href="/dashboard" className={buttonClasses('primary', 'md', 'mt-6')}>Go to dashboard</Link>
    </div>
  );
}
