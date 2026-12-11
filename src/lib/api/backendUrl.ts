const DEFAULT_PROD_API_URL = 'https://api.restamp.in';

function resolveApiBaseUrl(): string {
  const configured = (process.env.NEXT_PUBLIC_API_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  return DEFAULT_PROD_API_URL;
}

/** Public API origin shared by browser requests and server metadata. */
export const BACKEND_URL = resolveApiBaseUrl();

