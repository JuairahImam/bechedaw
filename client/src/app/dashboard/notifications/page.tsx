import { Suspense } from 'react';

import { NotificationsView } from '@/components/dashboard/notifications-view';
import { LoadingBlock } from '@/components/ui/feedback';

export const metadata = { title: 'Notifications' };

export default function NotificationsPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading notifications…" className="py-20" />}>
      <NotificationsView />
    </Suspense>
  );
}
