import type { MetadataRoute } from 'next';

export function getSiteOrigin(): string {
  const configured = (process.env.NEXT_PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '');
  return configured || 'https://restamp.in';
}

export default function robots(): MetadataRoute.Robots {
  const origin = getSiteOrigin();
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/api/',
          '/owner/',
          '/dealer/',
          '/admin/',
          '/admin-dashboard/',
          '/admin-login',
          '/payments/',
          '/login',
          '/profile',
          '/saved',
          '/viewed',
          '/visits',
          '/enquiries',
        ],
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
  };
}
