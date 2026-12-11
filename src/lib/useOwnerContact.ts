import { useState, useEffect } from 'react';
import {
  getContactCredits,
  isBuyerPlanRequired,
  isDealerAreaNotPurchased,
  recordCall,
  revealContact,
  type ContactEntitlement,
} from '@/lib/api/buyer';
import { errorMessage, isApiError } from '@/lib/api/client';
import { getSession, loginHref } from '@/lib/api/session';
import { isBackendProperty } from '@/lib/api/mappers';
import { snackbar, toast } from '@/lib/notify';
import type { Property } from '@/data/properties';

/** "+919876543210" -> "+91 98765 43210" for display. */
export function formatIndianPhone(phone: string): string {
  const m = phone.match(/^\+91(\d{5})(\d{5})$/);
  return m ? `+91 ${m[1]} ${m[2]}` : phone;
}

/**
 * "View Number" reveals the owner's phone via POST /buyer/listings/{id}/contact
 * without recording a call tap. Call events (POST /buyer/listings/{id}/call-events)
 * are recorded only when initiateCall() is invoked from an actual Call action.
 */
export function useOwnerContact(property: Property) {
  const [phone, setPhone] = useState<string | null>(null);
  const [ownerName, setOwnerName] = useState<string | null>(null);
  const [ownListing, setOwnListing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [areaNotPurchased, setAreaNotPurchased] = useState(
    property.contactAccessible === false || property.contactAccessReason === 'AREA_NOT_PURCHASED',
  );
  const [creditSummary, setCreditSummary] = useState<ContactEntitlement | null>(null);

  useEffect(() => {
    setAreaNotPurchased(
      property.contactAccessible === false || property.contactAccessReason === 'AREA_NOT_PURCHASED',
    );
  }, [property.contactAccessible, property.contactAccessReason]);

  useEffect(() => {
    const session = getSession();
    if (!session || session.role !== 'BUYER') return;
    let cancelled = false;
    getContactCredits()
      .then((res) => {
        if (!cancelled) setCreditSummary(res);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const purchaseAreaHref = property.pincode
    ? `/dealer/payment?pincode=${encodeURIComponent(property.pincode)}`
    : '/dealer/payment';

  const reveal = async () => {
    if (phone || loading) return;
    if (!isBackendProperty(property)) {
      toast.error('Contact details are not available for this property.');
      return;
    }
    const session = getSession();
    if (!session) {
      window.location.assign(loginHref(window.location.pathname + window.location.search));
      return;
    }
    setLoading(true);
    try {
      const revealed = await revealContact(property.id);
      setPhone(formatIndianPhone(revealed.phone));
      setOwnerName(revealed.ownerName);
      setOwnListing(revealed.ownListing);
      setAreaNotPurchased(false);
      if (session.role === 'BUYER') {
        getContactCredits()
          .then((res) => setCreditSummary(res))
          .catch(() => undefined);
      }
    } catch (e) {
      if (isDealerAreaNotPurchased(e)) {
        setAreaNotPurchased(true);
        snackbar('Area Not Purchased. Purchase this PIN area to view the owner number.', {
          actionLabel: 'Purchase This Area',
          onAction: () => window.location.assign(purchaseAreaHref),
        });
      } else if (isBuyerPlanRequired(e)) {
        snackbar("You've used all the free owner-number reveals on your current plan.", {
          actionLabel: 'View plans',
          onAction: () => window.location.assign('/plans'),
        });
      } else {
        toast.error(
          isApiError(e, 'missing')
            ? 'The owner has not shared a contact number for this listing.'
            : errorMessage(e, 'Could not load the number. Please try again.'),
        );
      }
    } finally {
      setLoading(false);
    }
  };

  /** Record a call-button tap only when the user actually taps Call/tel:. */
  const initiateCall = () => {
    if (!phone || !isBackendProperty(property) || ownListing || !getSession()) return;
    recordCall(property.id).catch(() => undefined);
  };

  return {
    phone,
    ownerName,
    ownListing,
    loading,
    areaNotPurchased,
    purchaseAreaHref,
    reveal,
    initiateCall,
    creditSummary,
  };
}