/**
 * RESTAMP backend API client for the website.
 *
 * - Base URL comes from NEXT_PUBLIC_API_URL. The URL is fixed per page load;
 *   requests never switch hosts after a failure.
 * - Every failure is an ApiError with a `kind` the UI branches on:
 *   login (401) | denied (403) | missing (404) | validation (400/422) |
 *   retry (5xx/other) | timeout | offline. `detail` carries the backend's
 *   static detail string when it sent one (never credentials).
 * - Requests time out after 25 s (the Render free plan cold-starts slowly).
 * - The bearer token is read from the session module; this file never
 *   stores or logs it.
 */
import {
  BackendRole,
  getRefreshToken,
  getSession,
  getSessionToken,
  handleUnauthorized,
  isAccessTokenExpired,
  saveSession,
} from './session';

import { BACKEND_URL } from './backendUrl';

export { BACKEND_URL } from './backendUrl';

/**
 * In development the browser calls the backend through the Next dev server
 * (/backend-api → BACKEND_URL, see next.config.ts). This keeps requests
 * same-origin on localhost and other development hosts, including LAN IPs,
 * even when the backend's CORS allow-list excludes those origins.
 * Production builds call the backend directly.
 */
export const API_BASE_URL =
  process.env.NODE_ENV === 'development' && typeof window !== 'undefined' ? '/backend-api' : BACKEND_URL;
export const REQUEST_TIMEOUT_MS = 25000;

export type ApiErrorKind =
  | 'login'
  | 'denied'
  | 'missing'
  | 'conflict'
  | 'rate_limit'
  | 'validation'
  | 'retry'
  | 'timeout'
  | 'offline';

export class ApiError extends Error {
  kind: ApiErrorKind;
  status: number;
  detail?: string;
  code?: string;
  retryAfter?: number;

  constructor(
    kind: ApiErrorKind,
    status: number,
    message: string,
    detail?: string,
    code?: string,
    retryAfter?: number,
  ) {
    super(message);
    this.kind = kind;
    this.status = status;
    this.detail = detail;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

export function isApiError(e: unknown, kind?: ApiErrorKind): e is ApiError {
  return e instanceof ApiError && (kind === undefined || e.kind === kind);
}

function kindForStatus(status: number): ApiErrorKind {
  if (status === 401) return 'login';
  if (status === 403) return 'denied';
  if (status === 404) return 'missing';
  if (status === 409) return 'conflict';
  if (status === 429) return 'rate_limit';
  if (status === 400 || status === 422) return 'validation';
  return 'retry';
}

/** Plain-language message for an API failure, safe to show to users. */
export function errorMessage(e: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (!isApiError(e)) return fallback;
  switch (e.kind) {
    case 'offline':
      return 'Could not reach the RESTAMP server. Check your connection and try again.';
    case 'timeout':
      return 'The server took too long to respond. Please try again.';
    case 'login':
      return e.detail && e.detail !== 'Unauthorized' ? e.detail : 'Your session has ended. Please log in again.';
    case 'denied':
      if (e.code === 'OWN_PROPERTY_ACTION_BLOCKED') {
        return e.message || 'You cannot perform this action on your own property.';
      }
      if (e.code === 'BUYER_MODE_REQUIRED' || e.detail === 'BUYER role required') {
        return e.message || 'To perform this action, please switch to Buyer mode.';
      }
      return e.detail || "You don't have permission to do that.";
    case 'conflict':
      return e.detail || 'This action conflicts with your account state.';
    case 'rate_limit':
      return e.detail || 'Too many requests. Please wait a moment and try again.';
    case 'missing':
      // FastAPI's own "Not Found" means the route itself does not exist on this server.
      if (!e.detail || e.detail === 'Not Found') return 'This service is not available right now. Please try again later or contact support.';
      return e.detail;
    case 'validation':
      return e.detail && e.detail !== 'Invalid request' ? e.detail : 'Invalid request. Please check the details and try again.';
    default:
      break;
  }
  if (e.status === 402 && e.detail) return e.detail;
  if (e.status === 503) return e.detail || 'The service is temporarily unavailable. Please try again in a few minutes.';
  if (e.status >= 500) return 'Something went wrong on our side. Please try again.';
  return fallback;
}

type Query = Record<string, string | number | boolean | null | undefined>;

function buildUrl(path: string, query?: Query): string {
  const qs = Object.entries(query || {})
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return `${API_BASE_URL}${path}${qs ? `?${qs}` : ''}`;
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  query?: Query;
  body?: unknown;
  /** Send the session token. Public endpoints pass false. */
  auth?: boolean;
  signal?: AbortSignal;
  /** Extra request headers (e.g. Idempotency-Key). */
  headers?: Record<string, string>;
};

let refreshInFlight: Promise<string | null> | null = null;

function parseRoles(raw: unknown): BackendRole[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((r): r is BackendRole => r === 'BUYER' || r === 'OWNER' || r === 'BROKER');
}

function asBackendRole(role: unknown): BackendRole | null {
  return role === 'BUYER' || role === 'OWNER' || role === 'BROKER' ? role : null;
}

/**
 * Single-flight access-token refresh using the stored backend refresh token.
 * Concurrent expired-token requests share one POST /auth/refresh call.
 */
export async function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;

  const currentRefreshToken = getRefreshToken();
  if (!currentRefreshToken) return null;

  refreshInFlight = (async () => {
    try {
      const response = await fetch(buildUrl('/auth/refresh'), {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: currentRefreshToken }),
      });

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) handleUnauthorized();
        return null;
      }

      const data = await response.json();
      const prev = getSession();
      const nextToken = typeof data?.access_token === 'string' ? data.access_token : '';
      if (!nextToken) return null;

      saveSession({
        token: nextToken,
        refreshToken: typeof data?.refresh_token === 'string' ? data.refresh_token : currentRefreshToken,
        userId: typeof data?.user_id === 'number' ? data.user_id : (prev?.userId ?? 0),
        role: asBackendRole(data?.role) ?? prev?.role ?? null,
        displayName: prev?.displayName ?? '',
        email: prev?.email ?? null,
        phone: prev?.phone ?? null,
        profileCompleted: typeof data?.profile_completed === 'boolean' ? data.profile_completed : !!prev?.profileCompleted,
        availableRoles: Array.isArray(data?.available_roles) ? parseRoles(data.available_roles) : (prev?.availableRoles ?? []),
        ownerPaymentPromptSeenAt: data?.owner_payment_prompt_seen_at !== undefined ? data.owner_payment_prompt_seen_at : (prev?.ownerPaymentPromptSeenAt ?? null),
        dealerPaymentPromptSeenAt: data?.dealer_payment_prompt_seen_at !== undefined ? data.dealer_payment_prompt_seen_at : (prev?.dealerPaymentPromptSeenAt ?? null),
        isAdmin: prev?.isAdmin ?? false,
        expiresAt: Date.now() + ((typeof data?.expires_in === 'number' ? data.expires_in : 1800) * 1000),
      });
      return nextToken;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

const SKIP_REFRESH_PATHS = new Set([
  '/auth/refresh',
  '/auth/logout',
  '/auth/delete-account/confirm',
  '/auth/email/otp/request',
  '/auth/email/otp/verify',
  '/auth/otp/request',
  '/auth/otp/verify',
]);

async function executeFetch(path: string, options: RequestOptions, token: string | null): Promise<Response> {
  const { method = 'GET', query, body, signal } = options;
  const headers: Record<string, string> = { Accept: 'application/json', ...(options.headers || {}) };
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);
  const onCallerAbort = () => controller.abort();
  signal?.addEventListener('abort', onCallerAbort, { once: true });

  try {
    return await fetch(buildUrl(path, query), {
      method,
      headers,
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (e) {
    if (timedOut) throw new ApiError('timeout', 0, 'The request timed out.');
    // A caller-initiated abort is rethrown untouched so it is never shown as an error.
    if (signal?.aborted) throw e;
    throw new ApiError('offline', 0, 'Could not reach the server.');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onCallerAbort);
  }
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { auth = true } = options;
  const canRefresh = auth && !SKIP_REFRESH_PATHS.has(path);

  let sentToken: string | null = null;
  if (auth) {
    const existing = getSession();
    if (canRefresh && existing && isAccessTokenExpired(existing) && existing.refreshToken) {
      sentToken = await refreshAccessToken();
    } else {
      sentToken = getSessionToken();
    }
  }

  let response = await executeFetch(path, options, sentToken);

  if (response.status === 401 && canRefresh && getRefreshToken()) {
    const existing = getSession();
    const alreadyRefreshed =
      existing && !isAccessTokenExpired(existing) && existing.token && existing.token !== sentToken
        ? existing.token
        : await refreshAccessToken();

    if (alreadyRefreshed) {
      response = await executeFetch(path, options, alreadyRefreshed);
    }
  }

  if (response.ok) {
    if (response.status === 204) return undefined as T;
    const text = await response.text();
    return (text ? JSON.parse(text) : undefined) as T;
  }

  let detail: string | undefined;
  let code: string | undefined;
  try {
    const data = await response.json();
    if (data && typeof data === 'object') {
      if (typeof data.code === 'string') code = data.code;
      if (typeof data.detail === 'string') {
        detail = data.detail;
      } else if (data.detail && typeof data.detail === 'object') {
        if (typeof data.detail.code === 'string') code = data.detail.code;
        if (typeof data.detail.message === 'string') detail = data.detail.message;
        else if (Array.isArray(data.detail)) {
          const msgs = data.detail.map((item: { msg?: string }) => item?.msg).filter(Boolean);
          if (msgs.length) detail = msgs.join('; ');
        }
      }
      if (!detail && typeof data.message === 'string') {
        detail = data.message;
      }
      if (data.error && typeof data.error === 'object') {
        if (!code && typeof data.error.code === 'string') code = data.error.code;
        if (!detail && typeof data.error.message === 'string') detail = data.error.message;
      } else if (!detail && typeof data.error === 'string') {
        detail = data.error;
      }
    }
  } catch {
    // Non-JSON error body: keep the generic message.
  }

  const retryHeader = response.headers.get('Retry-After');
  const parsedRetry = retryHeader ? Number.parseInt(retryHeader, 10) : NaN;
  const retryAfter = Number.isFinite(parsedRetry) && parsedRetry > 0 ? parsedRetry : undefined;

  // An authenticated request that still fails 401 after refresh means the session ended.
  if (response.status === 401 && auth && !SKIP_REFRESH_PATHS.has(path) && (getSessionToken() || getRefreshToken())) {
    handleUnauthorized();
  }
  throw new ApiError(
    kindForStatus(response.status),
    response.status,
    `Request failed (${response.status}).`,
    detail,
    code,
    retryAfter,
  );
}

export const apiGet = <T>(path: string, query?: Query, auth = true) => apiRequest<T>(path, { query, auth });
export const apiPost = <T>(path: string, body?: unknown, auth = true) => apiRequest<T>(path, { method: 'POST', body, auth });
export const apiPut = <T>(path: string, body?: unknown) => apiRequest<T>(path, { method: 'PUT', body });
export const apiPatch = <T>(path: string, body?: unknown) => apiRequest<T>(path, { method: 'PATCH', body });
export const apiDelete = <T = void>(path: string) => apiRequest<T>(path, { method: 'DELETE' });

export async function apiDownloadBlob(path: string, fallbackFilename = 'download.pdf'): Promise<{ blob: Blob; filename: string }> {
  const execute = async (forceRefresh: boolean) => {
    const existing = getSession();
    let token = getSessionToken();
    if (forceRefresh || (existing && isAccessTokenExpired(existing) && existing.refreshToken)) {
      token = (await refreshAccessToken()) || token;
    }
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return fetch(buildUrl(path), { method: 'GET', headers });
  };
  let res = await execute(false);
  if (res.status === 401 && getRefreshToken()) {
    res = await execute(true);
  }
  if (!res.ok) {
    let detail: string | undefined;
    try {
      const payload = (await res.json()) as { detail?: unknown };
      if (typeof payload?.detail === 'string') detail = payload.detail;
    } catch {
      // ignore non-JSON error body
    }
    throw new ApiError(kindForStatus(res.status), res.status, `Download failed (${res.status}).`, detail);
  }
  const disp = res.headers.get('Content-Disposition') || '';
  const match = /filename="?([^";]+)"?/i.exec(disp);
  return { blob: await res.blob(), filename: match?.[1] || fallbackFilename };
}

// Buyer API endpoints
export const apiGetBuyerListings = <T>(query?: Query, auth = true) => apiRequest<T>('/buyer/listings', { query, auth });
export const apiGetBuyerEnquiries = <T>(query?: Query, auth = true) => apiRequest<T>('/buyer/enquiries', { query, auth });
export const apiPostBuyerEnquiry = <T>(body: unknown) => apiRequest<T>('/buyer/enquiries', { method: 'POST', body });
export const apiGetBuyerEnquiry = <T>(enquiry_id: number, auth = true) => apiRequest<T>(`/buyer/enquiries/${enquiry_id}`, { auth });
export const apiPostBuyerSave = <T>(listing_id: number, auth = true) => apiRequest<T>(`/buyer/saved/${listing_id}`, { method: 'POST', auth });
export const apiGetBuyerSaved = <T>(query?: Query, auth = true) => apiRequest<T>('/buyer/saved', { query, auth });
export const apiDeleteBuyerSave = <T>(listing_id: number, auth = true) => apiRequest<T>(`/buyer/saved/${listing_id}`, { method: 'DELETE', auth });
export const apiPostBuyerVisit = <T>(body: unknown, auth = true) => apiRequest<T>('/buyer/visits', { method: 'POST', body, auth });
export const apiGetBuyerVisits = <T>(query?: Query, auth = true) => apiRequest<T>('/buyer/visits', { query, auth });
export const apiPatchBuyerVisit = <T>(visit_id: number, body: unknown, auth = true) => apiRequest<T>(`/buyer/visits/${visit_id}`, { method: 'PATCH', body, auth });
export const apiPostBuyerViewed = <T>(listing_id: number, auth = true) => apiRequest<T>(`/buyer/viewed/${listing_id}`, { method: 'POST', auth });
export const apiGetBuyerViewed = <T>(query?: Query, auth = true) => apiRequest<T>('/buyer/viewed', { query, auth });
export const apiPostBuyerCallEvent = <T>(listing_id: number, auth = true) => apiRequest<T>(`/buyer/listings/${listing_id}/call-events`, { method: 'POST', auth });
export const apiGetBuyerCallEvents = <T>(query?: Query, auth = true) => apiRequest<T>('/buyer/call-events', { query, auth });
export const apiGetBuyerPlans = <T>(auth = true) => apiRequest<T>('/buyer/plans', { auth });
export const apiGetBuyerPlan = <T>(auth = true) => apiRequest<T>('/buyer/plan', { auth });
export const apiPostBuyerPlanSubscribe = <T>(code: string, body: unknown, auth = true) => apiRequest<T>(`/buyer/plans/${code}/subscribe`, { method: 'POST', body, auth });

// Contact credits API endpoints
export const apiGetContactCredits = <T>() => apiGet<T>('/buyer/contact-credits', undefined, true);
export const apiGetContactCreditHistory = <T>(page?: number, pageSize?: number) =>
  apiGet<T>(`/buyer/contact-credits/history?page=${page ?? 1}&page_size=${pageSize ?? 20}`, undefined, true);
export const apiGetContactUnlocks = <T>(page?: number, pageSize?: number) =>
  apiGet<T>(`/buyer/unlocks?page=${page ?? 1}&page_size=${pageSize ?? 20}`, undefined, true);
export const apiGetContactUnlock = <T>(listing_id: number) => apiGet<T>(`/buyer/unlocks/${listing_id}`, undefined, true);

// Conversation API endpoints
export const apiPostConversation = <T>(body: { other_user_id: number; conversation_type: string; property_listing_id?: number }) =>
  apiRequest<T>('/conversations', { method: 'POST', body });
export const apiGetConversations = <T>(page?: number, pageSize?: number) =>
  apiGet<T>(`/conversations?page=${page ?? 1}&page_size=${pageSize ?? 20}`, undefined, true);
export const apiGetConversation = <T>(conversation_id: number) => apiGet<T>(`/conversations/${conversation_id}`, undefined, true);
export const apiGetConversationMessages = <T>(conversation_id: number, page?: number, pageSize?: number, before_message_id?: number) => {
  const params: Record<string, string> = { page: (page ?? 1).toString(), page_size: (pageSize ?? 50).toString() };
  if (before_message_id !== undefined) params['before_message_id'] = String(before_message_id);
  return apiGet<T>(`/conversations/${conversation_id}/messages?${new URLSearchParams(params)}`, undefined, true);
};
export const apiPostConversationRead = <T>(conversation_id: number) =>
  apiRequest<T>('/conversations/' + conversation_id + '/read', { auth: true });
export const apiPostMessageRead = <T>(conversation_id: number, message_id: number) =>
  apiRequest<T>('/conversations/' + conversation_id + '/messages/read', { auth: true });
export const apiPostConversationMessage = <T>(body: { conversation_id: number; body: string; message_type?: string }) =>
  apiRequest<T>('/conversations/' + body.conversation_id + '/messages', { method: 'POST', body });
export const apiGetConversationUnreadCount = <T>() => apiGet<T>('/conversations/unread-count', undefined, true);

/** Paginated list envelope used by every backend list endpoint. */
export type Page<T> = { items: T[]; page: number; page_size: number; total: number };