/**
 * RESTAMP Website in-app notifications API client.
 *
 * Reuses the exact backend contract implemented in Restamp-Backend
 * app/routers/notifications.py and app/schemas.py:
 *   GET    /notifications?audience=&category=&unread_only=&page=&page_size=
 *   GET    /notifications/unread-count?audience=
 *   POST   /notifications/{id}/read
 *   POST   /notifications/read-all?audience=
 *   DELETE /notifications/{id}
 *
 * `audience` MUST be sent as repeated query parameters
 * (e.g. `?audience=BUYER&audience=ACCOUNT`), never comma-joined.
 */
import { apiRequest } from './client';
import type { BackendRole } from './session';

export type NotificationAudience = 'BUYER' | 'OWNER' | 'ACCOUNT';
export type NotificationCategory = 'PROPERTIES' | 'VISITS' | 'SYSTEM';
export type NotificationTargetKind =
  | 'OWNER_LEAD'
  | 'BUYER_ENQUIRY'
  | 'OWNER_VISIT'
  | 'BUYER_VISIT'
  | 'OWNER_LISTING'
  | 'NONE';

export type NotificationTarget = {
  kind: NotificationTargetKind;
  id: number | null;
};

export type NotificationOut = {
  id: number;
  type: string;
  category: NotificationCategory;
  audience: NotificationAudience;
  title: string;
  body: string;
  entity_type: string | null;
  entity_id: number | null;
  property_listing_id: number | null;
  cover_image_url: string | null;
  target: NotificationTarget;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
};

export type NotificationsResponse = {
  items: NotificationOut[];
  page: number;
  page_size: number;
  total: number;
  unread_count: number;
};

export type NotificationUnreadCountOut = {
  unread_count: number;
};

export type NotificationsReadAllOut = {
  updated: number;
  unread_count: number;
};

export const NOTIFICATION_AUDIENCES: readonly NotificationAudience[] = ['BUYER', 'OWNER', 'ACCOUNT'];
export const NOTIFICATION_CATEGORIES: readonly NotificationCategory[] = ['PROPERTIES', 'VISITS', 'SYSTEM'];
export const NOTIFICATIONS_MAX_PAGE_SIZE = 100;

/**
 * Derive the backend audience list from the server-confirmed role.
 * Never exposes Dealer/BROKER customer notifications while Dealer is disabled.
 */
export function audiencesForRole(role: BackendRole | null | undefined): NotificationAudience[] {
  if (role === 'OWNER') return ['OWNER', 'ACCOUNT'];
  if (role === 'BUYER') return ['BUYER', 'ACCOUNT'];
  return ['ACCOUNT'];
}

/**
 * Build repeated `?audience=...` query parameters matching FastAPI's list[Literal] contract.
 * Never comma-joins audience values (backend rejects comma-joined strings with 422).
 */
export function buildNotificationQuery(
  audiences: readonly NotificationAudience[],
  extra: Record<string, string | number | boolean | null | undefined> = {},
): string {
  const unique = NOTIFICATION_AUDIENCES.filter((a) => audiences.includes(a));
  const pairs: Array<[string, string]> = unique.map((a) => ['audience', a]);
  for (const [k, v] of Object.entries(extra)) {
    if (v !== undefined && v !== null && v !== '') {
      pairs.push([k, String(v)]);
    }
  }
  return pairs.length
    ? `?${pairs.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')}`
    : '';
}

function checkedId(id: number): number {
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) throw new Error('Invalid notification id');
  return n;
}

export function fetchNotifications(opts: {
  audiences: readonly NotificationAudience[];
  category?: NotificationCategory | null;
  unreadOnly?: boolean;
  page?: number;
  pageSize?: number;
}): Promise<NotificationsResponse> {
  const page = Math.max(1, Math.floor(Number(opts.page) || 1));
  const pageSize = Math.min(Math.max(1, Math.floor(Number(opts.pageSize) || 20)), NOTIFICATIONS_MAX_PAGE_SIZE);
  const query = buildNotificationQuery(opts.audiences, {
    category: opts.category && NOTIFICATION_CATEGORIES.includes(opts.category) ? opts.category : undefined,
    unread_only: opts.unreadOnly ? 'true' : undefined,
    page,
    page_size: pageSize,
  });
  return apiRequest<NotificationsResponse>(`/notifications${query}`, { auth: true });
}

export function fetchNotificationUnreadCount(
  audiences: readonly NotificationAudience[],
): Promise<NotificationUnreadCountOut> {
  const query = buildNotificationQuery(audiences);
  return apiRequest<NotificationUnreadCountOut>(`/notifications/unread-count${query}`, { auth: true });
}

export function markNotificationRead(id: number): Promise<NotificationOut> {
  return apiRequest<NotificationOut>(`/notifications/${checkedId(id)}/read`, {
    method: 'POST',
    auth: true,
  });
}

export function markAllNotificationsRead(
  audiences: readonly NotificationAudience[],
): Promise<NotificationsReadAllOut> {
  const query = buildNotificationQuery(audiences);
  return apiRequest<NotificationsReadAllOut>(`/notifications/read-all${query}`, {
    method: 'POST',
    auth: true,
  });
}

export function deleteNotification(id: number): Promise<void> {
  return apiRequest<void>(`/notifications/${checkedId(id)}`, {
    method: 'DELETE',
    auth: true,
  });
}

/**
 * Map a backend notification target to an authorized Website route.
 * Returns `null` when the target has no valid destination or when the current
 * account does not hold the required role entitlement.
 */
export function resolveNotificationHref(
  item: Pick<NotificationOut, 'target' | 'type' | 'audience'>,
  availableRoles: readonly BackendRole[],
): string | null {
  const kind = item?.target?.kind;
  const hasOwner = availableRoles.includes('OWNER');
  const hasBuyer = availableRoles.includes('BUYER');
  switch (kind) {
    case 'OWNER_LEAD':
      return hasOwner ? '/owner/dashboard/leads' : null;
    case 'OWNER_VISIT':
      return hasOwner ? '/owner/dashboard/visits' : null;
    case 'OWNER_LISTING':
      return hasOwner ? '/owner/dashboard/properties' : null;
    case 'BUYER_ENQUIRY':
      return hasBuyer ? '/activity' : null;
    case 'BUYER_VISIT':
      return hasBuyer ? '/activity' : null;
    case 'NONE':
      return item.type === 'ACCOUNT_REACTIVATED' || item.audience === 'ACCOUNT' ? '/profile' : null;
    default:
      return null;
  }
}

export function categoryLabel(category: NotificationCategory): string {
  if (category === 'PROPERTIES') return 'Properties';
  if (category === 'VISITS') return 'Visits';
  return 'System';
}

export function formatNotificationRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatNotificationDateTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  return new Date(ts).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}
