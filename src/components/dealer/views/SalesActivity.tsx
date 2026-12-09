"use client";

// Sales Hub activity tabs, as in the Restamp app's dealer "Buyer Leads"
// screen: the dealer's own activity with owner properties in their areas.
import { useMemo } from 'react';
import Link from 'next/link';
import { CalendarClock, ChevronRight, Eye, Heart, MessageSquare, Phone, type LucideIcon } from 'lucide-react';
import type { Property } from '@/data/properties';
import { useBuyerActivity, type ActivityEntry, type VisitEntry } from '@/lib/activity';
import { toggleWishlist, useSavedListings } from '@/lib/wishlist';
import { dealerCard } from '@/app/dealer/dashboard/ui';

export type ActivityTab = 'wishlist' | 'calls' | 'messages' | 'visits' | 'viewed';

export const ACTIVITY_TABS: { key: ActivityTab; label: string; icon: LucideIcon; emptyTitle: string; emptyText: string }[] = [
  { key: 'wishlist', label: 'Wishlist', icon: Heart, emptyTitle: 'Nothing saved yet', emptyText: 'Tap the heart on a property to keep it here.' },
  { key: 'calls', label: 'Calls', icon: Phone, emptyTitle: 'No calls yet', emptyText: 'Properties where you call the owner will appear here.' },
  { key: 'messages', label: 'Messages', icon: MessageSquare, emptyTitle: 'No messages yet', emptyText: 'Owners you message about a property will appear here so you can follow up.' },
  { key: 'visits', label: 'Visits', icon: CalendarClock, emptyTitle: 'No site visits yet', emptyText: 'Open a property and tap Schedule Visit to book one.' },
  { key: 'viewed', label: 'Viewed', icon: Eye, emptyTitle: 'Nothing viewed yet', emptyText: 'Properties you open will appear here so you can find them again.' },
];

const fmt = (iso: string) =>
  iso
    ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
    : '';

/** Counts and lists for each activity tab from the backend, with loading & error state. */
export function useSalesActivity() {
  const { status: activityStatus, error: activityError, calls, messages, visits, viewed, reload: reloadActivity } = useBuyerActivity();
  const { items: wishlist, state: wishlistState, error: wishlistError, retry: retryWishlist } = useSavedListings();
  return useMemo(() => {
    const lists = { wishlist, calls, messages, visits, viewed };
    const counts: Record<ActivityTab, number> = {
      wishlist: lists.wishlist.length,
      calls: lists.calls.length,
      messages: lists.messages.length,
      visits: lists.visits.length,
      viewed: lists.viewed.length,
    };
    return {
      lists,
      counts,
      activityStatus,
      activityError,
      reloadActivity,
      wishlistState,
      wishlistError,
      retryWishlist,
    };
  }, [wishlist, calls, messages, visits, viewed, activityStatus, activityError, reloadActivity, wishlistState, wishlistError, retryWishlist]);
}

export function SalesActivityPanel({
  tab,
  lists,
  activityStatus = 'ready',
  activityError = '',
  onRetryActivity,
  wishlistState = 'ready',
  wishlistError = '',
  onRetryWishlist,
}: {
  tab: ActivityTab;
  lists: ReturnType<typeof useSalesActivity>['lists'];
  activityStatus?: 'loading' | 'ready' | 'guest' | 'error';
  activityError?: string;
  onRetryActivity?: () => void;
  wishlistState?: 'loading' | 'ready' | 'guest' | 'error';
  wishlistError?: string;
  onRetryWishlist?: () => void;
}) {
  const meta = ACTIVITY_TABS.find((t) => t.key === tab)!;
  const items = lists[tab];
  const isWishlist = tab === 'wishlist';
  const currentStatus = isWishlist ? wishlistState : activityStatus;
  const currentError = isWishlist ? wishlistError : activityError;
  const currentRetry = isWishlist ? onRetryWishlist : onRetryActivity;

  if (currentStatus === 'loading' && items.length === 0) {
    return (
      <div className="space-y-3" data-testid="dealer-activity-loading">
        {[1, 2, 3].map((n) => (
          <div key={n} className={`${dealerCard} h-20 animate-pulse bg-slate-100`} />
        ))}
      </div>
    );
  }

  if (currentStatus === 'error') {
    return (
      <div className={`${dealerCard} px-6 py-12 text-center space-y-3`} data-testid="dealer-activity-error">
        <p className="font-bold text-rose-700">Could not load {meta.label.toLowerCase()}</p>
        <p className="mx-auto max-w-md text-sm text-slate-500">
          {currentError || 'Something went wrong while fetching your activity from the server.'}
        </p>
        {currentRetry && (
          <button
            type="button"
            onClick={currentRetry}
            data-testid="dealer-activity-retry"
            className="inline-flex h-10 items-center rounded-full bg-[#087ed9] px-5 text-xs font-bold text-white hover:bg-sky-600 cursor-pointer"
          >
            Retry
          </button>
        )}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className={`${dealerCard} px-6 py-14 text-center`} data-testid="dealer-activity-empty">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-400">
          <meta.icon size={24} />
        </div>
        <h2 className="mt-4 font-bold text-slate-900">{meta.emptyTitle}</h2>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">{meta.emptyText}</p>
        <Link href="/dealer/dashboard/properties" className="mt-5 inline-flex h-11 items-center gap-1 rounded-full bg-[#087ed9] px-5 text-sm font-semibold text-white hover:bg-sky-600">
          Browse Covered Properties <ChevronRight size={16} />
        </Link>
      </div>
    );
  }

  if (tab === 'wishlist') {
    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {lists.wishlist.map((p) => (
          <PropertyTile key={p.id} property={p}>
            <button
              type="button"
              onClick={() => toggleWishlist(p)}
              aria-label={`Remove ${p.name} from wishlist`}
              className="absolute right-3 top-3 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/95 text-rose-500 shadow-sm hover:bg-white"
            >
              <Heart size={16} fill="currentColor" />
            </button>
          </PropertyTile>
        ))}
      </div>
    );
  }

  if (tab === 'viewed') {
    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {lists.viewed.map((e, i) => (
          <PropertyTile key={`${e.propertyId}-${i}`} property={e.property} caption={`Viewed · ${fmt(e.at)}`} />
        ))}
      </div>
    );
  }

  if (tab === 'visits') {
    return (
      <div className={`${dealerCard} divide-y divide-slate-100 overflow-hidden`}>
        {lists.visits.map((v: VisitEntry) => (
          <article key={v.id} className="flex items-center gap-4 px-4 py-3.5 transition hover:bg-slate-50">
            <Link href={`/properties/${v.property.id}`} className="shrink-0">
            {(() => {
              const imgSrc = validImageSrc(v.property.image);
              return imgSrc ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={imgSrc} alt="" className="h-14 w-14 rounded-xl bg-slate-100 object-cover" />
              ) : (
                <div className="h-14 w-14 rounded-xl bg-slate-100" />
              );
            })()}
            </Link>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3">
                <Link href={`/properties/${v.property.id}`} className="truncate text-sm font-semibold text-slate-900 hover:text-[#087ed9]">
                  {v.property.name}
                </Link>
                <span className="shrink-0 text-xs text-slate-400">{fmt(v.scheduledAt)}</span>
              </div>
              <p className="mt-0.5 truncate text-xs text-slate-500">{v.ownerName}</p>
              <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                <CalendarClock size={12} /> {v.status}
              </p>
            </div>
            <Link
              href={`/properties/${v.property.id}`}
              className="shrink-0 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#087ed9] hover:border-[#087ed9]"
            >
              View
            </Link>
          </article>
        ))}
      </div>
    );
  }

  // calls & messages
  const rows = lists[tab] as ActivityEntry[];
  return (
    <div className={`${dealerCard} divide-y divide-slate-100 overflow-hidden`}>
      {rows.map((e, i) => (
        <article key={`${e.at}-${e.propertyId}-${i}`} className="flex items-center gap-4 px-4 py-3.5 transition hover:bg-slate-50">
          <Link href={`/properties/${e.property.id}`} className="shrink-0">
            {(() => {
              const imgSrc = validImageSrc(e.property.image);
              return imgSrc ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={imgSrc} alt="" className="h-14 w-14 rounded-xl bg-slate-100 object-cover" />
              ) : (
                <div className="h-14 w-14 rounded-xl bg-slate-100" />
              );
            })()}
          </Link>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3">
              <Link href={`/properties/${e.property.id}`} className="truncate text-sm font-semibold text-slate-900 hover:text-[#087ed9]">
                {e.property.name}
              </Link>
              <span className="shrink-0 text-xs text-slate-400">{fmt(e.at)}</span>
            </div>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {e.property.locality || e.property.city || 'Chennai'} {e.property.price ? `· ${e.property.price}` : ''}
            </p>
            {tab === 'messages' && e.details?.message && (
              <p className="mt-1 truncate text-xs text-slate-600">{e.details.message}</p>
            )}
          </div>
          <Link
            href={`/properties/${e.property.id}`}
            className="shrink-0 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#087ed9] hover:border-[#087ed9]"
          >
            Open
          </Link>
        </article>
      ))}
    </div>
  );
}

function validImageSrc(src: string | null | undefined): string | null {
  if (typeof src !== 'string') return null;
  const trimmed = src.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function PropertyTile({ property: p, caption, children }: { property: Property; caption?: string; children?: React.ReactNode }) {
  const imageSrc = validImageSrc(p.image);
  return (
    <div className={`${dealerCard} relative overflow-hidden`}>
      <Link href={`/properties/${p.id}`} className="block">
        {imageSrc ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={imageSrc} alt="" className="h-40 w-full bg-slate-100 object-cover" loading="lazy" />
        ) : (
          <div
            data-testid="dealer-property-image-placeholder"
            aria-label="No photo available"
            className="flex h-40 w-full items-center justify-center bg-slate-100 text-xs text-slate-400"
          >
            No photo
          </div>
        )}
        <div className="p-4">
          {caption && <p className="mb-1 text-[11px] text-slate-400">{caption}</p>}
          <p className="text-base font-bold text-[#087ed9]">{p.price}</p>
          <p className="truncate font-semibold text-slate-900">{p.name}</p>
          <p className="truncate text-xs text-slate-500">{[p.bhk, p.locality || p.area, p.city].filter(Boolean).join(' · ')}</p>
        </div>
      </Link>
      {children}
    </div>
  );
}
