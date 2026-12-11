import type { Metadata } from 'next';
import type { ListingDetail } from '@/lib/api/buyer';
import { BACKEND_URL } from '@/lib/api/backendUrl';
import { buildPropertyMetadata, FALLBACK_PROPERTY_METADATA } from '@/lib/propertyMetadata';
import PropertyDetailsLoader from '@/components/property/PropertyDetailsLoader';

type PropertyPageProps = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: PropertyPageProps): Promise<Metadata> {
  const { id } = await params;
  if (!/^\d+$/.test(id) || !Number.isSafeInteger(Number(id)) || Number(id) < 1) {
    return FALLBACK_PROPERTY_METADATA;
  }

  try {
    const response = await fetch(`${BACKEND_URL}/buyer/listings/${id}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(3500),
    });
    if (!response.ok) return FALLBACK_PROPERTY_METADATA;
    const detail = (await response.json()) as ListingDetail;
    return buildPropertyMetadata(detail);
  } catch {
    return FALLBACK_PROPERTY_METADATA;
  }
}

export default async function PropertyDetailPage({ params }: PropertyPageProps) {
  const { id } = await params;
  return <PropertyDetailsLoader id={id} />;
}
