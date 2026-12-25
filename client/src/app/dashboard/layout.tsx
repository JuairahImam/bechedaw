import { Suspense, type ReactNode } from 'react';

import { DashboardShell } from '@/components/layout/dashboard-shell';
import { LoadingBlock } from '@/components/ui/feedback';

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<LoadingBlock label="Opening dashboard…" className="py-24" />}>
      <DashboardShell>{children}</DashboardShell>
    </Suspense>
  );
}
