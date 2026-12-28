/**
 * Central customer-facing feature gates for Restamp Website.
 *
 * Dealer (BROKER) is temporarily hidden from customer-facing flows while
 * preserving existing Dealer accounts, historical records, Admin Console
 * screens, and the Owner-level `posted_as = "OWNER" | "MEDIATOR"` label.
 */
export const DEALER_ENABLED = false;

export const DEALER_UNAVAILABLE_MESSAGE =
  'Dealer services are temporarily unavailable on Restamp. Your existing account and transaction history remain preserved.';

/**
 * Customer-facing gate for Reva AI assistant. When false, all Reva UI widgets,
 * buttons, and programmatic open events are disabled without removing backend data.
 */
export const REVA_ENABLED = false;
