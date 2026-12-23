const FALLBACK_ADMIN_REDIRECT = '/admin';
const INTERNAL_ORIGIN = 'https://restamp.local';

/**
 * Validate an admin login `redirect` query parameter so only safe internal
 * relative paths are accepted. Prevents open redirects to external origins,
 * protocol-relative URLs (`//...`), backslash-prefixed paths (`/\...`), and
 * login self-redirect loops.
 */
export function sanitizeAdminRedirect(raw: string | null | undefined): string {
  if (typeof raw !== 'string') return FALLBACK_ADMIN_REDIRECT;
  const trimmed = raw.trim();
  if (!trimmed || !trimmed.startsWith('/')) return FALLBACK_ADMIN_REDIRECT;
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\') || trimmed.includes('\\')) {
    return FALLBACK_ADMIN_REDIRECT;
  }
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return FALLBACK_ADMIN_REDIRECT;

  try {
    const parsed = new URL(trimmed, INTERNAL_ORIGIN);
    if (parsed.origin !== INTERNAL_ORIGIN) return FALLBACK_ADMIN_REDIRECT;
    const normalizedPath = parsed.pathname;
    if (normalizedPath === '/admin/login' || normalizedPath === '/admin-login') {
      return FALLBACK_ADMIN_REDIRECT;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return FALLBACK_ADMIN_REDIRECT;
  }
}
