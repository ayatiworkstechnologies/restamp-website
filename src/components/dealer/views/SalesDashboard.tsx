"use client";

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { getProfile } from '@/lib/profile';
import { errorMessage } from '@/lib/api/client';
import { getBrokerDashboard, type BrokerDashboardOut } from '@/lib/api/broker';
import type { DealerPurchasedLocationsResponse } from '@/lib/api/subscriptions';
import { getBrokerPurchasedLocations, type DealerPurchasedLocationOut } from '@/lib/api/subscriptions';
import { formatAreaPinLabel } from '@/lib/agentLocations';
import { useSalesActivity } from '@/components/dealer/views/SalesActivity';
import { dealerCard } from '@/app/dealer/dashboard/ui';
import {
  ArrowRight,
  Building2,
  CalendarClock,
  Heart,
  MapPin,
  MessageSquare,
  Phone,
  RefreshCw,
  Users,
  type LucideIcon,
} from 'lucide-react';

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good Morning' : h < 17 ? 'Good Afternoon' : 'Good Evening';
};

function Stat({ label, value, icon: Icon, href }: { label: string; value: string; icon: LucideIcon; href: string }) {
  return (
    <Link href={href} className={`${dealerCard} group flex items-center gap-4 p-5 transition hover:border-sky-100 hover:shadow-lg`}>
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-sky-50 text-[#087ed9]">
        <Icon size={22} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-2xl font-extrabold tracking-tight text-slate-900">{value}</p>
        <p className="text-xs font-semibold text-slate-500">{label}</p>
      </div>
      <ArrowRight size={16} className="text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-[#087ed9]" />
    </Link>
  );
}

const fmtDate = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

export default function SalesDashboard() {
  const [dashboard, setDashboard] = useState<BrokerDashboardOut | null>(null);
  const [purchased, setPurchased] = useState<DealerPurchasedLocationsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [firstName, setFirstName] = useState('');
  const { lists, counts } = useSalesActivity();

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [dashRes, purRes] = await Promise.all([
        getBrokerDashboard(),
        getBrokerPurchasedLocations(),
      ]);
      setDashboard(dashRes);
      setPurchased(purRes);
    } catch (e) {
      setLoadError(errorMessage(e, 'Could not load Dealer dashboard data. Please retry.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setFirstName((getProfile()?.name || '').split(' ')[0]);
    void load();
    const onSubChange = () => void load();
    window.addEventListener('dealer-subscription-change', onSubChange);
    return () => window.removeEventListener('dealer-subscription-change', onSubChange);
  }, [load]);

  const today = new Date();
  const dateLine = today.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
  const activePins = purchased?.active || [];
  const expiredPins = purchased?.expired || [];
  const hasActive = activePins.length > 0;
  const onlyExpired = !hasActive && expiredPins.length > 0;
  const availableCount = dashboard?.available_property_count;
  const activityTotal = counts.calls + counts.messages + counts.visits;
  const nearestExpiry = activePins[0]?.expires_at ?? null;

  return (
    <div className="space-y-6" data-testid="dealer-my-hub">
      {/* Greeting */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-slate-500">{dateLine}</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {greeting()}, {firstName || 'Dealer'}
          </h1>
        </div>
        <Link href="/dealer/dashboard/leads" className="inline-flex h-11 items-center gap-2 rounded-[16px] bg-[#087ed9] px-5 text-sm font-semibold text-white transition hover:bg-sky-600">
          View Activity &amp; Leads <ArrowRight size={16} />
        </Link>
      </div>

      {loadError && (
        <div
          data-testid="dealer-hub-error"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800"
        >
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-rose-200 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
          >
            <RefreshCw size={13} /> Retry
          </button>
        </div>
      )}

      {!loading && !loadError && !hasActive && !onlyExpired && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-sky-100 bg-sky-50 px-5 py-4" data-testid="dealer-hub-no-plan">
          <div>
            <p className="text-sm font-semibold text-slate-900">No active locations yet.</p>
            <p className="text-xs text-slate-600">Select Area – PIN Code locations to unlock owner properties in your covered areas.</p>
          </div>
          <Link href="/dealer/payment" className="inline-flex h-11 items-center rounded-[16px] bg-[#087ed9] px-5 text-sm font-semibold text-white hover:bg-sky-600">
            Explore Locations
          </Link>
        </div>
      )}

      {!loading && !loadError && onlyExpired && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-amber-200 bg-amber-50 px-5 py-4" data-testid="dealer-hub-expired">
          <div>
            <p className="text-sm font-semibold text-amber-900">Your Dealer PIN locations have expired ({expiredPins.length} expired).</p>
            <p className="text-xs text-amber-800">Repurchase PIN coverage to unlock listings in your micro-markets.</p>
          </div>
          <Link href="/dealer/payment" className="inline-flex h-11 items-center rounded-[16px] bg-amber-600 px-5 text-sm font-semibold text-white hover:bg-amber-700">
            Repurchase Locations
          </Link>
        </div>
      )}

      {/* Welcome hero */}
      <section className="relative overflow-hidden rounded-[20px] bg-[#087ed9] p-6 text-white sm:p-8">
        <div className="absolute -right-10 -top-10 h-48 w-48 rounded-full bg-white/10" />
        <p className="text-sm font-semibold text-sky-100">Dealer My Hub</p>
        <h2 className="mt-2 max-w-xl text-xl font-bold sm:text-2xl" data-testid="dealer-hub-hero-count">
          {loading
            ? 'Loading properties in your covered locations…'
            : typeof availableCount === 'number'
            ? `${availableCount} owner ${availableCount === 1 ? 'property' : 'properties'} live in your covered PINs`
            : 'Explore verified properties across your PIN coverage'}
        </h2>
        <div className="mt-6 grid grid-cols-2 gap-4 border-t border-white/20 pt-5">
          <div>
            <p className="text-xl font-extrabold sm:text-2xl">
              {hasActive ? `${activePins.length} ${activePins.length === 1 ? 'Location' : 'Locations'}` : 'Free Preview'}
            </p>
            <p className="text-xs text-sky-100">
              {hasActive && nearestExpiry ? `Nearest expiry ${fmtDate(nearestExpiry)}` : onlyExpired ? 'Expired coverage' : 'No active PIN plan'}
            </p>
          </div>
          <div>
            <p className="text-xl font-extrabold sm:text-2xl">{counts.wishlist}</p>
            <p className="text-xs text-sky-100">saved properties</p>
          </div>
        </div>
      </section>

      {/* Metrics */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Stat
          label="Available Properties"
          value={loading ? '…' : typeof availableCount === 'number' ? String(availableCount) : '—'}
          icon={Building2}
          href="/dealer/dashboard/properties"
        />
        <Stat
          label="My Activity (Calls · Messages · Visits)"
          value={String(activityTotal)}
          icon={Users}
          href="/dealer/dashboard/leads"
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        {/* Recent Dealer Activity */}
        <section className={`${dealerCard} p-5 sm:p-6 xl:col-span-2`}>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-bold text-slate-900">Recent Activity</h2>
              <p className="text-xs text-slate-500">
                {counts.wishlist} saved · {counts.calls} calls · {counts.messages} messages · {counts.visits} visits
              </p>
            </div>
            <Link href="/dealer/dashboard/leads" className="inline-flex items-center gap-1 text-sm font-semibold text-[#087ed9] hover:underline">
              Open Leads &amp; Activity <ArrowRight size={14} />
            </Link>
          </div>

          {activityTotal === 0 && counts.wishlist === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
              No recent activity yet. Browse properties in your covered PINs to save, call, message, or schedule visits.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {lists.messages.slice(0, 3).map((m, idx) => (
                <li key={`msg-${m.propertyId}-${idx}`} className="flex items-center justify-between gap-3 py-3 text-xs">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-50 text-[#087ed9]">
                      <MessageSquare size={15} />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">{m.property.name}</p>
                      <p className="truncate text-slate-500">{m.details?.message || 'Enquiry sent'}</p>
                    </div>
                  </div>
                  <Link href={`/properties/${m.property.id}`} className="shrink-0 font-bold text-[#087ed9] hover:underline">
                    View
                  </Link>
                </li>
              ))}
              {lists.calls.slice(0, 2).map((c, idx) => (
                <li key={`call-${c.propertyId}-${idx}`} className="flex items-center justify-between gap-3 py-3 text-xs">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
                      <Phone size={15} />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">{c.property.name}</p>
                      <p className="truncate text-slate-500">Called owner · {c.property.locality || c.property.city}</p>
                    </div>
                  </div>
                  <Link href={`/properties/${c.property.id}`} className="shrink-0 font-bold text-[#087ed9] hover:underline">
                    View
                  </Link>
                </li>
              ))}
              {lists.visits.slice(0, 2).map((v) => (
                <li key={`visit-${v.id}`} className="flex items-center justify-between gap-3 py-3 text-xs">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-700">
                      <CalendarClock size={15} />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">{v.property.name}</p>
                      <p className="truncate text-slate-500">Site Visit · {v.status}</p>
                    </div>
                  </div>
                  <Link href={`/properties/${v.property.id}`} className="shrink-0 font-bold text-[#087ed9] hover:underline">
                    View
                  </Link>
                </li>
              ))}
              {counts.calls + counts.messages + counts.visits === 0 &&
                lists.wishlist.slice(0, 3).map((w) => (
                  <li key={`wish-${w.id}`} className="flex items-center justify-between gap-3 py-3 text-xs">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600">
                        <Heart size={15} />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900">{w.name}</p>
                        <p className="truncate text-slate-500">Saved property · {w.locality || w.city}</p>
                      </div>
                    </div>
                    <Link href={`/properties/${w.id}`} className="shrink-0 font-bold text-[#087ed9] hover:underline">
                      View
                    </Link>
                  </li>
                ))}
            </ul>
          )}
        </section>

        {/* Purchased PIN Locations Card */}
        <section className="bg-gradient-to-br from-sky-50 to-white border border-sky-100 text-slate-900 flex flex-col rounded-[16px] p-6" data-testid="dealer-hub-plan-card">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-sky-600">Dealer PIN Coverage</p>
            <span className="rounded-full bg-white border border-sky-200 px-2.5 py-0.5 text-[11px] font-bold text-[#087ed9]">
              {activePins.length} Active
            </span>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {activePins.length === 0 ? (
              <p className="text-xs text-slate-500">No active PIN codes yet.</p>
            ) : (
              <>
                {activePins.slice(0, 5).map((p) => (
                  <span
                    key={p.subscription_record_id}
                    className="inline-flex items-center gap-1 rounded-full bg-white border border-sky-100 px-2.5 py-1 text-xs font-semibold text-slate-800"
                  >
                    <MapPin size={11} className="text-[#087ed9]" /> {formatAreaPinLabel(p)}
                  </span>
                ))}
                {activePins.length > 5 && (
                  <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-slate-500">
                    +{activePins.length - 5} more
                  </span>
                )}
              </>
            )}
          </div>

          <div className="mt-auto pt-6 space-y-2">
            <Link
              href="/dealer/dashboard/payments"
              className="inline-flex w-full h-10 items-center justify-center rounded-[14px] border border-sky-200 bg-white text-xs font-bold text-[#087ed9] transition hover:bg-sky-50"
            >
              View Purchased Locations &amp; History
            </Link>
            <Link
              href="/dealer/payment"
              className="inline-flex w-full h-11 items-center justify-center rounded-[16px] bg-[#087ed9] text-sm font-semibold text-white transition hover:bg-sky-600"
            >
              {hasActive ? 'Add More Locations' : 'Explore Locations'}
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
