"use client";

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import PostPropertyWizard from '@/components/owner/PostPropertyWizard';
import { asRole, fetchMe, normalizeRoles } from '@/lib/api/auth';
import { getSession, type BackendRole } from '@/lib/api/session';
import { DEALER_ENABLED } from '@/lib/features';
import { ShieldAlert } from 'lucide-react';

export default function PostPropertyScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const rawPurpose = searchParams.get('purpose');
  const rawCategory = searchParams.get('category');
  const rawType = searchParams.get('type') ?? undefined;

  const [accessState, setAccessState] = useState<'checking' | 'allowed' | 'forbidden'>('checking');
  const [currentRole, setCurrentRole] = useState<BackendRole | null>(null);
  const [canSwitchToOwner, setCanSwitchToOwner] = useState(false);

  useEffect(() => {
    const session = getSession();
    const qs = searchParams.toString();
    const currentPath = `${pathname || '/sell'}${qs ? `?${qs}` : ''}`;
    if (!session) {
      router.replace(`/login?role=owner&next=${encodeURIComponent(currentPath)}`);
      return;
    }

    let cancelled = false;
    fetchMe()
      .then((me) => {
        if (cancelled) return;
        const role = asRole(me.role);
        setCurrentRole(role);
        setCanSwitchToOwner(normalizeRoles(me.available_roles).includes('OWNER'));
        setAccessState(role === 'OWNER' ? 'allowed' : 'forbidden');
      })
      .catch(() => {
        if (cancelled) return;
        const latest = getSession();
        if (!latest) {
          router.replace(`/login?role=owner&next=${encodeURIComponent(currentPath)}`);
          return;
        }
        setCurrentRole(latest.role);
        setCanSwitchToOwner(latest.availableRoles.includes('OWNER'));
        setAccessState(latest.role === 'OWNER' ? 'allowed' : 'forbidden');
      });

    return () => {
      cancelled = true;
    };
  }, [pathname, router, searchParams]);

  const initialPurpose =
    rawPurpose === 'Rent'
      ? 'Rent'
      : rawPurpose === 'Resale'
      ? 'Resale'
      : rawPurpose === 'Lease'
      ? 'Lease'
      : 'Sell';

  const initialCategory =
    rawCategory === 'Commercial' || rawPurpose === 'Commercial'
      ? 'Commercial'
      : 'Residential';

  if (accessState === 'checking') {
    return (
      <div className="bg-[#f8fafc] min-h-[70vh] flex items-center justify-center px-4 text-sm text-slate-400">
        Checking Property Studio access...
      </div>
    );
  }

  if (accessState === 'forbidden') {
    const dashboardHref = DEALER_ENABLED && currentRole === 'BROKER' ? '/dealer/dashboard' : '/';
    return (
      <div className="bg-[#f8fafc] min-h-[70vh] py-16 px-4 flex items-center justify-center">
        <div
          data-testid="sell-owner-only-guard"
          className="max-w-lg w-full rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm space-y-4"
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-50 text-amber-600">
            <ShieldAlert size={26} />
          </div>
          <h1 className="text-xl font-extrabold text-slate-900">Owner Account Required</h1>
          <p className="text-sm text-slate-500">
            Posting properties is restricted to Owner accounts. Switch to your Owner workspace in Profile or return to your home screen.
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            {canSwitchToOwner && (
              <Link
                href="/profile"
                className="inline-flex items-center justify-center rounded-xl bg-[#087ed9] px-5 h-11 text-xs font-bold text-white hover:bg-[#0070c9] transition"
              >
                Change account type in Profile
              </Link>
            )}
            <Link
              href={dashboardHref}
              className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-5 h-11 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
            >
              {DEALER_ENABLED && currentRole === 'BROKER' ? 'Go to Dealer Console' : 'Back to Home'}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#f8fafc] min-h-screen py-10 sm:py-14 md:py-16">
      <div className="container-site max-w-5xl">
        {/* Header matching user's design reference */}
        <div className="mb-7 sm:mb-9">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-slate-500 mb-2">
            PROPERTY STUDIO
          </p>
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight text-slate-900 leading-tight">
            Complete your property listing
          </h1>
          <p className="mt-2 text-sm sm:text-base text-slate-500 leading-relaxed max-w-2xl">
            Provide accurate location, specifications, and pricing below to publish your listing.
          </p>
        </div>

        {/* Clean White Studio Card */}
        <div className="rounded-[28px] sm:rounded-[36px] border border-slate-200/90 bg-white p-5 sm:p-8 md:p-10 shadow-[0_4px_24px_rgba(0,0,0,0.03)]">
          <PostPropertyWizard
            initialPurpose={initialPurpose}
            initialCategory={initialCategory}
            initialPropertyType={rawType}
            doneHref="/owner/dashboard/properties"
            doneLabel="View my properties"
          />
        </div>
      </div>
    </div>
  );
}
