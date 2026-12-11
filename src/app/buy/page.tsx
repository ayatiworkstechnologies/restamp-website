import { Suspense } from 'react';
import type { Metadata } from 'next';
import BuyerSearchPage from '@/components/property/BuyerSearchPage';
import { parseBuyerListingPurpose, type BuyerListingPurpose } from '@/lib/buyerListingPurpose';

const listingMetadata: Record<BuyerListingPurpose, Metadata> = {
  Buy: {
    title: 'Buy Properties in Chennai - Verified Homes, Apartments & Villas | Restamp',
    description: 'Explore homes, apartments, and residential properties listed across Chennai on Restamp.',
  },
  Rent: {
    title: 'Properties for Rent in Chennai | Restamp',
    description: 'Explore homes, apartments, and other properties for rent across Chennai on Restamp.',
  },
  Resale: {
    title: 'Resale Properties in Chennai | Restamp',
    description: 'Explore resale homes, apartments, and other properties across Chennai on Restamp.',
  },
  Lease: {
    title: 'Properties for Lease in Chennai | Restamp',
    description: 'Explore offices, commercial spaces, and other properties for lease across Chennai on Restamp.',
  },
};

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ purpose?: string | string[] }>;
}): Promise<Metadata> {
  const { purpose } = await searchParams;
  return listingMetadata[parseBuyerListingPurpose(purpose)];
}

export default function BuyPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-[#087ed9] border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <BuyerSearchPage />
    </Suspense>
  );
}