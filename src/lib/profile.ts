import { BackendRole, clearSession, getSession, Session } from '@/lib/api/session';
import { clearCachedUserLocation } from '@/lib/userLocationStore';

export type Profile = {
  userId?: number;
  mobile: string;
  role: 'buyer' | 'owner' | 'dealer';
  name: string;
  email: string;
  city: string;
  joinedAt: string;
};

const KEY = 'restamp_profile';

export function backendRoleToUi(role: BackendRole | null | undefined): 'buyer' | 'owner' | 'dealer' {
  if (role === 'OWNER') return 'owner';
  if (role === 'BROKER') return 'dealer';
  return 'buyer';
}

function readStoredCityAndJoined(userId: number): { city: string; joinedAt: string } {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Profile>;
      if (parsed && (!parsed.userId || parsed.userId === userId)) {
        return {
          city: parsed.city || '',
          joinedAt: parsed.joinedAt || new Date().toISOString(),
        };
      }
    }
  } catch {}
  return { city: '', joinedAt: new Date().toISOString() };
}

/**
 * Derive the current user's profile from the active backend session, merged
 * with non-sensitive local UI metadata (city). Never synthesizes a logged-in
 * profile without a valid session or leaks a prior account's phone/email.
 */
export function getProfile(): Profile | null {
  try {
    const session = getSession();
    if (!session) return null;
    const raw = localStorage.getItem(KEY);
    const cached = raw ? (JSON.parse(raw) as Partial<Profile>) : null;
    const sameUser = cached && (!cached.userId || cached.userId === session.userId);
    const meta = readStoredCityAndJoined(session.userId);
    return {
      userId: session.userId,
      mobile: session.phone || '',
      role: backendRoleToUi(session.role),
      name: session.displayName || (sameUser && cached?.name) || '',
      email: session.email || (sameUser && cached?.email) || '',
      city: meta.city,
      joinedAt: meta.joinedAt,
    };
  } catch {
    return null;
  }
}

export function syncProfileFromSession(session: Session): Profile {
  const meta = readStoredCityAndJoined(session.userId);
  const profile: Profile = {
    userId: session.userId,
    mobile: session.phone || '',
    role: backendRoleToUi(session.role),
    name: session.displayName || '',
    email: session.email || '',
    city: meta.city,
    joinedAt: meta.joinedAt,
  };
  saveProfile(profile);
  return profile;
}

// Keep every profile listener (header, dashboards) in step with the backend
// session: re-check when the session changes and periodically for expiry.
if (typeof window !== 'undefined') {
  let signedIn = !!getSession();
  const check = () => {
    const now = !!getSession();
    if (now !== signedIn) {
      signedIn = now;
      window.dispatchEvent(new Event('profile-change'));
    }
  };
  window.addEventListener('restamp-session-change', check);
  window.setInterval(check, 30_000);
}

export function saveProfile(profile: Profile) {
  try {
    localStorage.setItem(KEY, JSON.stringify(profile));
    window.dispatchEvent(new Event('profile-change'));
  } catch {}
}

export function formatPhoneDisplay(phone: string | null | undefined): string {
  const raw = (phone || '').trim();
  if (!raw) return '';
  if (raw.startsWith('+91') && raw.length > 3) return `+91 ${raw.slice(3).trim()}`;
  if (/^\d{10}$/.test(raw)) return `+91 ${raw}`;
  return raw;
}

// Every logout path calls this, so it also ends the backend session.
export function clearProfile() {
  clearSession();
  clearCachedUserLocation();
  try {
    localStorage.removeItem(KEY);
    window.dispatchEvent(new Event('profile-change'));
  } catch {}
}
