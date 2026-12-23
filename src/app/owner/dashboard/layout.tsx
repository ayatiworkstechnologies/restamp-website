"use client";

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { clearProfile, formatPhoneDisplay, getProfile, type Profile } from '@/lib/profile';
import { asRole, fetchMe, logoutSession, normalizeRoles, selectRoleAndConfirm } from '@/lib/api/auth';
import { getSession } from '@/lib/api/session';
import { NotificationBell } from '@/components/common/notification-bell';
import FindPropertyLink from '@/components/common/FindPropertyLink';
import { OWNER_ADD_PROPERTY_HREF } from '@/lib/listPropertyNav';
import { getMySubscriptions } from '@/lib/api/subscriptions';
import {
  formatOwnerPostsRemaining,
  getSubscription,
  OWNER_PLAN_CHANGE_EVENT,
  syncOwnerSubscription,
  type OwnerSubscription,
} from '@/lib/ownerPlan';
import { Building2, CreditCard, MessageSquareText, Crown, Headset, LayoutDashboard, LogOut, Menu, PlusCircle, UserRound, X, type LucideIcon } from 'lucide-react';

const nav: { label: string; href: string; icon: LucideIcon }[] = [
  { label: 'Dashboard', href: '/owner/dashboard', icon: LayoutDashboard },
  { label: 'My Properties', href: '/owner/dashboard/properties', icon: Building2 },
  { label: 'Add Property', href: OWNER_ADD_PROPERTY_HREF, icon: PlusCircle },
  { label: 'Leads', href: '/owner/dashboard/leads', icon: MessageSquareText },
  // Site visits live inside Leads (as in the mobile app); /owner/dashboard/visits is kept.
  { label: 'Plan & Payments', href: '/owner/dashboard/payments', icon: CreditCard },
  // Owners use the canonical account Profile (same page as Buyer/Dealer).
  { label: 'Profile', href: '/profile', icon: UserRound },
  { label: 'Contact Us', href: '/owner/dashboard/contact', icon: Headset },
];

export default function OwnerDashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [me, setMe] = useState<Profile | null>(null);
  const [sub, setSub] = useState<OwnerSubscription | null>(null);
  const [listingsRemaining, setListingsRemaining] = useState<number | null | undefined>(undefined);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);

  // Authenticated, entitled Owners enter Owner Studio directly; unentitled accounts
  // are redirected to Owner payment and never render the dashboard.
  useEffect(() => {
    const profile = getProfile();
    const session = getSession();
    const qs = typeof window !== 'undefined' ? window.location.search : '';
    const loginHref = `/login?role=owner&next=${encodeURIComponent(`${pathname || OWNER_ADD_PROPERTY_HREF}${qs}`)}`;
    if (!profile || !session) return router.replace(loginHref);
    let cancelled = false;
    fetchMe()
      .then(async (backendMe) => {
        if (cancelled) return;
        if (!backendMe.profile_completed) {
          router.replace('/login');
          return;
        }
        const avail = normalizeRoles(backendMe.available_roles);
        if (!avail.includes('OWNER')) {
          router.replace('/owner/payment');
          return;
        }
        if (asRole(backendMe.role) !== 'OWNER') {
          const switched = await selectRoleAndConfirm('OWNER').catch(() => null);
          if (cancelled) return;
          if (!switched || asRole(switched.role) !== 'OWNER') {
            router.replace('/owner/payment');
            return;
          }
        }
        const [subscription, mine] = await Promise.all([
          syncOwnerSubscription().catch(() => getSubscription()),
          getMySubscriptions().catch(() => null),
        ]);
        if (cancelled) return;
        const ownerUsage = mine?.subscriptions?.OWNER?.usage as Record<string, unknown> | undefined;
        setListingsRemaining(
          ownerUsage && typeof ownerUsage.listings_remaining === 'number'
            ? ownerUsage.listings_remaining
            : ownerUsage && ownerUsage.listings_remaining === null
            ? null
            : undefined,
        );
        setMe(getProfile() || profile);
        setSub(subscription ?? null);
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) router.replace(loginHref);
      });
    // Session expired, refused (401) or logged out elsewhere in this tab: back to login.
    const refresh = () => {
      const current = getProfile();
      if (!current) return router.replace(loginHref);
      setMe(current);
    };
    const refreshUsage = () => {
      getMySubscriptions()
        .then((mine) => {
          if (cancelled) return;
          const ownerUsage = mine?.subscriptions?.OWNER?.usage as Record<string, unknown> | undefined;
          setListingsRemaining(
            ownerUsage && typeof ownerUsage.listings_remaining === 'number'
              ? ownerUsage.listings_remaining
              : ownerUsage && ownerUsage.listings_remaining === null
              ? null
              : undefined,
          );
          setSub(getSubscription());
        })
        .catch(() => undefined);
    };
    window.addEventListener('profile-change', refresh);
    window.addEventListener(OWNER_PLAN_CHANGE_EVENT, refreshUsage);
    return () => {
      cancelled = true;
      window.removeEventListener('profile-change', refresh);
      window.removeEventListener(OWNER_PLAN_CHANGE_EVENT, refreshUsage);
    };
  }, [pathname, router]);

  useEffect(() => setOpen(false), [pathname]);

  if (!me || !ready) {
    return <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-400">Loading your dashboard...</div>;
  }

  const logout = async () => {
    await logoutSession();
    router.push('/login?role=owner');
  };

  const sidebar = (
    <aside className="flex h-full w-64 flex-col border-r border-slate-100 bg-white">
      <Link href="/" className="flex items-center gap-2 px-6 py-5">
        <Image src="/restamp-logo.svg" alt="Restamp" width={149} height={40} className="h-10 w-auto" />
      </Link>
      <p className="px-6 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Owner Studio</p>
      <nav className="flex-1 space-y-1 px-3">
        {nav.map(({ label, href, icon: Icon }) => {
          const active = href === '/owner/dashboard' ? pathname === href : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                active ? 'bg-sky-50 text-[#087ed9]' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon size={18} />
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="bg-gradient-to-br from-sky-50 to-white border border-sky-100 text-slate-900 m-3 rounded-xl p-4" data-testid="sidebar-owner-plan-card">
        <div className="flex items-center gap-2 text-xs font-semibold text-sky-600">
          <Crown size={14} /> {sub ? sub.planName : 'No Active Plan'}
        </div>
        {sub && (
          <p className="mt-1.5 text-xs font-bold text-slate-800" data-testid="sidebar-owner-posts-remaining">
            {formatOwnerPostsRemaining(listingsRemaining)}
          </p>
        )}
        <p className="mt-1 text-[11px] text-slate-500">
          {!sub
            ? 'Activate a plan to publish new property listings.'
            : sub.expiresAt
            ? `Valid till ${new Date(sub.expiresAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`
            : 'Valid until deal closed'}
        </p>
        <Link href="/owner/payment" className="mt-3 block rounded-lg bg-[#087ed9] py-1.5 text-center text-xs font-semibold text-white hover:bg-sky-600 transition">
          {sub ? 'Upgrade plan' : 'Choose a plan'}
        </Link>
      </div>
      <button
        type="button"
        onClick={logout}
        className="mx-3 mb-4 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-500 hover:bg-red-50 hover:text-red-600 transition cursor-pointer"
      >
        <LogOut size={18} /> Logout
      </button>
    </aside>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      <div className="sticky top-0 hidden h-screen lg:block">{sidebar}</div>
      {open && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          {sidebar}
          <button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="flex-1 bg-black/40" />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-100 bg-white/90 px-4 py-3 backdrop-blur sm:px-8">
          <button type="button" aria-label="Open menu" onClick={() => setOpen(true)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden cursor-pointer">
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
          <p className="text-sm text-slate-500">
            Welcome back, <span className="font-semibold text-slate-900">{me.name || me.email || formatPhoneDisplay(me.mobile)}</span>
          </p>
          <div className="flex items-center gap-2">
            <FindPropertyLink data-testid="dashboard-find-property-btn" />
            {/* Current account type indicator (read-only), same as the main header */}
            <span
              data-testid="dashboard-account-type-indicator"
              title="You are using Restamp as Owner"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1.5 text-xs font-semibold text-[#087ed9]"
            >
              <Building2 size={14} aria-hidden="true" />
              Owner
            </span>
            <NotificationBell profile={me} />
            <Link href="/profile" className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-50 text-sm font-bold text-[#087ed9]">
              {(me.name || 'O').charAt(0).toUpperCase()}
            </Link>
          </div>
        </header>
        <main className="px-4 py-6 sm:px-8 sm:py-8">{children}</main>
      </div>
    </div>
  );
}
