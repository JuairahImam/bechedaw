'use client';

import { ShieldAlert } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';

import { useAuth } from '@/components/providers/auth-provider';
import { LoadingBlock } from '@/components/ui/feedback';
import type { Role } from '@/lib/types';

/**
 * Client-side route guard. Redirects anonymous visitors to sign-in and keeps
 * role-restricted areas (seller hub / admin panel) locked down.
 */
export function AuthGuard({
  roles,
  requireApprovedSeller = false,
  children,
}: {
  roles?: Role[];
  requireApprovedSeller?: boolean;
  children: ReactNode;
}) {
  const { status, profile } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === 'unauthenticated') {
      const next = encodeURIComponent(window.location.pathname + window.location.search);
      router.replace(`/sign-in?next=${next}`);
    }
  }, [status, router]);

  if (status === 'loading') {
    return <LoadingBlock label="Checking your session…" className="py-24" />;
  }

  if (status !== 'authenticated' || !profile) {
    return <LoadingBlock label="Redirecting to sign in…" className="py-24" />;
  }

  if (roles && !roles.includes(profile.role)) {
    return (
      <div className="page-wrap py-16">
        <div className="surface mx-auto max-w-md p-8 text-center">
          <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-rose-100 text-rose-600">
            <ShieldAlert className="size-6" />
          </div>
          <h1 className="text-lg font-bold text-brand-950">Access restricted</h1>
          <p className="mt-2 text-sm text-slate-600">
            Your account does not have permission to view this area.
          </p>
          <button
            type="button"
            onClick={() => router.push('/dashboard')}
            className="mt-5 text-sm font-semibold text-brand-700 hover:underline"
          >
            Back to your dashboard
          </button>
        </div>
      </div>
    );
  }

  if (requireApprovedSeller && (profile.role !== 'SELLER' || profile.sellerStatus !== 'APPROVED')) {
    return (
      <div className="page-wrap py-16">
        <div className="surface mx-auto max-w-lg p-8 text-center">
          <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-amber-100 text-amber-600">
            <ShieldAlert className="size-6" />
          </div>
          <h1 className="text-lg font-bold text-brand-950">Seller approval required</h1>
          <p className="mt-2 text-sm text-slate-600">
            {profile.sellerStatus === 'PENDING'
              ? 'Your seller application is still under review by our admin team.'
              : profile.sellerStatus === 'SUSPENDED'
                ? 'Your seller account is currently suspended. Please contact support.'
                : profile.sellerStatus === 'REJECTED'
                  ? 'Your previous seller application was not approved. You can review the notes and reapply.'
                  : 'Apply to become a verified seller to open your seller hub.'}
          </p>
          <button
            type="button"
            onClick={() => router.push('/dashboard/seller/apply')}
            className="mt-5 text-sm font-semibold text-brand-700 hover:underline"
          >
            View seller application
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
