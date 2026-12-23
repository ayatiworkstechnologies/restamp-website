/**
 * Account and role helpers on top of the session (endpoints verified against
 * Restamp-backend app/routers/auth.py and users.py).
 *
 * - POST /auth/email/otp/request, POST /auth/email/otp/verify
 * - POST /auth/complete-registration
 * - GET /auth/me -> MeOut (authoritative user, roles, and first-login flags)
 * - POST /users/me/role {role} -> {user_id, role}
 * - POST /users/me/first-login-complete {role} -> MeOut
 * - POST /auth/refresh, POST /auth/logout
 */
import { apiGet, apiPost, isApiError } from './client';
import {
  BackendRole,
  clearSession,
  getSession,
  saveSession,
  Session,
  updateSession,
} from './session';
import { clearProfile, syncProfileFromSession } from '@/lib/profile';
import type { UserLocationRecord } from './userLocation';
import { clearCachedUserLocation, setCachedUserLocation } from '@/lib/userLocationStore';

export type EmailOtpRequestOut = {
  message: string;
  expires_in_seconds: number;
};

export type TokenOut = {
  access_token: string;
  refresh_token?: string | null;
  token_type: string;
  expires_in: number;
  user_id: number;
  role: string | null;
  profile_completed: boolean;
  available_roles: string[];
  pending_role?: string | null;
  owner_payment_prompt_seen_at?: string | null;
  dealer_payment_prompt_seen_at?: string | null;
};

export type MeOut = {
  id: number;
  display_name: string;
  phone: string | null;
  email: string | null;
  email_verified: boolean;
  role: string | null;
  providers: string[];
  is_admin: boolean;
  profile_completed: boolean;
  available_roles: string[];
  capabilities?: Record<string, unknown> | null;
  pending_role?: string | null;
  owner_payment_prompt_seen_at: string | null;
  dealer_payment_prompt_seen_at: string | null;
  saved_location?: UserLocationRecord | null;
};

export function asRole(role: string | null | undefined): BackendRole | null {
  return role === 'BUYER' || role === 'OWNER' || role === 'BROKER' ? role : null;
}

export function normalizeRoles(roles: readonly (string | null | undefined)[] | null | undefined): BackendRole[] {
  const out: BackendRole[] = [];
  for (const r of roles || []) {
    const valid = asRole(r);
    if (valid && !out.includes(valid)) out.push(valid);
  }
  return out;
}

export function roleLabel(role: BackendRole): string {
  if (role === 'OWNER') return 'Owner';
  if (role === 'BROKER') return 'Dealer';
  return 'Buyer';
}

export function roleDescription(role: BackendRole): string {
  if (role === 'OWNER') return 'List your property and connect directly with verified buyers.';
  if (role === 'BROKER') return 'Subscribe to PIN-code areas, post client mandates, and manage leads.';
  return 'Discover verified properties across India, save favorites, and book visits.';
}

export function applyMeToSession(me: MeOut): Session {
  const patch: Partial<Session> = {
    userId: me.id,
    displayName: me.display_name,
    email: me.email,
    emailVerified: !!me.email_verified,
    phone: me.phone,
    role: asRole(me.role),
    isAdmin: !!me.is_admin,
    profileCompleted: !!me.profile_completed,
    availableRoles: normalizeRoles(me.available_roles),
    ownerPaymentPromptSeenAt: me.owner_payment_prompt_seen_at ?? null,
    dealerPaymentPromptSeenAt: me.dealer_payment_prompt_seen_at ?? null,
  };
  updateSession(patch);
  const session = getSession();
  if (!session) throw new Error('Session ended');
  syncProfileFromSession(session);
  if ('saved_location' in me) {
    setCachedUserLocation(me.saved_location ?? null);
  }
  return session;
}

/** Re-read the account from the backend and refresh the cached session fields. */
export async function fetchMe(): Promise<MeOut> {
  const me = await apiGet<MeOut>('/auth/me');
  applyMeToSession(me);
  return me;
}

export async function refreshMe(): Promise<Session> {
  await fetchMe();
  const session = getSession();
  if (!session) throw new Error('Session ended');
  return session;
}

export type EmailOtpVerifyOut = {
  requires_registration?: boolean;
  registration_token?: string | null;
  registration_expires_in?: number | null;
  verified_email?: string | null;
  access_token?: string | null;
  refresh_token?: string | null;
  token_type?: string;
  expires_in?: number | null;
  user_id?: number | null;
  role?: string | null;
  profile_completed?: boolean;
  available_roles?: string[];
  pending_role?: string | null;
  owner_payment_prompt_seen_at?: string | null;
  dealer_payment_prompt_seen_at?: string | null;
};

export type PendingRegistration = {
  registrationToken: string;
  verifiedEmail: string;
  expiresAt: number;
  displayName?: string;
  mobile?: string;
  role?: 'buyer' | 'owner' | 'dealer';
};

export type VerifyEmailOtpResult =
  | { status: 'authenticated'; me: MeOut }
  | { status: 'needs_registration'; pending: PendingRegistration };

const PENDING_REG_KEY = 'restamp_pending_registration';

function pendingRegStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

export function savePendingRegistration(pending: PendingRegistration): void {
  const s = pendingRegStorage();
  if (!s) return;
  try {
    s.setItem(PENDING_REG_KEY, JSON.stringify(pending));
  } catch {
    // ignore storage errors
  }
}

export function getPendingRegistration(): PendingRegistration | null {
  const s = pendingRegStorage();
  if (!s) return null;
  try {
    const raw = s.getItem(PENDING_REG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingRegistration>;
    if (
      !parsed ||
      typeof parsed.registrationToken !== 'string' ||
      !parsed.registrationToken ||
      typeof parsed.verifiedEmail !== 'string' ||
      !parsed.verifiedEmail ||
      typeof parsed.expiresAt !== 'number' ||
      Date.now() >= parsed.expiresAt
    ) {
      s.removeItem(PENDING_REG_KEY);
      return null;
    }
    return {
      registrationToken: parsed.registrationToken,
      verifiedEmail: parsed.verifiedEmail,
      expiresAt: parsed.expiresAt,
      displayName: typeof parsed.displayName === 'string' ? parsed.displayName : '',
      mobile: typeof parsed.mobile === 'string' ? parsed.mobile : '',
      role: parsed.role === 'owner' || parsed.role === 'dealer' ? parsed.role : 'buyer',
    };
  } catch {
    s.removeItem(PENDING_REG_KEY);
    return null;
  }
}

export function clearPendingRegistration(): void {
  const s = pendingRegStorage();
  if (!s) return;
  try {
    s.removeItem(PENDING_REG_KEY);
  } catch {
    // ignore storage errors
  }
}

export async function requestEmailOtp(email: string): Promise<EmailOtpRequestOut> {
  return apiPost<EmailOtpRequestOut>('/auth/email/otp/request', { email: email.trim() }, false);
}

export async function verifyEmailOtp(email: string, code: string): Promise<VerifyEmailOtpResult> {
  const res = await apiPost<EmailOtpVerifyOut>(
    '/auth/email/otp/verify',
    { email: email.trim(), code: code.trim() },
    false,
  );
  if (res.requires_registration && res.registration_token) {
    const pending: PendingRegistration = {
      registrationToken: res.registration_token,
      verifiedEmail: (res.verified_email || email).trim(),
      expiresAt: Date.now() + (res.registration_expires_in || 900) * 1000,
    };
    savePendingRegistration(pending);
    return { status: 'needs_registration', pending };
  }
  clearPendingRegistration();
  if (!res.access_token || typeof res.user_id !== 'number') {
    throw new Error('Could not establish session after verification.');
  }
  saveSession({
    token: res.access_token,
    refreshToken: res.refresh_token ?? null,
    userId: res.user_id,
    role: asRole(res.role),
    displayName: '',
    email: (res.verified_email || email).trim(),
    emailVerified: true,
    phone: null,
    profileCompleted: !!res.profile_completed,
    availableRoles: normalizeRoles(res.available_roles),
    ownerPaymentPromptSeenAt: res.owner_payment_prompt_seen_at ?? null,
    dealerPaymentPromptSeenAt: res.dealer_payment_prompt_seen_at ?? null,
    isAdmin: false,
    expiresAt: Date.now() + (res.expires_in || 1800) * 1000,
  });
  return { status: 'authenticated', me: await fetchMe() };
}

export type CompleteEmailRegistrationOut = {
  token: TokenOut;
  user: MeOut;
};

export async function completeEmailRegistration(payload: {
  registration_token: string;
  display_name: string;
  phone: string;
  role?: BackendRole;
}): Promise<MeOut> {
  const res = await apiPost<CompleteEmailRegistrationOut>(
    '/auth/email/complete-registration',
    {
      registration_token: payload.registration_token,
      display_name: payload.display_name.trim(),
      phone: payload.phone.trim(),
      ...(payload.role ? { role: payload.role } : {}),
    },
    false,
  );
  const tok = res.token;
  const user = res.user;
  saveSession({
    token: tok.access_token,
    refreshToken: tok.refresh_token ?? null,
    userId: tok.user_id,
    role: asRole(tok.role),
    displayName: user.display_name || '',
    email: user.email || null,
    emailVerified: !!user.email_verified,
    phone: user.phone || null,
    profileCompleted: !!user.profile_completed,
    availableRoles: normalizeRoles(user.available_roles),
    ownerPaymentPromptSeenAt: tok.owner_payment_prompt_seen_at ?? null,
    dealerPaymentPromptSeenAt: tok.dealer_payment_prompt_seen_at ?? null,
    isAdmin: !!user.is_admin,
    expiresAt: Date.now() + (tok.expires_in || 1800) * 1000,
  });
  clearPendingRegistration();
  applyMeToSession(user);
  return user;
}

export async function completeRegistration(payload: {
  display_name: string;
  email?: string | null;
  phone: string;
  role?: BackendRole;
}): Promise<MeOut> {
  const me = await apiPost<MeOut>('/auth/complete-registration', {
    display_name: payload.display_name.trim(),
    email: payload.email ? payload.email.trim() : null,
    phone: payload.phone.trim(),
    ...(payload.role ? { role: payload.role } : {}),
  });
  applyMeToSession(me);
  return me;
}

export async function markFirstLoginComplete(role: 'OWNER' | 'BROKER'): Promise<MeOut> {
  const me = await apiPost<MeOut>('/users/me/first-login-complete', { role });
  applyMeToSession(me);
  return me;
}

export async function logoutSession(): Promise<void> {
  try {
    if (getSession()) {
      await apiPost('/auth/logout', {});
    }
  } catch {
    // Best-effort revocation; always clear local state.
  } finally {
    clearProfile();
    clearCachedUserLocation();
  }
}

export function completeDeletedAccountLocalSession(): void {
  clearSession();
  clearProfile();
  clearCachedUserLocation();
}

export type EmailChangeRequestOut = {
  message: string;
  new_email: string;
  expires_in_seconds: number;
  resend_cooldown_seconds: number;
};

export async function requestEmailVerificationChange(newEmail: string): Promise<EmailChangeRequestOut> {
  return apiPost<EmailChangeRequestOut>('/users/me/email/change/request', { new_email: newEmail.trim() });
}

export async function verifyEmailVerificationChange(newEmail: string, code: string): Promise<MeOut> {
  await apiPost('/users/me/email/change/verify', {
    new_email: newEmail.trim(),
    code: code.trim(),
  });
  return fetchMe();
}

export type AuthenticatedDeleteRequestOut = {
  request_ref: string;
  status: 'PENDING_VERIFICATION' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  channel: 'EMAIL_OTP' | 'PHONE_OTP';
  masked_destination: string;
  expires_in_seconds: number;
  message: string;
};

export type ExternalDeleteRequestOut = {
  request_ref: string;
  status: 'PENDING_VERIFICATION' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  channel: 'EMAIL_OTP' | 'PHONE_OTP';
  expires_in_seconds: number;
  message: string;
};

export type AccountDeletionCompleteOut = {
  request_ref: string;
  status: 'COMPLETED';
  completed_at: string;
  message: string;
};

export type AccountDeletionStatusOut = {
  request_ref: string;
  status: 'PENDING_VERIFICATION' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  source: 'IN_APP' | 'WEBSITE';
  created_at: string;
  completed_at: string | null;
};

export async function requestAuthenticatedAccountDeletion(): Promise<AuthenticatedDeleteRequestOut> {
  return apiPost<AuthenticatedDeleteRequestOut>('/auth/delete-account/request', { channel: 'EMAIL' });
}

export async function confirmAuthenticatedAccountDeletion(payload: {
  code: string;
  confirmationText: string;
  requestRef?: string | null;
}): Promise<AccountDeletionCompleteOut> {
  return apiPost<AccountDeletionCompleteOut>('/auth/delete-account/confirm', {
    code: payload.code.trim(),
    confirmation_text: payload.confirmationText.trim(),
    request_ref: payload.requestRef || undefined,
  });
}

export async function requestExternalAccountDeletion(
  identifier: string,
  channel: 'EMAIL' | 'PHONE' = 'EMAIL',
): Promise<ExternalDeleteRequestOut> {
  return apiPost<ExternalDeleteRequestOut>(
    '/account-deletion/request',
    { channel, identifier: identifier.trim() },
    false,
  );
}

export async function confirmExternalAccountDeletion(payload: {
  identifier: string;
  code: string;
  confirmationText: string;
  requestRef?: string | null;
  channel?: 'EMAIL' | 'PHONE';
}): Promise<AccountDeletionCompleteOut> {
  return apiPost<AccountDeletionCompleteOut>(
    '/account-deletion/confirm',
    {
      channel: payload.channel || 'EMAIL',
      identifier: payload.identifier.trim(),
      code: payload.code.trim(),
      confirmation_text: payload.confirmationText.trim(),
      request_ref: payload.requestRef || undefined,
    },
    false,
  );
}

export async function getAccountDeletionStatus(requestRef: string): Promise<AccountDeletionStatusOut> {
  return apiGet<AccountDeletionStatusOut>(
    `/account-deletion/status/${encodeURIComponent(requestRef.trim().toUpperCase())}`,
    undefined,
    false,
  );
}

let switching: { role: BackendRole; promise: Promise<void> } | null = null;

// The backend writes a role-history row on every call, so concurrent
// switches to the same role share one request.
export function switchRole(role: BackendRole): Promise<void> {
  if (switching?.role === role) return switching.promise;
  const promise = apiPost<{ user_id: number; role: string }>('/users/me/role', { role })
    .then((out) => updateSession({ role: asRole(out.role) }))
    .finally(() => {
      if (switching?.promise === promise) switching = null;
    });
  switching = { role, promise };
  return promise;
}

export async function selectRoleAndConfirm(role: BackendRole): Promise<MeOut> {
  await apiPost<{ user_id: number; role: string }>('/users/me/role', { role });
  return fetchMe();
}

export async function ensureRole(role: BackendRole): Promise<void> {
  if (getSession()?.role === role) return;
  await switchRole(role);
}

function isWrongRole(e: unknown, role: BackendRole): boolean {
  return isApiError(e, 'denied') && e.detail === `${role} role required`;
}

export async function withRole<T>(role: BackendRole, request: () => Promise<T>): Promise<T> {
  await ensureRole(role);
  try {
    return await request();
  } catch (e) {
    if (!isWrongRole(e, role)) throw e;
    await switchRole(role);
    return request();
  }
}

export async function inRole<T>(role: BackendRole, request: () => Promise<T>): Promise<T> {
  try {
    return await request();
  } catch (e) {
    if (isWrongRole(e, role)) await refreshMe().catch(() => undefined);
    throw e;
  }
}
