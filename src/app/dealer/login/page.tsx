import { redirect } from 'next/navigation';
import DealerUnavailableNotice from '@/components/dealer/DealerUnavailableNotice';
import { DEALER_ENABLED } from '@/lib/features';

// The separate dealer login page was removed; dealers sign in on the main login page.
export default async function DealerLoginRedirect({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  if (!DEALER_ENABLED) {
    return <DealerUnavailableNotice />;
  }
  const { next } = await searchParams;
  redirect(next ? `/login?role=dealer&next=${encodeURIComponent(next)}` : '/login?role=dealer');
}
