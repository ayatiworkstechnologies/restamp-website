"use client";

/**
 * Owner "My Properties" (parity with mobile OwnerPropertiesScreen +
 * OwnerPropertyCard). Everything shown comes from the backend:
 *   GET    /owner/listings (every page)        the caller's listings (removed ones hidden)
 *   GET    /owner/listings/{id}                owner preview
 *   GET    /owner/drafts                       every saved draft
 *   POST   /owner/listings/{id}/archive        Hide listing (AVAILABLE -> CLOSED)
 *   POST   /owner/listings/{id}/publish        Publish again (CLOSED -> AVAILABLE; VERIFIED + paid plan)
 *   POST   /owner/listings/{id}/status         Close: SOLD / RENTED / LEASED (final) or CLOSED (archive)
 *   DELETE /owner/listings/{id}                Remove (soft delete)
 *   DELETE /owner/drafts/{id}                  Delete draft
 * Owners never see verify/reject (admin-only; the backend always refuses them),
 * and there is no Pause/Activate (the backend has no paused state).
 */
import { leaseSafePriceDisplay } from '@/lib/leasePricing';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import {
  Bath,
  BedDouble,
  CalendarCheck,
  Eye,
  Lock,
  MapPin,
  MessageSquareText,
  MoreVertical,
  Pencil,
  PlusCircle,
  Ruler,
  Search,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { confirmDialog } from '@/components/common/confirm-dialog';
import { OWNER_ADD_PROPERTY_HREF } from '@/lib/listPropertyNav';
import { errorMessage, isApiError } from '@/lib/api/client';
import {
  archiveOwnerListing,
  deleteOwnerListing,
  getOwnerListing,
  listAllOwnerListings,
  publishOwnerListing,
  setOwnerListingStatus,
  type OwnerListingOut,
} from '@/lib/api/owner';
import { discardWizardDraft, listResumableDrafts } from '@/lib/ownerDrafts';
import { toast } from '@/lib/notify';
import { card, shortDate } from '../ui';
import { PostedAsBadge } from '@/components/property/PostedAsBadge';

const TABS = ['All', 'Active', 'Pending', 'Rejected', 'Expired', 'Closed', 'Draft'] as const;
type Tab = (typeof TABS)[number];
type Bucket = Exclude<Tab, 'All'>;

type DraftCard = Awaited<ReturnType<typeof listResumableDrafts>>[number];

/** Same order as mobile toOwnerProperty: the listing state wins over verification. */
function bucketOf(l: Pick<OwnerListingOut, 'listing_status' | 'verification_status'>): Exclude<Bucket, 'Draft'> {
  const s = l.listing_status;
  if (s === 'CLOSED' || s === 'SOLD' || s === 'RENTED' || s === 'LEASED') return 'Closed';
  if (s === 'EXPIRED') return 'Expired';
  if (l.verification_status === 'REJECTED') return 'Rejected';
  return l.verification_status === 'VERIFIED' ? 'Active' : 'Pending';
}

const BADGE: Record<Exclude<Bucket, 'Draft'>, { label: string; tone: string }> = {
  Active: { label: 'Active', tone: 'text-emerald-700' },
  Pending: { label: 'Pending Verification', tone: 'text-amber-700' },
  Rejected: { label: 'Rejected', tone: 'text-rose-700' },
  Expired: { label: 'Expired', tone: 'text-slate-600' },
  Closed: { label: 'Closed', tone: 'text-slate-600' },
};

const DEAL_LABEL: Record<string, string> = { SOLD: 'Sold', RENTED: 'Rented', LEASED: 'Leased' };

const PURPOSE: Record<string, string> = { RENT: 'Rent', LEASE: 'Lease', RESALE: 'Sale', NEW: 'Sale', SALE: 'Sale', COMMERCIAL: 'Sale' };
const purposeOf = (t: string) => PURPOSE[(t || '').toUpperCase()] || t;

const titleCase = (v: string | null | undefined) =>
  v ? v.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : '';

function coverOf(l: OwnerListingOut): string | null {
  return l.cover_image_url || l.photos?.find((p) => p.is_cover)?.url || l.photos?.[0]?.url || null;
}

/** Mobile runListingTransition error copy. */
function transitionError(e: unknown): string {
  if (isApiError(e) && (e.status === 403 || e.kind === 'denied')) return 'Your account must hold the Owner role for this property.';
  if (isApiError(e) && (e.status === 422 || e.kind === 'validation')) return "This change isn't allowed for the listing's current state.";
  if (isApiError(e) && e.status === 402) return errorMessage(e, 'An active Owner plan is required to publish this listing.');
  return errorMessage(e, 'Please check your connection and try again.');
}

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready' };

export default function OwnerPropertiesPage() {
  const [listings, setListings] = useState<OwnerListingOut[]>([]);
  const [drafts, setDrafts] = useState<DraftCard[]>([]);
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [draftError, setDraftError] = useState('');
  const [tab, setTab] = useState<Tab>('All');
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [menuFor, setMenuFor] = useState<number | null>(null);
  const [closing, setClosing] = useState<OwnerListingOut | null>(null);
  const [previewId, setPreviewId] = useState<number | null>(null);

  const reload = useCallback(async () => {
    setLoad((prev) => (prev.state === 'ready' ? prev : { state: 'loading' }));
    const [ls, ds] = await Promise.allSettled([listAllOwnerListings(), listResumableDrafts()]);
    if (ls.status === 'fulfilled') {
      setListings(ls.value.filter((l) => !l.removed));
      setLoad({ state: 'ready' });
    } else {
      setLoad({ state: 'error', message: errorMessage(ls.reason, 'Could not load your properties.') });
    }
    if (ds.status === 'fulfilled') {
      setDrafts(ds.value);
      setDraftError('');
    } else {
      setDraftError(errorMessage(ds.reason, 'Could not load your saved drafts.'));
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  /** Run one backend lifecycle call (one at a time per listing), then reload from the server. */
  const run = async (l: OwnerListingOut, action: () => Promise<unknown>, done: string) => {
    if (busyId !== null) return;
    setBusyId(l.listing_id);
    try {
      await action();
      toast.success(done);
      await reload();
    } catch (e) {
      toast.error(transitionError(e));
    } finally {
      setBusyId(null);
    }
  };

  const hide = async (l: OwnerListingOut) => {
    if (
      await confirmDialog({
        title: 'Hide listing?',
        body: `Hiding "${l.title}" removes it from buyer searches. You can publish it again later.`,
        confirmLabel: 'Hide',
      })
    )
      await run(l, () => archiveOwnerListing(l.listing_id), 'Listing hidden');
  };

  const publish = (l: OwnerListingOut) => run(l, () => publishOwnerListing(l.listing_id), 'Listing published');

  const remove = async (l: OwnerListingOut) => {
    if (
      await confirmDialog({
        title: 'Remove listing?',
        body: `Remove "${l.title}" from the marketplace? It will be hidden from buyers, while its record and history are retained.`,
        confirmLabel: 'Remove',
        tone: 'danger',
      })
    )
      await run(l, () => deleteOwnerListing(l.listing_id), 'Listing removed');
  };

  const closeAs = async (l: OwnerListingOut, status: 'SOLD' | 'RENTED' | 'LEASED' | 'CLOSED') => {
    setClosing(null);
    if (status === 'CLOSED') {
      if (
        !(await confirmDialog({
          title: 'Archive listing?',
          body: `Archive "${l.title}"? It will be hidden from buyers but can be published again later.`,
          confirmLabel: 'Archive',
        }))
      )
        return;
      return run(l, () => setOwnerListingStatus(l.listing_id, 'CLOSED', 'Archived by Owner'), 'Listing archived');
    }
    const label = DEAL_LABEL[status];
    if (
      !(await confirmDialog({
        title: `Mark as ${label}?`,
        body: `Mark "${l.title}" as ${label.toLowerCase()}? This is final: the listing cannot be published again.`,
        confirmLabel: `Mark ${label}`,
        tone: 'danger',
      }))
    )
      return;
    const reason = status === 'SOLD' ? 'Sold' : status === 'RENTED' ? 'Rented out' : 'Leased out';
    return run(l, () => setOwnerListingStatus(l.listing_id, status, reason), `Listing marked ${label.toLowerCase()}`);
  };

  const deleteDraft = async (d: DraftCard) => {
    if (
      !(await confirmDialog({
        title: 'Delete draft?',
        body: `Delete "${d.title || 'Untitled Draft'}"? Your saved progress will be permanently removed. Published properties are not affected.`,
        confirmLabel: 'Delete Draft',
        tone: 'danger',
      }))
    )
      return;
    try {
      await discardWizardDraft(d.draftId);
      toast.success('Draft deleted');
      await reload();
    } catch (e) {
      toast.error(errorMessage(e, 'Could not delete this draft. Please try again.'));
    }
  };

  const q = query.trim().toLowerCase();
  const matches = (parts: (string | null | undefined)[]) => !q || parts.filter(Boolean).join(' ').toLowerCase().includes(q);

  const shownListings = useMemo(
    () =>
      listings.filter(
        (l) =>
          (tab === 'All' || bucketOf(l) === tab) &&
          matches([l.title, l.locality, l.sub_locality, l.city, l.address_line, l.society_name, l.formatted_address]),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [listings, tab, q],
  );
  const shownDrafts = useMemo(
    () =>
      tab === 'Draft' || tab === 'All'
        ? drafts.filter((d) => matches([d.title, d.listing.locality, d.listing.city, d.listing.society]))
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [drafts, tab, q],
  );
  const count = (t: Tab) =>
    t === 'All' ? listings.length + drafts.length : t === 'Draft' ? drafts.length : listings.filter((l) => bucketOf(l) === t).length;
  const empty = shownListings.length === 0 && shownDrafts.length === 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">My Properties</h1>
          <p className="mt-1 text-sm text-slate-500">All the properties you have listed on Restamp.</p>
        </div>
        <Link href={OWNER_ADD_PROPERTY_HREF} className="inline-flex items-center gap-2 rounded-xl bg-[#087ed9] px-4 h-11 text-sm font-semibold text-white hover:bg-sky-600 transition">
          <PlusCircle size={16} /> Add property
        </Link>
      </div>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              data-testid={`properties-tab-${t}`}
              onClick={() => setTab(t)}
              className={`shrink-0 cursor-pointer rounded-full px-4 py-2 text-sm font-semibold transition ${
                tab === t ? 'bg-[#087ed9] text-white' : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300'
              }`}
            >
              {t} <span className={tab === t ? 'text-sky-100' : 'text-slate-400'}>{count(t)}</span>
            </button>
          ))}
        </div>
        <label className="flex h-11 items-center gap-2 rounded-[16px] border border-slate-200 bg-white px-4 lg:w-80">
          <Search size={17} className="text-slate-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by title, locality or address..." className="w-full bg-transparent text-sm outline-none" />
        </label>
      </div>

      {load.state === 'error' && (
        <div role="alert" data-testid="properties-error" className={`${card} flex flex-wrap items-center justify-between gap-3 border-rose-100 p-4`}>
          <p className="text-sm font-medium text-rose-600">{load.message}</p>
          <button type="button" onClick={() => void reload()} className="text-sm font-semibold text-[#087ed9] hover:underline cursor-pointer">
            Retry
          </button>
        </div>
      )}
      {draftError && (tab === 'All' || tab === 'Draft') && (
        <p role="alert" data-testid="drafts-error" className="text-xs font-medium text-rose-600">
          {draftError}
        </p>
      )}

      {load.state === 'loading' ? (
        <p className="text-sm text-slate-400" data-testid="properties-loading">Loading your properties…</p>
      ) : load.state === 'error' ? null : empty ? (
        <div className={`${card} py-16 text-center`} data-testid="properties-empty">
          <p className="font-semibold text-slate-900">
            {tab === 'All' ? 'No Properties Yet' : tab === 'Draft' ? 'No Saved Drafts Yet' : `No ${tab} Properties`}
          </p>
          <p className="mt-1 text-sm text-slate-500">
            {tab === 'All'
              ? 'Start by adding your first property to receive verified buyer enquiries.'
              : tab === 'Draft'
                ? 'Start a listing and tap Save Draft to resume it here later.'
                : `You currently have zero properties under the ${tab} category.`}
          </p>
          <Link href={OWNER_ADD_PROPERTY_HREF} className="mt-3 inline-block text-sm font-semibold text-[#087ed9] hover:underline">
            Add Property
          </Link>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {shownDrafts.map((d) => (
            <article key={`draft-${d.draftId}`} data-testid={`draft-card-${d.draftId}`} className={`${card} overflow-hidden`}>
              <div className="relative h-44 bg-slate-100">
                {d.listing.photos[0]?.src ? (
                  <img src={d.listing.photos[0].src} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-slate-400">No photo</div>
                )}
                <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-slate-600">Draft</span>
              </div>
              <div className="p-4">
                {d.listing.postedAs && (
                  <div className="mb-2">
                    <PostedAsBadge postedAs={d.listing.postedAs} />
                  </div>
                )}
                <h3 className="truncate text-sm font-semibold text-slate-800">{d.title || 'Untitled Draft'}</h3>
                <p className="mt-1 flex items-center gap-1 truncate text-xs text-slate-500">
                  <MapPin size={12} /> {[d.listing.locality, d.listing.city].filter(Boolean).join(', ') || 'Location not added yet'}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Saved at step {d.step} of 7{d.updatedAt ? ` · ${shortDate(d.updatedAt.endsWith('Z') ? d.updatedAt : `${d.updatedAt}Z`)}` : ''}
                </p>
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <Link
                    href={`${OWNER_ADD_PROPERTY_HREF}?draft=${d.draftId}`}
                    data-testid={`continue-draft-${d.draftId}`}
                    className="text-xs font-semibold text-[#087ed9] hover:underline"
                  >
                    Continue Listing →
                  </Link>
                  <button
                    type="button"
                    data-testid={`delete-draft-${d.draftId}`}
                    onClick={() => void deleteDraft(d)}
                    className="flex items-center gap-1 text-xs font-semibold text-red-500 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 size={13} /> Delete
                  </button>
                </div>
              </div>
            </article>
          ))}

          {shownListings.map((l) => {
            const bucket = bucketOf(l);
            const badge = BADGE[bucket];
            const busy = busyId === l.listing_id;
            const cover = coverOf(l);
            return (
              <article key={l.listing_id} data-testid={`property-card-${l.listing_id}`} className={`${card} overflow-hidden ${busy ? 'opacity-60' : ''}`}>
                <button type="button" onClick={() => setPreviewId(l.listing_id)} className="relative block h-44 w-full bg-slate-100 cursor-pointer" aria-label={`Preview ${l.title}`}>
                  {cover ? (
                    <img src={cover} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs text-slate-400">No photo</div>
                  )}
                  <span data-testid={`property-status-${l.listing_id}`} className={`absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold ${badge.tone}`}>
                    {DEAL_LABEL[l.listing_status] || badge.label}
                  </span>
                  <span className="absolute right-3 top-3 rounded-full bg-[#087ed9] px-2.5 py-1 text-[11px] font-semibold text-white">
                    For {purposeOf(l.transaction_type)}
                  </span>
                </button>
                <div className="p-4">
                  <div className="mb-2">
                    <PostedAsBadge postedAs={l.posted_as} />
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-lg font-bold text-slate-900">{leaseSafePriceDisplay(l.price_display, l.transaction_type) || '—'}</p>
                      <h3 className="mt-0.5 truncate text-sm font-semibold text-slate-800">{l.title}</h3>
                    </div>
                    <div className="relative">
                      <button
                        type="button"
                        aria-label="Manage listing"
                        data-testid={`property-menu-${l.listing_id}`}
                        disabled={busyId !== null}
                        onClick={() => setMenuFor(menuFor === l.listing_id ? null : l.listing_id)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer disabled:opacity-50"
                      >
                        <MoreVertical size={16} />
                      </button>
                      {menuFor === l.listing_id && (
                        <ListingMenu
                          listing={l}
                          bucket={bucket}
                          onClose={() => setMenuFor(null)}
                          onPreview={() => setPreviewId(l.listing_id)}
                          onHide={() => void hide(l)}
                          onPublish={() => void publish(l)}
                          onCloseListing={() => setClosing(l)}
                          onRemove={() => void remove(l)}
                        />
                      )}
                    </div>
                  </div>
                  <p className="mt-1 flex items-center gap-1 truncate text-xs text-slate-500">
                    <MapPin size={12} /> {[l.locality, l.city].filter(Boolean).join(', ')}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">{titleCase(l.property_subtype || l.property_type)}</p>
                  <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-600">
                    {l.bedrooms ? <span className="flex items-center gap-1"><BedDouble size={13} /> {l.bedrooms} Beds</span> : null}
                    {l.bathrooms ? <span className="flex items-center gap-1"><Bath size={13} /> {l.bathrooms} Baths</span> : null}
                    {l.area_value ? <span className="flex items-center gap-1"><Ruler size={13} /> {l.area_value} {l.area_unit || 'sq.ft'}</span> : null}
                  </div>

                  {bucket === 'Rejected' && (
                    <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700" data-testid={`rejected-notice-${l.listing_id}`}>
                      {l.rejection_reason
                        ? `Listing rejected: ${l.rejection_reason} Update the details and resubmit it for verification.`
                        : 'Listing rejected. Update the details and resubmit it for verification.'}
                    </p>
                  )}
                  {bucket === 'Pending' && l.photo_upload_pending && (
                    <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                      Some photos have not finished uploading. This listing stays pending and is not shown to buyers until every photo is uploaded.
                    </p>
                  )}

                  {bucket !== 'Pending' && bucket !== 'Rejected' && (
                    <div className="mt-3 flex gap-4 text-xs text-slate-600" data-testid={`property-counts-${l.listing_id}`}>
                      <span className="flex items-center gap-1"><MessageSquareText size={13} /> {l.enquiry_count ?? 0} Enquiries</span>
                      <span className="flex items-center gap-1"><CalendarCheck size={13} /> {l.visit_count ?? 0} Visits</span>
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    {bucket === 'Rejected' || (bucket === 'Pending' && l.photo_upload_pending) ? (
                      <Link
                        href={`${OWNER_ADD_PROPERTY_HREF}?edit=${l.listing_id}&step=5`}
                        data-testid={`edit-property-${l.listing_id}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#087ed9] hover:underline"
                      >
                        {bucket === 'Rejected' ? (
                          <>
                            <Pencil size={13} /> Edit &amp; Resubmit
                          </>
                        ) : (
                          <>
                            <UploadCloud size={13} /> Finish Photo Upload
                          </>
                        )}
                      </Link>
                    ) : bucket === 'Pending' ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700" data-testid={`locked-property-${l.listing_id}`}>
                        <Lock size={12} /> Editing locked during verification
                      </span>
                    ) : (
                      <>
                        <Link
                          href={`/owner/dashboard/leads?listing=${l.listing_id}`}
                          data-testid={`view-leads-${l.listing_id}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#087ed9] hover:underline"
                        >
                          <MessageSquareText size={13} /> View Leads
                        </Link>
                        <button
                          type="button"
                          data-testid={`preview-property-${l.listing_id}`}
                          onClick={() => setPreviewId(l.listing_id)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-[#087ed9] cursor-pointer"
                        >
                          <Eye size={13} /> Preview
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {closing && <CloseListingDialog listing={closing} onPick={(s) => void closeAs(closing, s)} onCancel={() => setClosing(null)} />}
      {previewId !== null && <PropertyPreview listingId={previewId} onClose={() => setPreviewId(null)} />}
    </div>
  );
}

/** Mobile "Manage Property Listing" sheet; items follow the listing state and the backend's transition rules. */
function ListingMenu({
  listing,
  bucket,
  onClose,
  onPreview,
  onHide,
  onPublish,
  onCloseListing,
  onRemove,
}: {
  listing: OwnerListingOut;
  bucket: Exclude<Bucket, 'Draft'>;
  onClose: () => void;
  onPreview: () => void;
  onHide: () => void;
  onPublish: () => void;
  onCloseListing: () => void;
  onRemove: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  const item = 'block w-full px-3.5 py-2 text-left text-xs font-semibold hover:bg-slate-50 cursor-pointer';
  const act = (fn: () => void) => () => {
    onClose();
    fn();
  };
  const available = listing.listing_status === 'AVAILABLE';
  // Publish again: archived (CLOSED) + VERIFIED only; sold/rented/leased/expired are final.
  const canPublish = listing.listing_status === 'CLOSED' && listing.verification_status === 'VERIFIED';
  return (
    <>
      <div className="fixed inset-0 z-10" onClick={onClose} aria-hidden />
      <div role="menu" data-testid="property-menu" className="absolute right-0 z-20 mt-1 w-48 overflow-hidden rounded-xl border border-slate-100 bg-white py-1 shadow-lg">
        <button role="menuitem" type="button" className={`${item} text-slate-700`} onClick={act(onPreview)}>
          View Property
        </button>
        {bucket !== 'Pending' && (
          <Link
            role="menuitem"
            href={`${OWNER_ADD_PROPERTY_HREF}?edit=${listing.listing_id}${bucket === 'Rejected' ? '&step=5' : ''}`}
            className={`${item} text-slate-700`}
            onClick={onClose}
          >
            Edit Property
          </Link>
        )}
        {bucket === 'Active' && (
          <button role="menuitem" type="button" className={`${item} text-slate-700`} onClick={act(onHide)}>
            Hide Listing
          </button>
        )}
        {canPublish && (
          <button role="menuitem" type="button" className={`${item} text-slate-700`} onClick={act(onPublish)}>
            Publish Again
          </button>
        )}
        {available && (
          <button role="menuitem" type="button" className={`${item} text-slate-500`} onClick={act(onCloseListing)}>
            Close Listing
          </button>
        )}
        <button role="menuitem" type="button" className={`${item} text-rose-600`} onClick={act(onRemove)}>
          Remove Listing
        </button>
      </div>
    </>
  );
}

/** Mobile "Close Listing?" outcome picker. Deal outcomes need a verified listing (backend rule). */
function CloseListingDialog({
  listing,
  onPick,
  onCancel,
}: {
  listing: OwnerListingOut;
  onPick: (s: 'SOLD' | 'RENTED' | 'LEASED' | 'CLOSED') => void;
  onCancel: () => void;
}) {
  const verified = listing.verification_status === 'VERIFIED';
  const btn = 'w-full rounded-xl border border-slate-200 px-4 py-2.5 text-left text-sm font-semibold text-slate-800 hover:border-[#087ed9] hover:bg-sky-50/40 cursor-pointer';
  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/45 p-4" onClick={onCancel}>
      <div role="dialog" aria-modal="true" aria-labelledby="close-listing-title" data-testid="close-listing-dialog" className="w-full max-w-sm rounded-2xl bg-white p-6" onClick={(e) => e.stopPropagation()}>
        <h2 id="close-listing-title" className="text-lg font-bold text-slate-900">Close Listing?</h2>
        <p className="mt-1 text-sm text-slate-500">
          How was &quot;{listing.title}&quot; closed? Sold, rented and leased outcomes are final; archiving simply hides it and can be undone.
        </p>
        <div className="mt-4 space-y-2">
          {verified && (
            <>
              <button type="button" className={btn} onClick={() => onPick('SOLD')}>Sold</button>
              <button type="button" className={btn} onClick={() => onPick('RENTED')}>Rented</button>
              <button type="button" className={btn} onClick={() => onPick('LEASED')}>Leased</button>
            </>
          )}
          <button type="button" className={btn} onClick={() => onPick('CLOSED')}>Just Archive</button>
        </div>
        <button type="button" onClick={onCancel} className="mt-4 w-full rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-500 hover:bg-slate-50 cursor-pointer">
          Cancel
        </button>
      </div>
    </div>,
    document.body,
  );
}

/** Owner preview: the full listing from GET /owner/listings/{id} (any status). */
function PropertyPreview({ listingId, onClose }: { listingId: number; onClose: () => void }) {
  const [state, setState] = useState<{ s: 'loading' } | { s: 'error'; m: string } | { s: 'ready'; l: OwnerListingOut }>({ s: 'loading' });
  const [active, setActive] = useState(0);
  const fetchIt = useCallback(() => {
    setState({ s: 'loading' });
    getOwnerListing(listingId)
      .then((l) => setState({ s: 'ready', l }))
      .catch((e) => setState({ s: 'error', m: errorMessage(e, 'Could not load this property.') }));
  }, [listingId]);
  useEffect(() => {
    fetchIt();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [fetchIt, onClose]);

  const l = state.s === 'ready' ? state.l : null;
  const orderedPhotos = l
    ? [...(l.photos || [])].sort((a, b) => Number(b.is_cover) - Number(a.is_cover) || a.order_index - b.order_index)
    : [];
  const photos = orderedPhotos.map((p) => p.url);
  const activePhoto = orderedPhotos[active];
  const images = photos.length ? photos : l?.cover_image_url ? [l.cover_image_url] : [];
  const bucket = l ? bucketOf(l) : null;

  const facts: [string, string | number | null | undefined][] = l
    ? [
        ['Property type', titleCase(l.property_subtype || l.property_type)],
        ['For', purposeOf(l.transaction_type)],
        ['Bedrooms', l.bedrooms],
        ['Bathrooms', l.bathrooms],
        ['Balconies', l.balconies],
        ['Area', l.area_value ? `${l.area_value} ${l.area_unit || 'sq.ft'}` : null],
        ['Built-up area', l.built_up_area],
        ['Floor', l.floor_on ? `${l.floor_on}${l.total_floors ? ` of ${l.total_floors}` : ''}` : null],
        ['Furnishing', titleCase(l.furnishing)],
        ['Facing', titleCase(l.facing)],
        ['Property age', titleCase(l.property_age_band)],
        ['Construction', titleCase(l.construction_status)],
        ['Ownership', titleCase(l.ownership_type)],
        ['Covered parking', l.covered_parking],
        ['Open parking', l.open_parking],
        ['Power backup', titleCase(l.power_backup)],
      ]
    : [];
  const rt = l?.rent_terms;
  const money = (p: number | null | undefined) => (typeof p === 'number' ? `₹${Math.round(p / 100).toLocaleString('en-IN')}` : null);
  const financials: [string, string | number | null | undefined][] = rt
    ? [
        ['Security deposit', money(rt.security_deposit_paise)],
        ['Maintenance', money(rt.maintenance_paise) ? `${money(rt.maintenance_paise)}${rt.maintenance_period ? ` / ${titleCase(rt.maintenance_period)}` : ''}` : null],
        ['Negotiable', rt.is_negotiable === null ? null : rt.is_negotiable ? 'Yes' : 'No'],
        ['Available from', rt.available_from ? shortDate(rt.available_from) : null],
        ['Tenant preference', titleCase(rt.tenant_preference)],
        ['Lock-in', rt.lock_in_months ? `${rt.lock_in_months} months` : null],
        ['Agreement', rt.agreement_months ? `${rt.agreement_months} months` : null],
      ]
    : [];

  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/45 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Property preview"
        data-testid="property-preview"
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <p className="text-sm font-bold text-slate-900">Property preview</p>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer">
            <X size={18} />
          </button>
        </div>
        <div className="no-scrollbar flex-1 overflow-y-auto">
          {state.s === 'loading' ? (
            <p className="p-8 text-center text-sm text-slate-400">Loading property…</p>
          ) : state.s === 'error' ? (
            <div role="alert" className="p-8 text-center">
              <p className="text-sm text-rose-600">{state.m}</p>
              <button type="button" onClick={fetchIt} className="mt-2 text-sm font-semibold text-[#087ed9] hover:underline cursor-pointer">Retry</button>
            </div>
          ) : (
            l && (
              <div>
                <div className="bg-slate-100">
                  {images.length ? (
                    <img src={images[Math.min(active, images.length - 1)]} alt="" className="h-64 w-full object-cover sm:h-80" data-testid="preview-main-image" />
                  ) : (
                    <div className="flex h-48 items-center justify-center text-xs text-slate-400">No photos</div>
                  )}
                  {images.length > 1 && (
                    <div className="flex gap-2 overflow-x-auto p-2" data-testid="preview-gallery">
                      {images.map((src, i) => (
                        <button key={src + i} type="button" onClick={() => setActive(i)} aria-label={`Photo ${i + 1}`} className={`h-14 w-20 shrink-0 overflow-hidden rounded-lg border-2 cursor-pointer ${i === active ? 'border-[#087ed9]' : 'border-transparent'}`}>
                          <img src={src} alt="" className="h-full w-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                  {activePhoto?.moderation_status && (
                    <div className="px-4 py-2 border-t border-slate-100 bg-slate-50 flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-semibold ${
                          activePhoto.moderation_status === 'APPROVED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : activePhoto.moderation_status === 'REJECTED'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        Photo {activePhoto.moderation_status === 'APPROVED' ? 'Approved' : activePhoto.moderation_status === 'REJECTED' ? 'Rejected' : 'Pending Review'}
                      </span>
                      {activePhoto.moderation_status === 'REJECTED' && activePhoto.moderation_reason && (
                        <span className="text-rose-700">{activePhoto.moderation_reason}</span>
                      )}
                    </div>
                  )}
                </div>
                <div className="space-y-5 p-5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-full bg-slate-50 px-2.5 py-1 text-[11px] font-semibold ${bucket ? BADGE[bucket].tone : ''}`} data-testid="preview-status">
                        {DEAL_LABEL[l.listing_status] || (bucket ? BADGE[bucket].label : '')}
                      </span>
                      <span className="rounded-full bg-[#087ed9] px-2.5 py-1 text-[11px] font-semibold text-white">For {purposeOf(l.transaction_type)}</span>
                      <PostedAsBadge postedAs={l.posted_as} />
                    </div>
                    <h2 className="mt-2 text-xl font-bold text-slate-900">{l.title}</h2>
                    <p className="text-lg font-bold text-slate-900">{leaseSafePriceDisplay(l.price_display, l.transaction_type)}</p>
                    <p className="mt-1 flex items-center gap-1 text-sm text-slate-500">
                      <MapPin size={14} />
                      {l.formatted_address || [l.house_no, l.society_name, l.address_line, l.sub_locality, l.locality, l.city, l.pincode].filter(Boolean).join(', ')}
                    </p>
                    {bucket !== 'Pending' && bucket !== 'Rejected' && (
                      <p className="mt-2 flex gap-4 text-xs text-slate-600">
                        <span>{l.enquiry_count ?? 0} Enquiries</span>
                        <span>{l.visit_count ?? 0} Visits</span>
                      </p>
                    )}
                  </div>
                  {l.description && (
                    <section>
                      <h3 className="text-sm font-bold text-slate-900">Overview</h3>
                      <p className="mt-1 whitespace-pre-line text-sm text-slate-600">{l.description}</p>
                    </section>
                  )}
                  <section>
                    <h3 className="text-sm font-bold text-slate-900">Property Details</h3>
                    <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
                      {facts
                        .filter(([, v]) => v !== null && v !== undefined && v !== '')
                        .map(([k, v]) => (
                          <div key={k}>
                            <dt className="text-xs text-slate-400">{k}</dt>
                            <dd className="font-medium text-slate-800">{v}</dd>
                          </div>
                        ))}
                    </dl>
                  </section>
                  {financials.some(([, v]) => v) && (
                    <section>
                      <h3 className="text-sm font-bold text-slate-900">Financials</h3>
                      <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
                        {financials
                          .filter(([, v]) => v)
                          .map(([k, v]) => (
                            <div key={k}>
                              <dt className="text-xs text-slate-400">{k}</dt>
                              <dd className="font-medium text-slate-800">{v}</dd>
                            </div>
                          ))}
                      </dl>
                    </section>
                  )}
                  {(l.amenities?.length || 0) > 0 && (
                    <section data-testid="preview-amenities">
                      <h3 className="text-sm font-bold text-slate-900">Amenities</h3>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {l.amenities!.map((a) => (
                          <span key={a} className="rounded-full bg-slate-50 px-3 py-1 text-xs text-slate-700">{a}</span>
                        ))}
                      </div>
                    </section>
                  )}
                  {(l.property_features?.length || 0) > 0 && (
                    <section>
                      <h3 className="text-sm font-bold text-slate-900">Features</h3>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {l.property_features!.map((a) => (
                          <span key={a} className="rounded-full bg-slate-50 px-3 py-1 text-xs text-slate-700">{a}</span>
                        ))}
                      </div>
                    </section>
                  )}
                  {l.has_rera !== null && l.has_rera !== undefined && (
                    <section>
                      <h3 className="text-sm font-bold text-slate-900">RERA</h3>
                      <p className="mt-1 text-sm text-slate-600">{l.has_rera ? l.rera_number || 'Registered' : 'Not registered'}</p>
                    </section>
                  )}
                </div>
              </div>
            )
          )}
        </div>
        {l && (
          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 px-5 py-3">
            {bucket !== 'Pending' && bucket !== 'Rejected' && (
              <Link href={`/owner/dashboard/leads?listing=${l.listing_id}`} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                View Leads
              </Link>
            )}
            {bucket === 'Pending' ? (
              <span className="inline-flex items-center gap-1 px-2 text-xs font-medium text-amber-700">
                <Lock size={12} /> Editing locked during verification
              </span>
            ) : (
              <Link
                href={`${OWNER_ADD_PROPERTY_HREF}?edit=${l.listing_id}${bucket === 'Rejected' ? '&step=5' : ''}`}
                data-testid="preview-edit"
                className="rounded-xl bg-[#087ed9] px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-600"
              >
                Edit Property
              </Link>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
