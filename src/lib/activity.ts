import { useCallback, useEffect, useState } from 'react';
import {
  listCallEvents,
  listEnquiries,
  listViewed,
  listVisits,
  type BuyerEnquiryItem,
  type BuyerVisit,
} from '@/lib/api/buyer';
import { cardToProperty } from '@/lib/api/mappers';
import { normalizePostedAs } from '@/lib/propertyClassification';
import { getSession } from '@/lib/api/session';
import { errorMessage } from '@/lib/api/client';
import type { Property } from '@/data/properties';

export type ActivityType = 'call' | 'message' | 'siteVisit' | 'viewed';

export type ActivityDetails = {
  contactName: string;
  contactRole: string;
  contactPhone: string;
  message?: string;
  enquiryId?: number;
  messageCount?: number;
  status?: string;
  closingReason?: string | null;
};

export type Activity = {
  type: ActivityType;
  propertyId: number;
  at: string;
  details?: ActivityDetails;
};

export type ActivityEntry = Activity & { property: Property };

export type VisitEntry = {
  id: number;
  propertyId: number;
  scheduledAt: string;
  status: string;
  initiator: string;
  ownerName: string;
  note: string | null;
  actions: NonNullable<BuyerVisit['actions']>;
  property: Property;
};

function cleanCover(url: string | null | undefined): string {
  return url && /^https?:\/\//i.test(url) ? url : '';
}

function enquiryProperty(e: BuyerEnquiryItem): Property {
  const l = e.listing;
  return {
    source: 'backend',
    id: e.property_listing_id,
    badge: '',
    name: l.title,
    price: l.price_display || '',
    image: cleanCover(l.cover_image_url),
    locality: l.locality || undefined,
    city: l.city || undefined,
    postedAs: normalizePostedAs(l.posted_as, 'OWNER'),
  };
}

function formatPriceRupees(paise: number, period: string): string {
  const rupees = Math.round(paise / 100);
  const main =
    rupees >= 10_000_000
      ? `₹${(rupees / 10_000_000).toFixed(2)} Cr`
      : rupees >= 100_000
      ? `₹${(rupees / 100_000).toFixed(2)} L`
      : `₹${rupees.toLocaleString('en-IN')}`;
  return period === 'MONTHLY' ? `${main}/mo` : main;
}

function visitProperty(v: BuyerVisit): Property {
  const l = v.listing;
  return {
    source: 'backend',
    id: v.property_listing_id,
    badge: '',
    name: l.title,
    price: formatPriceRupees(l.price_paise, l.price_period),
    image: cleanCover(l.cover_image_url),
    locality: l.locality || undefined,
    city: l.city || undefined,
    propertyType: l.property_type || undefined,
    postedAs: normalizePostedAs(l.posted_as, 'OWNER'),
  };
}

/**
 * Authoritative buyer activity for the Activity page:
 * - Calls       -> GET /buyer/call-events   (actual call button taps)
 * - Messages    -> GET /buyer/enquiries?has_messages=true (threads the buyer wrote in;
 *                  the backend excludes the empty lead a contact reveal creates)
 * - Site Visits -> GET /buyer/visits        (scheduled & proposed site visits)
 * - Viewed      -> GET /buyer/viewed        (genuine property detail views)
 */
export function useBuyerActivity() {
  const [state, setState] = useState<{
    status: 'loading' | 'ready' | 'guest' | 'error';
    error: string;
    calls: ActivityEntry[];
    messages: ActivityEntry[];
    visits: VisitEntry[];
    viewed: ActivityEntry[];
  }>({ status: 'loading', error: '', calls: [], messages: [], visits: [], viewed: [] });

  const load = useCallback(() => {
    if (!getSession()) {
      setState({ status: 'guest', error: '', calls: [], messages: [], visits: [], viewed: [] });
      return () => undefined;
    }
    let cancelled = false;
    setState((s) => ({ ...s, status: s.calls.length || s.messages.length || s.visits.length || s.viewed.length ? s.status : 'loading', error: '' }));
    Promise.all([listCallEvents(), listEnquiries(1, 100, { hasMessages: true }), listVisits(), listViewed()])
      .then(([calls, enquiries, visits, viewed]) => {
        if (cancelled) return;
        setState({
          status: 'ready',
          error: '',
          calls: calls.items
            .filter((c) => c.listing)
            .map((c) => ({
              type: 'call',
              propertyId: c.property_listing_id,
              at: c.created_at,
              details: { contactName: 'Owner', contactRole: 'Owner', contactPhone: '' },
              property: cardToProperty(c.listing!),
            })),
          messages: enquiries.items.map((e) => ({
            type: 'message',
            propertyId: e.property_listing_id,
            at: e.last_message_at || e.created_at || '',
            details: {
              contactName: 'Owner',
              contactRole: 'Owner',
              contactPhone: '',
              message: e.last_message || e.message || undefined,
              enquiryId: e.id,
              messageCount: e.message_count ?? (e.message ? 1 : 0),
              status: e.status,
              closingReason: e.closing_reason,
            },
            property: enquiryProperty(e),
          })),
          visits: visits.items.map((v) => ({
            id: v.id,
            propertyId: v.property_listing_id,
            scheduledAt: v.scheduled_at,
            status: v.status,
            initiator: v.initiator,
            ownerName: (v.owner_display_name || '').trim() || 'Owner',
            note: v.note ?? null,
            actions: v.actions ?? {},
            property: visitProperty(v),
          })),
          viewed: viewed.items
            .filter((v) => v.listing)
            .map((v) => ({
              type: 'viewed',
              propertyId: v.property_listing_id,
              at: v.viewed_at,
              property: cardToProperty(v.listing),
            })),
        });
      })
      .catch((e) => {
        if (!cancelled) setState((s) => ({ ...s, status: 'error', error: errorMessage(e, 'Could not load your activity.') }));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const cleanup = load();
    const onSession = () => void load();
    window.addEventListener('restamp-session-change', onSession);
    return () => {
      cleanup();
      window.removeEventListener('restamp-session-change', onSession);
    };
  }, [load]);

  return { ...state, reload: load };
}
