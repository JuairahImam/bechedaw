import { Suspense } from 'react';

import { SignInView } from '@/components/auth/sign-in-view';
import { LoadingBlock } from '@/components/ui/feedback';

export const metadata = { title: 'Sign in' };

export default function SignInPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading sign in…" className="py-24" />}>
      <SignInView />
    </Suspense>
  );
}
