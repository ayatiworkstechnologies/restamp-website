import type { ReactNode } from 'react';
import DealerUnavailableNotice from '@/components/dealer/DealerUnavailableNotice';
import { DEALER_ENABLED } from '@/lib/features';

export default function DealerRouteLayout({ children }: { children: ReactNode }) {
  if (!DEALER_ENABLED) {
    return <DealerUnavailableNotice />;
  }
  return children;
}
