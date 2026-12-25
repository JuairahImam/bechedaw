import { Suspense } from 'react';

import { AssistantView } from '@/components/assistant/assistant-view';
import { LoadingBlock } from '@/components/ui/feedback';

export const metadata = { title: 'AI Assistant' };

export default function AssistantPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading assistant…" className="py-20" />}>
      <AssistantView />
    </Suspense>
  );
}
