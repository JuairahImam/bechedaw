import { Suspense } from 'react';

import { ProfileView } from '@/components/dashboard/profile-view';
import { LoadingBlock } from '@/components/ui/feedback';

export const metadata = { title: 'Profile Settings' };

export default function ProfilePage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading profile…" className="py-20" />}>
      <ProfileView />
    </Suspense>
  );
}
