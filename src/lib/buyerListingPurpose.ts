export const BUYER_LISTING_PURPOSES = ['Buy', 'Resale', 'Rent', 'Lease'] as const;

export type BuyerListingPurpose = (typeof BUYER_LISTING_PURPOSES)[number];

export function parseBuyerListingPurpose(value: string | string[] | null | undefined): BuyerListingPurpose {
  const first = Array.isArray(value) ? value[0] : value;
  return BUYER_LISTING_PURPOSES.find((purpose) => purpose === first) ?? 'Buy';
}
