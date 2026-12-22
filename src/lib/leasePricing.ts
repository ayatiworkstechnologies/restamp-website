/**
 * Lease pricing rules shared by the owner flow and the buyer pages.
 *
 * A Restamp lease is a one-time (lump-sum) amount, not a monthly rent:
 *  - it is saved with price_period TOTAL (rent stays MONTHLY);
 *  - it is shown as "Lease Amount" with no "/month" suffix.
 * Listings saved before this fix may still carry MONTHLY, so display code
 * decides by transaction type, never by price_period alone.
 */

export const LEASE_AMOUNT_LABEL = 'Lease Amount';

/** True for a lease deal, from a backend transaction type ("LEASE") or a UI purpose ("Lease"). */
export function isLeaseDeal(value: string | null | undefined): boolean {
  return String(value || '').trim().toUpperCase() === 'LEASE';
}

/** True only for monthly rent (Rent), never for a lump-sum lease. */
export function isMonthlyRentDeal(value: string | null | undefined): boolean {
  return String(value || '').trim().toUpperCase() === 'RENT';
}

/** Backend price_period for a transaction type: monthly for rent only; sale and lease are totals. */
export function pricePeriodFor(transactionType: string): 'MONTHLY' | 'TOTAL' {
  return isMonthlyRentDeal(transactionType) ? 'MONTHLY' : 'TOTAL';
}

/** Drop a trailing "/mo" or "/month" from a backend price label when the listing is a lease. */
export function leaseSafePriceDisplay(display: string | null | undefined, transactionType: string | null | undefined): string {
  const text = display || '';
  return isLeaseDeal(transactionType) ? text.replace(/\s*\/\s*(mo|month)\.?\s*$/i, '').trim() : text;
}
