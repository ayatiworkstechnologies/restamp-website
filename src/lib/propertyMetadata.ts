import type { Metadata } from 'next';
import type { ListingDetail } from '@/lib/api/buyer';
import { leaseSafePriceDisplay } from '@/lib/leasePricing';

export const FALLBACK_PROPERTY_METADATA: Metadata = {
  title: 'Property Details | Restamp',
  description: 'Verified property details, listing classification, and contact options on Restamp.',
};

const PURPOSE_LABELS: Record<string, string> = {
  BUY: 'for Sale',
  RESALE: 'for Resale',
  RENT: 'for Rent',
  LEASE: 'for Lease',
};

const PROPERTY_TYPE_LABELS: Record<string, string> = {
  APARTMENT: 'Apartment',
  VILLA: 'Villa',
  HOUSE: 'House',
  COMMERCIAL: 'Commercial Property',
  PLOT: 'Plot',
  AGRICULTURAL_LAND: 'Agricultural Land',
};

function cleanPublicText(raw: string | null | undefined, maxLen: number): string {
  const collapsed = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!collapsed) return '';
  return collapsed.length > maxLen ? `${collapsed.slice(0, maxLen - 1).trimEnd()}…` : collapsed;
}

/**
 * Build SEO, OpenGraph, and Twitter metadata strictly from approved public
 * listing fields. Never reads or emits phone numbers, emails, coordinates,
 * or full street/unit addresses.
 */
export function buildPropertyMetadata(
  detail: (ListingDetail & { property_subtype?: string | null }) | null | undefined,
): Metadata {
  if (!detail) return FALLBACK_PROPERTY_METADATA;

  const propType =
    cleanPublicText(detail.property_subtype, 64) ||
    PROPERTY_TYPE_LABELS[(detail.property_type || '').toUpperCase()] ||
    '';
  const bhk =
    typeof detail.bedrooms === 'number' && detail.bedrooms > 0
      ? `${detail.bedrooms >= 5 ? '4+' : detail.bedrooms} BHK`
      : '';
  const subject = [bhk, propType].filter(Boolean).join(' ') || cleanPublicText(detail.title, 80);
  if (!subject) return FALLBACK_PROPERTY_METADATA;

  const purpose = PURPOSE_LABELS[(detail.transaction_type || '').toUpperCase()] || '';
  const place = [cleanPublicText(detail.locality, 60), cleanPublicText(detail.city, 60)]
    .filter(Boolean)
    .join(', ');
  const summary = [subject, purpose, place ? `in ${place}` : ''].filter(Boolean).join(' ');
  const price = cleanPublicText(leaseSafePriceDisplay(detail.price_display, detail.transaction_type), 40);
  const title = price ? `${summary} - ${price} | Restamp` : `${summary} | Restamp`;

  const publicDesc = cleanPublicText(detail.description, 155);
  const description =
    publicDesc ||
    `Explore this ${summary}${price ? ` listed at ${price}` : ''} on Restamp. View verified property details and photos.`;

  const cover =
    typeof detail.cover_image_url === 'string' && /^https?:\/\//i.test(detail.cover_image_url.trim())
      ? detail.cover_image_url.trim()
      : null;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'website',
      ...(cover ? { images: [{ url: cover }] } : {}),
    },
    twitter: {
      card: cover ? 'summary_large_image' : 'summary',
      title,
      description,
      ...(cover ? { images: [cover] } : {}),
    },
  };
}
