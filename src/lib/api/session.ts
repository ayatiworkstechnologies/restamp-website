/**
 * Signed-in session for the website (buyers, owners and admins share it:
 * an admin is a normal user whose admin rights the backend checks per request).
 *
 * - Stored in sessionStorage: it survives reloads in the same tab and is
 *   cleared when the tab closes. Supports access-token refresh via the
 *   backend's single-use refresh token while keeping sensitive tokens out
 *   of URLs, console logs, and localStorage.
 * - The role here is only a cache of the backend's current role for UI
 *   decisions (where to send the user, which mode to show). Every protected
 *   request is authorized by the backend, never by this value.
 * - Nothing here logs tokens, emails, or phone numbers.
 */
import { useEffect, useState } from 'react';

export type BackendRole = 'BUYER' | 'OWNER' | 'BROKER';

export type Session = {
  token: string;
  refreshToken?: string | null;
  userId: number;
  role: BackendRole | null;
  displayName: string;
  email?: string | null;
  emailVerified?: boolean;
  phone?: string | null;
  profileCompleted: boolean;
  availableRoles: BackendRole[];
  ownerPaymentPromptSeenAt?: string | null;
  dealerPaymentPromptSeenAt?: string | null;
  isAdmin: boolean;
  /** Epoch milliseconds when the access token stops being accepted. */
  expiresAt: number;
};

const KEY = 'restamp_session';
const EVENT = 'restamp-session-change';
// Treat the token as expired slightly early so a request never races the expiry.
const EXPIRY_MARGIN_MS = 30_000;

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

function notify() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENT));
}

export function isAccessTokenExpired(session: Pick<Session, 'token' | 'expiresAt'>): boolean {
  return !session.token || Date.now() >= session.expiresAt - EXPIRY_MARGIN_MS;
}

export function getSession(): Session | null {
  const s = storage();
  if (!s) return null;
  try {
    const raw = s.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Session>;
    if (!parsed || typeof parsed.userId !== 'number') {
      s.removeItem(KEY);
      return null;
    }
    const expired = !parsed.token || typeof parsed.expiresAt !== 'number' || Date.now() >= parsed.expiresAt - EXPIRY_MARGIN_MS;
    if (expired && !parsed.refreshToken) {
      s.removeItem(KEY);
      return null;
    }
    return {
      token: parsed.token ?? '',
      refreshToken: parsed.refreshToken ?? null,
      userId: parsed.userId,
      role: parsed.role === 'BUYER' || parsed.role === 'OWNER' || parsed.role === 'BROKER' ? parsed.role : null,
      displayName: parsed.displayName ?? '',
      email: parsed.email ?? null,
      emailVerified: !!parsed.emailVerified,
      phone: parsed.phone ?? null,
      profileCompleted: !!parsed.profileCompleted,
      availableRoles: Array.isArray(parsed.availableRoles)
        ? parsed.availableRoles.filter((r): r is BackendRole => r === 'BUYER' || r === 'OWNER' || r === 'BROKER')
        : [],
      ownerPaymentPromptSeenAt: parsed.ownerPaymentPromptSeenAt ?? null,
      dealerPaymentPromptSeenAt: parsed.dealerPaymentPromptSeenAt ?? null,
      isAdmin: !!parsed.isAdmin,
      expiresAt: typeof parsed.expiresAt === 'number' ? parsed.expiresAt : 0,
    };
  } catch {
    return null;
  }
}

export function getSessionToken(): string | null {
  const session = getSession();
  if (!session || isAccessTokenExpired(session)) return null;
  return session.token;
}

export function getRefreshToken(): string | null {
  return getSession()?.refreshToken ?? null;
}

export function saveSession(
  session: Omit<Session, 'profileCompleted' | 'availableRoles'> & {
    profileCompleted?: boolean;
    availableRoles?: BackendRole[];
  },
) {
  const normalized: Session = {
    ...session,
    profileCompleted: !!session.profileCompleted,
    availableRoles: session.availableRoles ?? [],
  };
  try {
    storage()?.setItem(KEY, JSON.stringify(normalized));
  } catch {
    // Storage refused (private mode quota): the user stays signed out.
  }
  notify();
}

export function updateSession(patch: Partial<Session>) {
  const current = getSession();
  if (current) saveSession({ ...current, ...patch });
}

export function clearSession() {
  try {
    storage()?.removeItem(KEY);
  } catch {}
  notify();
}

/** Called by the API client when the backend rejects the token (401). */
export function handleUnauthorized() {
  clearSession();
}

/**
 * Current session, kept in sync with sign-in/out in this tab and with the
 * token's expiry. `ready` is false until the first client-side read, so
 * pages can avoid flashing signed-out UI during hydration.
 */
export function useSession(): { session: Session | null; ready: boolean } {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const sync = () => {
      setSession(getSession());
      setReady(true);
    };
    sync();
    window.addEventListener(EVENT, sync);
    // Re-check periodically so an expired token signs the user out.
    const timer = window.setInterval(sync, 30_000);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.clearInterval(timer);
    };
  }, []);

  return { session, ready };
}

/** Login URL that returns to `next` after signing in. */
export function loginHref(next?: string, role?: 'buyer' | 'owner' | 'dealer' | 'agent'): string {
  const params = new URLSearchParams();
  if (role) params.set('role', role);
  if (next) params.set('next', next);
  const qs = params.toString();
  return `/login${qs ? `?${qs}` : ''}`;
}

/** A backend display name that is still the phone number the account was created with. */
export function isPlaceholderName(name: string | null | undefined): boolean {
  return !name || /^\+?\d{10,15}$/.test(name.trim());
}