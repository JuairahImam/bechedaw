import { Suspense } from 'react';

import { SignUpView } from '@/components/auth/sign-up-view';
import { LoadingBlock } from '@/components/ui/feedback';

export const metadata = { title: 'Create account' };

export default function SignUpPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading sign up…" className="py-24" />}>
      <SignUpView />
    </Suspense>
  );
}
