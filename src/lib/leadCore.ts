/**
 * Pure Owner Leads rules (no React), mirrored from the mobile app:
 *   shared/utils/visitStatus.js         visit labels, open statuses
 *   features/owner/utils/ownerVisits.js allowed-action buttons, blocked reasons, success copy
 *   features/owner/utils/leadContact.js contact-reveal error wording
 * Visit buttons come ONLY from the backend's per-viewer `actions` flags.
 */
import { isApiError } from '@/lib/api/client';
import type { OwnerLeadOut, OwnerListingOut, OwnerVisitOut } from '@/lib/api/owner';

export const OPEN_VISIT_STATUSES = ['PENDING', 'REQUESTED', 'PROPOSED', 'CONFIRMED'];
export const isOpenVisit = (v: Pick<OwnerVisitOut, 'status'>) => OPEN_VISIT_STATUSES.includes(String(v.status).toUpperCase());

/** Owner-side label (mobile getVisitDisplay(visit, "owner")). */
export function visitLabel(v: Pick<OwnerVisitOut, 'status' | 'rescheduled_at'>): string {
  const s = String(v.status || '').toUpperCase();
  if (OPEN_VISIT_STATUSES.includes(s) && v.rescheduled_at) return 'Rescheduled';
  const labels: Record<string, string> = {
    PENDING: 'Awaiting your decision',
    REQUESTED: 'Requested by buyer',
    PROPOSED: 'Proposed',
    CONFIRMED: 'Confirmed',
    DECLINED: 'Declined',
    REJECTED: 'Rejected',
    CANCELLED: 'Cancelled',
    COMPLETED: 'Completed',
  };
  return labels[s] || 'Status unavailable';
}

export type VisitAction = { key: 'confirm' | 'reject' | 'decline' | 'complete' | 'cancel'; status: 'CONFIRMED' | 'REJECTED' | 'DECLINED' | 'COMPLETED' | 'CANCELLED'; label: string; title: string; body: string; danger: boolean; done: string };

const ACTIONS: (VisitAction & { flag: keyof NonNullable<OwnerVisitOut['actions']> })[] = [
  { key: 'confirm', flag: 'can_confirm', status: 'CONFIRMED', label: 'Confirm', title: 'Confirm Site Visit', body: 'Confirm this visit? The buyer will be notified.', danger: false, done: 'Visit confirmed. The buyer has been notified.' },
  { key: 'reject', flag: 'can_reject', status: 'REJECTED', label: 'Reject', title: 'Reject Visit Request', body: 'Reject this visit request? The buyer will be notified.', danger: true, done: 'Visit rejected. The buyer has been notified.' },
  { key: 'decline', flag: 'can_decline', status: 'DECLINED', label: 'Decline', title: 'Decline Visit Request', body: 'Decline this visit request? The buyer will be notified.', danger: true, done: 'Visit declined. The buyer has been notified.' },
  { key: 'complete', flag: 'can_complete', status: 'COMPLETED', label: 'Complete', title: 'Complete Site Visit', body: 'Mark this confirmed visit as completed?', danger: false, done: 'Visit marked as completed.' },
  { key: 'cancel', flag: 'can_cancel', status: 'CANCELLED', label: 'Cancel Visit', title: 'Cancel Site Visit', body: 'Cancel this site visit? The buyer will be notified.', danger: true, done: 'Visit cancelled. The buyer has been notified.' },
];

/** Buttons for a visit: only flags the backend set to true; none on a closed lead. */
export function visitActions(v: Pick<OwnerVisitOut, 'actions'>, leadClosed = false): VisitAction[] {
  if (leadClosed || !v.actions) return [];
  return ACTIONS.filter((a) => v.actions![a.flag] === true).map(({ flag: _flag, ...a }) => a);
}

/** The open visit (if any) between this lead's buyer and listing. */
export const openVisitFor = (lead: Pick<OwnerLeadOut, 'property_listing_id' | 'buyer_user_id'>, visits: OwnerVisitOut[]) =>
  visits.find((v) => v.property_listing_id === lead.property_listing_id && v.buyer_user_id === lead.buyer_user_id && isOpenVisit(v)) || null;

/** Mobile leadVisitBlockedReason: why a visit cannot be proposed, or null. */
export function visitBlockedReason(
  lead: Pick<OwnerLeadOut, 'status' | 'listing_removed'>,
  listing?: Pick<OwnerListingOut, 'verification_status' | 'listing_status' | 'removed'> | null,
): string | null {
  if (lead.status === 'CLOSED') return "This lead is closed, so visits can't be scheduled on it.";
  if (lead.listing_removed || listing?.removed) return "This listing was removed, so visits can't be scheduled on it.";
  if (!listing) return null;
  if (listing.verification_status === 'VERIFIED' && listing.listing_status === 'AVAILABLE') return null;
  if (listing.verification_status === 'REJECTED') return "This listing wasn't approved, so visits can't be scheduled on it.";
  if (listing.verification_status !== 'VERIFIED') return "This listing isn't live yet (under review), so visits can't be scheduled on it.";
  return "This listing isn't live (closed or completed), so visits can't be scheduled on it.";
}

/** Mobile leadContact.js error copy for a failed reveal. */
export function contactErrorMessage(e: unknown): string {
  if (isApiError(e) && e.status === 404) {
    return /contact not available/i.test(e.detail || '')
      ? "This buyer hasn't added a phone number to their account."
      : 'This lead is no longer available.';
  }
  if (isApiError(e) && (e.status === 401 || e.kind === 'login')) return 'Please sign in again to contact buyers.';
  if (isApiError(e) && (e.status === 403 || e.kind === 'denied')) return 'Switch to your owner account to contact buyers.';
  if (isApiError(e) && e.status === 429) return e.detail || 'Too many requests. Please wait a moment and try again.';
  return 'Couldn’t get the number. Please check your connection and try again.';
}

/** wa.me link for an E.164 number (digits only), or null. */
export const whatsappUrl = (phone: string) => {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 ? `https://wa.me/${digits}` : null;
};

/** Backend datetimes without a zone are UTC. */
export const parseUtc = (v: string | null | undefined): Date | null => {
  if (!v) return null;
  const d = new Date(/[zZ]|[+-]\d{2}:\d{2}$/.test(v) ? v : `${v}Z`);
  return Number.isNaN(d.getTime()) ? null : d;
};

export const formatDateTime = (v: string | null | undefined) => {
  const d = parseUtc(v);
  return d
    ? d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : 'Date unavailable';
};

export const CLOSING_OUTCOMES = [
  { id: 'Rented', label: 'Rented', desc: 'Agreement finalized with tenant' },
  { id: 'Sold', label: 'Sold', desc: 'Sale deed executed and closed' },
  { id: 'Leased', label: 'Leased', desc: 'Long term lease signed' },
  { id: 'Not Converted', label: 'Not Converted', desc: 'Customer moved on or deal dropped' },
] as const;
export type ClosingOutcome = (typeof CLOSING_OUTCOMES)[number]['id'];

export const sourceLabel = (r: string) => (r === 'BROKER' ? 'Dealer' : 'Buyer');
export const buyerName = (l: Pick<OwnerLeadOut, 'buyer_display_name' | 'buyer_user_id' | 'source_role'>) =>
  l.buyer_display_name?.trim() || `${sourceLabel(l.source_role)} #${l.buyer_user_id}`;
