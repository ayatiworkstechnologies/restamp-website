"use client";

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { MapPin, Settings2 } from 'lucide-react';
import { ACTIVITY_TABS, SalesActivityPanel, useSalesActivity, type ActivityTab } from '@/components/dealer/views/SalesActivity';
import { getBrokerPurchasedLocations, type DealerPurchasedLocationOut } from '@/lib/api/subscriptions';
import { formatAreaPinLabel } from '@/lib/agentLocations';
import type { Property } from '@/data/properties';

function inLocation(loc: DealerPurchasedLocationOut, p: Property): boolean {
  const hay = [p.locality, p.area, p.address, p.city].filter(Boolean).join(' ').toLowerCase();
  if (loc.pincode && hay.includes(loc.pincode.toLowerCase())) return true;
  if (loc.primary_name && hay.includes(loc.primary_name.toLowerCase())) return true;
  return (loc.localities || []).some((l) => l && hay.includes(l.toLowerCase()));
}

/** Dealer Leads & My Activity: mirrors mobile DealerLeadsScreen -> SavedScreen. */
export default function SalesLeads() {
  const {
    lists,
    activityStatus,
    activityError,
    reloadActivity,
    wishlistState,
    wishlistError,
    retryWishlist,
  } = useSalesActivity();
  const initial = useSearchParams().get('tab');
  const [tab, setTab] = useState<ActivityTab>(ACTIVITY_TABS.some((t) => t.key === initial) ? (initial as ActivityTab) : 'wishlist');
  const [activePins, setActivePins] = useState<DealerPurchasedLocationOut[]>([]);
  const [selectedPin, setSelectedPin] = useState<string>('all');

  useEffect(() => {
    getBrokerPurchasedLocations()
      .then((res) => setActivePins(res.active || []))
      .catch(() => setActivePins([]));
  }, []);

  const selectedLoc = useMemo(
    () => activePins.find((p) => p.pincode === selectedPin) || null,
    [activePins, selectedPin],
  );

  const filtered = useMemo(() => {
    if (!selectedLoc) return lists;
    return {
      wishlist: lists.wishlist.filter((p) => inLocation(selectedLoc, p)),
      calls: lists.calls.filter((e) => inLocation(selectedLoc, e.property)),
      messages: lists.messages.filter((e) => inLocation(selectedLoc, e.property)),
      visits: lists.visits.filter((e) => inLocation(selectedLoc, e.property)),
      viewed: lists.viewed.filter((e) => inLocation(selectedLoc, e.property)),
    };
  }, [lists, selectedLoc]);

  return (
    <div className="space-y-6" data-testid="dealer-leads-activity">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Leads &amp; Activity</h1>
        <p className="mt-1 text-sm text-slate-500">Your saved homes, calls, messages, visits and viewed properties across covered PINs.</p>
      </div>

      {/* My locations */}
      <section className="rounded-2xl border border-slate-100 bg-white p-4 shadow-[0_3px_18px_#15223d06]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <MapPin size={16} className="text-[#087ed9]" /> My locations
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-500">{activePins.length}</span>
          </p>
          <Link href="/dealer/payment" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#087ed9] hover:underline">
            <Settings2 size={13} /> {activePins.length ? 'Add / Manage locations' : 'Choose locations'}
          </Link>
        </div>
        {activePins.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">You have no active PIN-code coverage yet. Choose Area – PIN Code locations to filter activity by area.</p>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            <Chip on={selectedPin === 'all'} onClick={() => setSelectedPin('all')}>All my areas</Chip>
            {activePins.map((a) => (
              <Chip key={a.subscription_record_id} on={selectedPin === a.pincode} onClick={() => setSelectedPin(a.pincode)}>
                {formatAreaPinLabel(a)}
              </Chip>
            ))}
          </div>
        )}
      </section>

      <div className="overflow-x-auto border-b border-slate-200">
        <div role="tablist" aria-label="Sales Hub" className="flex min-w-max gap-6">
          {ACTIVITY_TABS.map((t) => {
            const on = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setTab(t.key)}
                className={`relative flex cursor-pointer items-center gap-2 px-1 pb-3 text-[15px] transition ${on ? 'font-bold text-[#2563EB]' : 'font-medium text-slate-500 hover:text-slate-800'}`}
              >
                {t.label}
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${on ? 'bg-[#EFF6FF] text-[#2563EB] ring-1 ring-[#BFDBFE]' : 'bg-slate-100 text-slate-500'}`}>{filtered[t.key].length}</span>
                {on && <span className="absolute inset-x-0 bottom-0 h-[3px] rounded-full bg-[#2563EB]" />}
              </button>
            );
          })}
        </div>
      </div>

      <SalesActivityPanel
        tab={tab}
        lists={filtered}
        activityStatus={activityStatus}
        activityError={activityError}
        onRetryActivity={reloadActivity}
        wishlistState={wishlistState}
        wishlistError={wishlistError}
        onRetryWishlist={retryWishlist}
      />
    </div>
  );
}

function Chip({ on, onClick, title, children }: { on: boolean; onClick: () => void; title?: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-pressed={on}
      className={`inline-flex cursor-pointer items-center rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
        on ? 'bg-[#087ed9] text-white' : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300'
      }`}
    >
      {children}
    </button>
  );
}
