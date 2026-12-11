import type { Metadata } from 'next';
import PropertyDetailsLoader from '@/components/property/PropertyDetailsLoader';
import type { ListingDetail } from '@/lib/api/buyer';
import { BACKEND_URL } from '@/lib/api/backendUrl';
import { detailToProperty } from '@/lib/api/mappers';

type PropertyPageProps = { params: Promise<{ id: string }> };

const fallbackMetadata: Metadata = {
  title: 'Property Details | Restamp',
  description: 'Verified property details and direct owner contact on Restamp.',
};

const purposeText = { Buy: 'for Sale', Rent: 'for Rent', Resale: 'for Resale', Lease: 'for Lease' };

export async function generateMetadata({ params }: PropertyPageProps): Promise<Metadata> {
  const { id } = await params;
  if (!/^\d+$/.test(id) || !Number.isSafeInteger(Number(id)) || Number(id) < 1) return fallbackMetadata;

  try {
    const response = await fetch(`${BACKEND_URL}/buyer/listings/${id}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(3500),
    });
    if (!response.ok) return fallbackMetadata;
    const property = detailToProperty(await response.json() as ListingDetail);
    const type = property.propertyType?.trim();
    const locality = (property.locality || property.city)?.trim();
    const purpose = property.purpose && purposeText[property.purpose];
    const subject = [property.bhk, type].filter(Boolean).join(' ') || property.name?.trim();
    if (!subject) return fallbackMetadata;

    const summary = [subject, purpose, locality && `in ${locality}`].filter(Boolean).join(' ');
    return {
      title: `${summary} | Restamp`,
      description: `Explore this ${summary} on Restamp. See listing details, photos and available property information.`,
    };
  } catch {
    return fallbackMetadata;
  }
}

export default async function PropertyDetailPage({ params }: PropertyPageProps) {
  const { id } = await params;
  return <PropertyDetailsLoader id={id} />;
}
