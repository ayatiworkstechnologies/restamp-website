import type { MetadataRoute } from 'next';

const DEFAULT_SITE_ORIGIN =
  (process.env.NEXT_PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '') || 'https://restamp.in';
const DEFAULT_BACKEND_URL =
  (process.env.NEXT_PUBLIC_API_URL || '').trim().replace(/\/+$/, '') || 'https://api.restamp.in';

const STATIC_PUBLIC_PATHS = [
  '/',
  '/buy',
  '/rent',
  '/resale',
  '/projects',
  '/pricing',
  '/contact',
  '/about-us',
  '/terms',
  '/privacy-policy',
  '/account-deletion',
] as const;

const SITEMAP_PAGE_SIZE = 100; // Backend /buyer/listings max page_size
const MAX_SITEMAP_PAGES = 20;

interface PublicListingPage {
  items?: Array<{ listing_id?: number }>;
  total?: number;
}

export async function fetchPublicListingIds(
  fetchImpl: typeof fetch = fetch,
  backendUrl: string = DEFAULT_BACKEND_URL,
): Promise<number[]> {
  const ids: number[] = [];
  const seen = new Set<number>();

  for (let page = 1; page <= MAX_SITEMAP_PAGES; page += 1) {
    try {
      const res = await fetchImpl(
        `${backendUrl}/buyer/listings?page=${page}&page_size=${SITEMAP_PAGE_SIZE}`,
        {
          next: { revalidate: 300 },
          signal: AbortSignal.timeout(4000),
        },
      );
      if (!res.ok) break;
      const data = (await res.json()) as PublicListingPage;
      const items = Array.isArray(data.items) ? data.items : [];
      for (const item of items) {
        if (typeof item.listing_id === 'number' && Number.isInteger(item.listing_id) && item.listing_id > 0 && !seen.has(item.listing_id)) {
          seen.add(item.listing_id);
          ids.push(item.listing_id);
        }
      }
      const total = typeof data.total === 'number' ? data.total : ids.length;
      if (items.length === 0 || ids.length >= total) break;
    } catch {
      break;
    }
  }

  return ids;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = DEFAULT_SITE_ORIGIN;
  const entries: MetadataRoute.Sitemap = STATIC_PUBLIC_PATHS.map((path) => ({
    url: `${origin}${path}`,
    changeFrequency: path === '/' ? 'daily' : 'weekly',
    priority: path === '/' ? 1 : 0.8,
  }));

  const listingIds = await fetchPublicListingIds();
  for (const id of listingIds) {
    entries.push({
      url: `${origin}/properties/${id}`,
      changeFrequency: 'daily',
      priority: 0.7,
    });
  }

  return entries;
}
