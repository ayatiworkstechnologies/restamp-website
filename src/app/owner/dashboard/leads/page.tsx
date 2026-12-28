"use client";

/**
 * Owner Leads (mobile OwnerLeadsScreen parity), fully backend-driven:
 *   GET /owner/leads (all pages, optional ?listing=<id> → property_listing_id),
 *   GET /owner/visits (for the Visit tab + visit summary), GET /owner/listings
 *   (property picker + "why can't I propose a visit").
 * Tabs: All / New / Contacted / Visit / Closed. Mobile's "Negotiating" and
 * "Views" have no backend data, so they are not shown (no fake numbers).
 */
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CalendarClock, CircleCheck, Eye, Loader2, MessageSquareText, Search, X } from 'lucide-react';
import RoleTag from '@/components/common/RoleTag';
import { errorMessage } from '@/lib/api/client';
import {
  listAllOwnerLeads,
  listAllOwnerListings,
  listAllOwnerVisits,
  type OwnerLeadOut,
  type OwnerListingOut,
  type OwnerVisitOut,
} from '@/lib/api/owner';
import { buyerName, formatDateTime, openVisitFor, visitBlockedReason, visitLabel } from '@/lib/leadCore';
import { CloseLeadDialog, ContactActions, ProposeVisitDialog, secondaryBtn } from '@/components/owner/leads/LeadDialogs';
import { IconTip, OverflowMenu, iconBtn, iconBtnOff, iconBtnPrimary } from '@/components/owner/leads/RowActions';
import { card } from '../ui';

type Tab = 'All' | 'New' | 'Contacted' | 'Visit' | 'Closed';
const TABS: Tab[] = ['All', 'New', 'Contacted', 'Visit', 'Closed'];
type Sort = 'recent' | 'oldest' | 'activity';
const PAGE = 12;

const statusTone: Record<string, string> = {
  NEW: 'bg-sky-50 text-[#087ed9]',
  CONTACTED: 'bg-violet-50 text-violet-700',
  CLOSED: 'bg-emerald-50 text-emerald-700',
};
const statusText = (s: string) => (s === 'NEW' ? 'New' : s === 'CONTACTED' ? 'Contacted' : s === 'CLOSED' ? 'Closed' : s);
const ts = (v: string | null) => (v ? Date.parse(/[zZ]|[+-]\d{2}:\d{2}$/.test(v) ? v : `${v}Z`) || 0 : 0);

export default function OwnerLeadsPage() {
  return (
    <Suspense fallback={null}>
      <OwnerLeadsView />
    </Suspense>
  );
}

function OwnerLeadsView() {
  const router = useRouter();
  const rawListing = useSearchParams().get('listing');
  const parsed = rawListing ? Number(rawListing) : NaN;
  const listingId = Number.isInteger(parsed) && parsed > 0 ? parsed : null;

  const [leads, setLeads] = useState<OwnerLeadOut[]>([]);
  const [visits, setVisits] = useState<OwnerVisitOut[]>([]);
  const [listings, setListings] = useState<OwnerListingOut[]>([]);
  const [state, setState] = useState<{ kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready' }>({ kind: 'loading' });
  const [tab, setTab] = useState<Tab>('All');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('recent');
  const [page, setPage] = useState(1);
  const [closing, setClosing] = useState<OwnerLeadOut | null>(null);
  const [proposing, setProposing] = useState<OwnerLeadOut | null>(null);

  const reload = useCallback(async () => {
    setState({ kind: 'loading' });
    try {
      const [l, v, p] = await Promise.all([
        listAllOwnerLeads(listingId),
        listAllOwnerVisits(listingId),
        listAllOwnerListings().catch(() => [] as OwnerListingOut[]),
      ]);
      setLeads(l);
      setVisits(v);
      setListings(p);
      setState({ kind: 'ready' });
    } catch (e) {
      setState({ kind: 'error', message: errorMessage(e, 'Could not load your leads.') });
    }
  }, [listingId]);

  useEffect(() => {
    void reload();
  }, [reload]);
  useEffect(() => setPage(1), [tab, query, sort, listingId]);

  const listingById = useMemo(() => new Map(listings.map((l) => [l.listing_id, l])), [listings]);
  const inTab = useCallback(
    (l: OwnerLeadOut, t: Tab) =>
      t === 'All' ||
      (t === 'New' && l.status === 'NEW') ||
      (t === 'Contacted' && l.status === 'CONTACTED') ||
      (t === 'Closed' && l.status === 'CLOSED') ||
      (t === 'Visit' && l.status !== 'CLOSED' && !!openVisitFor(l, visits)),
    [visits],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out = leads.filter(
      (l) =>
        inTab(l, tab) &&
        (!q ||
          [buyerName(l), l.message, l.last_message, l.listing?.title, l.listing?.locality]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
            .includes(q)),
    );
    const key = (l: OwnerLeadOut) => (sort === 'activity' ? Math.max(ts(l.last_message_at), ts(l.created_at)) : ts(l.created_at));
    return out.sort((a, b) => (sort === 'oldest' ? key(a) - key(b) : key(b) - key(a)));
  }, [leads, tab, query, sort, inTab]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const shown = filtered.slice((page - 1) * PAGE, page * PAGE);
  const filterTitle = listingId ? listingById.get(listingId)?.title || leads[0]?.listing?.title || `Listing #${listingId}` : null;
  const replaceLead = (u: OwnerLeadOut) => setLeads((xs) => xs.map((x) => (x.id === u.id ? { ...x, ...u } : x)));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Leads</h1>
          <p className="mt-1 text-sm text-slate-500">Prospective buyers who enquired about your properties.</p>
        </div>
        <select
          aria-label="Filter by property"
          data-testid="leads-property-select"
          value={listingId ?? ''}
          onChange={(e) => router.push(e.target.value ? `/owner/dashboard/leads?listing=${e.target.value}` : '/owner/dashboard/leads')}
          className="h-11 max-w-xs cursor-pointer rounded-[16px] border border-slate-200 bg-white px-3 text-sm outline-none"
        >
          <option value="">All properties</option>
          {listings.map((l) => (
            <option key={l.listing_id} value={l.listing_id}>{l.title}</option>
          ))}
          {listingId && !listingById.has(listingId) && <option value={listingId}>{filterTitle}</option>}
        </select>
      </div>

      {listingId && (
        <div data-testid="leads-property-filter" className={`${card} flex flex-wrap items-center justify-between gap-3 p-4`}>
          <p className="text-sm text-slate-700">
            Showing leads for <span className="font-semibold">{filterTitle}</span>
          </p>
          <Link href="/owner/dashboard/leads" className="inline-flex items-center gap-1 text-sm font-semibold text-[#087ed9] hover:underline">
            <X size={14} /> Show all leads
          </Link>
        </div>
      )}

      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex gap-2 overflow-x-auto pb-1" role="tablist">
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              data-testid={`leads-tab-${t.toLowerCase()}`}
              onClick={() => setTab(t)}
              className={`shrink-0 cursor-pointer rounded-full px-4 py-2 text-sm font-semibold transition ${tab === t ? 'bg-[#087ed9] text-white' : 'bg-white text-slate-600 hover:bg-slate-100'}`}
            >
              {t} <span className={tab === t ? 'text-sky-100' : 'text-slate-400'}>{leads.filter((l) => inTab(l, t)).length}</span>
            </button>
          ))}
        </div>
        <div className="flex gap-3">
          <label className="flex h-11 items-center gap-2 rounded-[16px] border border-slate-200 bg-white px-4 lg:w-72">
            <Search size={17} className="text-slate-400" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, message or property..." className="w-full bg-transparent text-sm outline-none" />
          </label>
          <select aria-label="Sort leads" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-11 cursor-pointer rounded-[16px] border border-slate-200 bg-white px-3 text-sm outline-none">
            <option value="recent">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="activity">Recent activity</option>
          </select>
        </div>
      </div>

      {state.kind === 'loading' ? (
        <div data-testid="leads-loading" className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
          <Loader2 size={18} className="animate-spin" /> Loading leads…
        </div>
      ) : state.kind === 'error' ? (
        <div role="alert" data-testid="leads-error" className={`${card} flex flex-wrap items-center justify-between gap-3 border-rose-100 p-4`}>
          <p className="text-sm font-medium text-rose-600">{state.message}</p>
          <button type="button" onClick={() => void reload()} className="cursor-pointer text-sm font-semibold text-[#087ed9] hover:underline">Retry</button>
        </div>
      ) : shown.length === 0 ? (
        <div data-testid="leads-empty" className={`${card} p-10 text-center`}>
          <MessageSquareText size={28} className="mx-auto text-slate-300" />
          <p className="mt-3 font-semibold text-slate-900">{leads.length === 0 ? 'No leads yet' : 'No leads match'}</p>
          <p className="mt-1 text-sm text-slate-500">
            {leads.length === 0 ? 'When buyers enquire about your properties, they will appear here.' : 'Try another tab or search.'}
          </p>
        </div>
      ) : (
        <ul data-testid="leads-list" className={`${card} divide-y divide-slate-100`}>
          {shown.map((l) => {
            const visit = openVisitFor(l, visits);
            const blocked = visitBlockedReason(l, listingById.get(l.property_listing_id));
            const closed = l.status === 'CLOSED';
            const visitOff = closed ? 'Lead is closed' : visit ? 'Visit already scheduled' : 'Visit unavailable';
            return (
              <li
                key={l.id}
                data-testid={`lead-card-${l.id}`}
                className="grid gap-4 p-4 transition-colors first:rounded-t-2xl last:rounded-b-2xl hover:bg-slate-50/70 sm:p-5 md:grid-cols-[180px_minmax(0,1fr)_172px] xl:grid-cols-[230px_minmax(0,1fr)_172px] xl:gap-6"
              >
                {/* Buyer */}
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sky-50 font-bold text-[#087ed9]">{buyerName(l).charAt(0)}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <p className="min-w-0 break-words font-semibold text-slate-900">{buyerName(l)}</p>
                      <RoleTag role={l.source_role} />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">Enquired {formatDateTime(l.created_at)}</p>
                  </div>
                </div>

                {/* Property, latest message, visit */}
                <div className="min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0 text-sm font-semibold text-slate-900">
                      {l.listing?.title}
                      {l.listing?.locality ? `, ${l.listing.locality}` : ''}
                      {l.listing_removed ? ' · Listing removed' : ''}
                    </p>
                    <span data-testid={`lead-status-${l.id}`} className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${statusTone[l.status] || 'bg-slate-100 text-slate-600'}`}>
                      {statusText(l.status)}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-slate-600">{l.last_message || l.message || 'No message provided.'}</p>
                  <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
                    <MessageSquareText size={13} className="shrink-0" /> {l.message_count} {l.message_count === 1 ? 'message' : 'messages'}
                    {l.last_message_at ? ` · last ${formatDateTime(l.last_message_at)}` : ''}
                  </p>
                  {closed && l.closing_reason && <p className="mt-1.5 text-xs font-semibold text-emerald-700">Closed · {l.closing_reason}</p>}
                  {visit ? (
                    <p data-testid={`lead-visit-${l.id}`} className="mt-2 inline-flex items-center gap-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800">
                      <CalendarClock size={14} className="shrink-0" /> {visitLabel(visit)} · {formatDateTime(visit.scheduled_at)}
                    </p>
                  ) : (
                    blocked && !closed && <p data-testid={`lead-blocked-${l.id}`} className="mt-2 text-xs text-slate-500">{blocked}</p>
                  )}
                </div>

                {/* Actions: three icons + "..."; fixed slots keep every row aligned */}
                <div className="flex flex-wrap content-start items-center gap-1 md:-mt-2 md:justify-end">
                  <IconTip label="View details">
                    <Link href={`/owner/dashboard/leads/${l.id}`} aria-label="View details" data-testid={`lead-open-${l.id}`} className={iconBtn}>
                      <Eye size={18} />
                    </Link>
                  </IconTip>
                  <ContactActions lead={l} onContacted={replaceLead} iconOnly />
                  {!closed && !visit && !blocked ? (
                    <IconTip label="Propose a visit">
                      <button type="button" aria-label="Propose a visit" data-testid={`propose-visit-${l.id}`} onClick={() => setProposing(l)} className={iconBtnPrimary}>
                        <CalendarClock size={18} />
                      </button>
                    </IconTip>
                  ) : (
                    <IconTip label={visitOff}>
                      <button type="button" aria-disabled="true" aria-label={visitOff} data-testid={`visit-off-${l.id}`} className={iconBtnOff}>
                        <CalendarClock size={18} />
                      </button>
                    </IconTip>
                  )}
                  {closed ? (
                    <span aria-hidden="true" className="h-10 w-10" />
                  ) : (
                    <OverflowMenu
                      testId={`lead-more-${l.id}`}
                      items={[{ label: 'Close lead', icon: <CircleCheck size={16} />, onSelect: () => setClosing(l), testId: `close-lead-${l.id}` }]}
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {state.kind === 'ready' && pages > 1 && (
        <div className="flex items-center justify-center gap-3" data-testid="leads-pagination">
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className={secondaryBtn}>Previous</button>
          <span className="text-sm text-slate-500">Page {page} of {pages}</span>
          <button type="button" disabled={page >= pages} onClick={() => setPage((p) => p + 1)} className={secondaryBtn}>Next</button>
        </div>
      )}

      {closing && (
        <CloseLeadDialog
          lead={closing}
          onClose={() => setClosing(null)}
          onClosed={(u) => {
            setClosing(null);
            replaceLead(u);
            void reload(); // closing cancels the lead's open visits server-side
          }}
        />
      )}
      {proposing && (
        <ProposeVisitDialog
          lead={proposing}
          onClose={() => setProposing(null)}
          onProposed={() => {
            setProposing(null);
            void reload();
          }}
        />
      )}
    </div>
  );
}
