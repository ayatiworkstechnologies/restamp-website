import { redirect } from 'next/navigation';
import { parseBuyerBhkQuery, setBuyerBhkQuery } from '@/lib/buyerListingBhk';

export default async function ResaleIndexPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  if (params?.role === 'owner' || params?.owner === 'true') {
    redirect('/sell?purpose=Resale');
  }
  const next = new URLSearchParams();
  for (const [k, v] of Object.entries(params || {})) {
    if (typeof v === 'string' && v) next.set(k, v);
    else if (Array.isArray(v) && v[0]) next.set(k, v[0]);
  }
  setBuyerBhkQuery(next, parseBuyerBhkQuery(next.get('bhk')));
  next.set('purpose', 'Resale');
  redirect(`/buy?${next.toString()}`);
}
