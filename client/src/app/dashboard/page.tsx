import { Suspense } from 'react';

import { DashboardOverview } from '@/components/dashboard/dashboard-overview';
import { LoadingBlock } from '@/components/ui/feedback';

export const metadata = { title: 'Dashboard' };

export default function DashboardPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading overview…" className="py-20" />}>
      <DashboardOverview />
    </Suspense>
  );
}
