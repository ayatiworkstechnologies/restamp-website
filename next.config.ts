import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants';
import path from 'path';

const nextConfig = (phase: string): NextConfig => ({
  // Isolate dev cache from production builds so concurrent `next dev` and `next build`
  // never overwrite each other's webpack-runtime chunk manifest.
  distDir: phase === PHASE_DEVELOPMENT_SERVER ? '.next-dev' : '.next',
  outputFileTracingRoot: path.resolve(__dirname),
  // 75 is the Next.js default; 85 is used by the homepage hero banners.
  images: { qualities: [75, 85] },
  // Dev only: proxy API calls so the site works from any host (localhost, LAN IP,
  // phone) without depending on the backend's CORS allow-list. See src/lib/api/client.ts.
  async rewrites() {
    if (process.env.NODE_ENV !== 'development') return [];
    const backend = (process.env.NEXT_PUBLIC_API_URL || 'https://api.restamp.in').trim().replace(/\/+$/, '');
    return [{ source: '/backend-api/:path*', destination: `${backend}/:path*` }];
  },
  async redirects() {
    return [
      { source: '/terms-and-conditions', destination: '/terms', permanent: true },
      { source: '/contact-us', destination: '/contact', permanent: true },
      // Owner / dealer plan pages were removed; plans are on Plans & Pricing.
      { source: '/owner/plans', destination: '/pricing', permanent: false },
      { source: '/dealer/packages', destination: '/pricing', permanent: false },
      { source: '/dealer/plans', destination: '/pricing', permanent: false },
      { source: '/about', destination: '/about-us', permanent: true },
      { source: '/dealer/dashboard/my-listings', destination: '/dealer/dashboard/properties?space=space', permanent: false },
      { source: '/dealer/dashboard/listing-leads', destination: '/dealer/dashboard/leads?space=space', permanent: false },
      { source: '/agent', destination: '/dealer', permanent: true },
      { source: '/agent/:path*', destination: '/dealer/:path*', permanent: true },
      { source: '/admin-dashboard/users/agents', destination: '/admin-dashboard/users/dealers', permanent: true },
      // Owner Studio's old profile URL: Owners now use the canonical account Profile.
      { source: '/owner/dashboard/profile', destination: '/profile', permanent: false },
      {
        source: '/lease',
        destination: '/buy?purpose=Lease',
        permanent: false,
      },
      {
        source: '/admin',
        destination: '/admin-dashboard',
        permanent: false,
      },
      {
        source: '/dashboard',
        destination: '/admin-dashboard',
        permanent: false,
      },
      {
        source: '/admin-dashboard/login',
        destination: '/admin-login',
        permanent: false,
      },
      {
        source: '/adminlogin',
        destination: '/admin-login',
        permanent: false,
      },
      {
        source: '/admin/login',
        destination: '/admin-login',
        permanent: false,
      },
    ];
  },
});

export default nextConfig;