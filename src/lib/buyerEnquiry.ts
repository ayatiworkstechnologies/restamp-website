import { sendEnquiry } from '@/lib/api/buyer';
import { errorMessage } from '@/lib/api/client';
import { getSession, loginHref } from '@/lib/api/session';
import { isBackendProperty } from '@/lib/api/mappers';
import {
  blockIfOwnerMode,
  blockIfOwnProperty,
  isBuyerModeRequiredError,
  isOwnPropertyBlockedError,
  promptOwnPropertyBlocked,
  promptSwitchToBuyer,
} from '@/lib/buyerActionGuard';
import { toast } from '@/lib/notify';
import type { Property } from '@/data/properties';

/**
 * Direct buyer -> owner enquiry for the existing enquiry forms:
 * POST /buyer/enquiries {property_listing_id, message}. The backend takes
 * only the listing and the message; the sender is the signed-in account
 * (its name and number come from the backend, not from the form fields).
 *
 * Resolves true only when the backend accepted it (201 new lead, or 200 when
 * the message was added to the buyer's open enquiry). Guests are sent to log
 * in; OWNER mode opens the Switch-to-Buyer modal without issuing a request;
 * every other failure is shown with the existing toast and resolves false.
 */
export async function submitEnquiry(property: Property, message: string): Promise<boolean> {
  if (!isBackendProperty(property)) {
    toast.error('Enquiries are not available for this property.');
    return false;
  }
  const session = getSession();
  if (!session) {
    window.location.assign(loginHref(window.location.pathname + window.location.search));
    return false;
  }
  if (blockIfOwnProperty(property, 'enquire')) return false;
  if (blockIfOwnerMode('contact', session)) return false;
  try {
    await sendEnquiry(property.id, message);
    return true;
  } catch (e) {
    if (isOwnPropertyBlockedError(e)) {
      promptOwnPropertyBlocked('enquire');
      return false;
    }
    if (isBuyerModeRequiredError(e)) {
      promptSwitchToBuyer('contact');
      return false;
    }
    toast.error(errorMessage(e, 'Could not send your enquiry. Please try again.'));
    return false;
  }
}
