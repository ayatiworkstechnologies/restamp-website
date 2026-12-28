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
import { getSession, loginHref, useSession } from '@/lib/api/session';
import { isBackendProperty } from '@/lib/api/mappers';
import {
  blockIfOwnerMode,
  blockIfOwnProperty,
  isBuyerModeRequiredError,
  isOwnPropertyBlockedError,
  isOwnerModeActive,
  promptOwnPropertyBlocked,
  promptSwitchToBuyer,
} from '@/lib/buyerActionGuard';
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
  const { session } = useSession();
  const ownerMode = isOwnerModeActive(session);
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
    if (!ownerMode) return;
    setPhone(null);
    setOwnListing(false);
  }, [ownerMode]);

  useEffect(() => {
    const active = session ?? getSession();
    if (!active || active.role !== 'BUYER') return;
    let cancelled = false;
    getContactCredits()
      .then((res) => {
        if (!cancelled) setCreditSummary(res);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [session?.userId, session?.role]);

  const purchaseAreaHref = property.pincode
    ? `/dealer/payment?pincode=${encodeURIComponent(property.pincode)}`
    : '/dealer/payment';

  const reveal = async () => {
    if (phone || loading) return;
    if (!isBackendProperty(property)) {
      toast.error('Contact details are not available for this property.');
      return;
    }
    const active = getSession();
    if (!active) {
      window.location.assign(loginHref(window.location.pathname + window.location.search));
      return;
    }
    if (blockIfOwnProperty(property, 'view_number')) return;
    if (blockIfOwnerMode('view_number', active)) return;
    setLoading(true);
    try {
      const revealed = await revealContact(property.id);
      setPhone(formatIndianPhone(revealed.phone));
      setOwnerName(revealed.ownerName);
      setOwnListing(revealed.ownListing);
      setAreaNotPurchased(false);
      if (getSession()?.role === 'BUYER') {
        getContactCredits()
          .then((res) => setCreditSummary(res))
          .catch(() => undefined);
      }
    } catch (e) {
      if (isOwnPropertyBlockedError(e)) {
        promptOwnPropertyBlocked('view_number');
      } else if (isBuyerModeRequiredError(e)) {
        promptSwitchToBuyer('view_number');
      } else if (isDealerAreaNotPurchased(e)) {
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
            ? 'No valid contact number has been shared for this listing.'
            : errorMessage(e, 'Could not load the number. Please try again.'),
        );
      }
    } finally {
      setLoading(false);
    }
  };

  /** Record a call-button tap only when the user actually taps Call/tel:. */
  const initiateCall = (): boolean => {
    if (blockIfOwnProperty(property, 'view_number')) return false;
    if (blockIfOwnerMode('contact')) return false;
    if (!phone || !isBackendProperty(property) || ownListing || !getSession()) return true;
    recordCall(property.id).catch((e) => {
      if (isOwnPropertyBlockedError(e)) promptOwnPropertyBlocked('view_number');
      else if (isBuyerModeRequiredError(e)) promptSwitchToBuyer('contact');
    });
    return true;
  };

  return {
    phone: ownerMode ? null : phone,
    ownerName,
    ownListing,
    ownerMode,
    loading,
    areaNotPurchased,
    purchaseAreaHref,
    reveal,
    initiateCall,
    creditSummary,
  };
}