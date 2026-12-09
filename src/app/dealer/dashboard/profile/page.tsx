"use client";

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Canonical Profile entry for Dealer workspace: redirects to /profile
 * while preserving the active BROKER role (matching Owner & Buyer).
 */
export default function DealerProfileRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/profile');
  }, [router]);

  return null;
}
