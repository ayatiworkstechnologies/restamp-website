'use client';

/**
 * Session-scoped in-memory store for Website in-app notifications.
 *
 * Backend (`GET /notifications*`) is the single source of truth.
 * Zero localStorage caching, zero fake notifications, zero silent fallbacks.
 *
 * Mirrors Restamp-App's notificationsStore.js guarantees:
 * - Bound to `${userId}:${role}`; changing user or role clears items/counts
 *   immediately and bumps `generation` so stale in-flight requests are dropped.
 * - Deduplicates concurrent unread-count and list refreshes.
 * - Deduplicates per-ID mark-read and delete mutations.
 * - Visibility-aware 30-second polling while tab is active + focus refresh.
 */
import { useEffect, useState } from 'react';
import {
  audiencesForRole,
  deleteNotification,
  fetchNotifications,
  fetchNotificationUnreadCount,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationAudience,
  type NotificationCategory,
  type NotificationOut,
} from '@/lib/api/notifications';
import { errorMessage, isApiError } from '@/lib/api/client';
import type { BackendRole, Session } from '@/lib/api/session';

export const NOTIFICATIONS_PAGE_SIZE = 20;
export const UNREAD_POLL_INTERVAL_MS = 30_000;

export type NotificationReadFilter = 'ALL' | 'UNREAD' | 'READ';

export type NotificationsState = {
  sessionKey: string | null;
  audiences: NotificationAudience[];
  items: NotificationOut[];
  unreadCount: number;
  total: number;
  page: number;
  category: NotificationCategory | null;
  readFilter: NotificationReadFilter;
  loaded: boolean;
  loading: boolean;
  refreshing: boolean;
  loadingMore: boolean;
  markingAll: boolean;
  error: string | null;
  unreadError: string | null;
  pendingReadIds: number[];
  pendingDeleteIds: number[];
};

const EMPTY_STATE: NotificationsState = {
  sessionKey: null,
  audiences: [],
  items: [],
  unreadCount: 0,
  total: 0,
  page: 0,
  category: null,
  readFilter: 'ALL',
  loaded: false,
  loading: false,
  refreshing: false,
  loadingMore: false,
  markingAll: false,
  error: null,
  unreadError: null,
  pendingReadIds: [],
  pendingDeleteIds: [],
};

let state: NotificationsState = { ...EMPTY_STATE };
let generation = 0;
let unreadInFlight: Promise<void> | null = null;
let listInFlight: Promise<void> | null = null;
let loadMoreInFlight: Promise<void> | null = null;
let markAllInFlight: Promise<void> | null = null;
const readInFlight = new Set<number>();
const deleteInFlight = new Set<number>();
const listeners = new Set<(s: NotificationsState) => void>();

function emit() {
  const snapshot: NotificationsState = {
    ...state,
    pendingReadIds: Array.from(readInFlight),
    pendingDeleteIds: Array.from(deleteInFlight),
  };
  for (const fn of listeners) fn(snapshot);
}

function setState(patch: Partial<NotificationsState>) {
  state = { ...state, ...patch };
  emit();
}

export function getNotificationsState(): NotificationsState {
  return {
    ...state,
    pendingReadIds: Array.from(readInFlight),
    pendingDeleteIds: Array.from(deleteInFlight),
  };
}

export function subscribeNotifications(fn: (s: NotificationsState) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function keyFor(userId: number | null, role: BackendRole | null): string | null {
  if (!userId) return null;
  return `${userId}:${role || 'NONE'}`;
}

/** Bind store to the active authenticated session. Clears immediately on user/role switch. */
export function setNotificationSession(session: Pick<Session, 'userId' | 'role'> | null): boolean {
  const nextKey = keyFor(session?.userId ?? null, session?.role ?? null);
  if (nextKey === state.sessionKey) return false;

  generation += 1;
  unreadInFlight = null;
  listInFlight = null;
  loadMoreInFlight = null;
  markAllInFlight = null;
  readInFlight.clear();
  deleteInFlight.clear();

  state = {
    ...EMPTY_STATE,
    sessionKey: nextKey,
    audiences: nextKey ? audiencesForRole(session?.role ?? null) : [],
  };
  emit();
  return true;
}

export function clearNotificationSession(): void {
  setNotificationSession(null);
}

export async function refreshNotificationUnreadCount(): Promise<void> {
  if (!state.sessionKey || state.audiences.length === 0) return;
  if (unreadInFlight) return unreadInFlight;

  const gen = generation;
  const audiences = state.audiences;
  const p = fetchNotificationUnreadCount(audiences)
    .then((res) => {
      if (gen !== generation) return;
      setState({
        unreadCount: Math.max(0, Number(res.unread_count) || 0),
        unreadError: null,
      });
    })
    .catch((err) => {
      if (gen !== generation) return;
      if (isApiError(err, 'login')) {
        clearNotificationSession();
        return;
      }
      setState({ unreadError: errorMessage(err, 'Could not load unread count.') });
    })
    .finally(() => {
      if (gen === generation) unreadInFlight = null;
    });
  unreadInFlight = p;
  return p;
}

export async function refreshNotificationList(opts?: {
  category?: NotificationCategory | null;
  readFilter?: NotificationReadFilter;
}): Promise<void> {
  if (!state.sessionKey || state.audiences.length === 0) return;
  const category = opts && 'category' in opts ? opts.category ?? null : state.category;
  const readFilter = opts && 'readFilter' in opts && opts.readFilter ? opts.readFilter : state.readFilter;
  const filterChanged = category !== state.category || readFilter !== state.readFilter;

  if (listInFlight && !filterChanged) return listInFlight;

  const gen = generation;
  const audiences = state.audiences;
  const unreadOnly = readFilter === 'UNREAD';

  setState({
    category,
    readFilter,
    loading: !state.loaded || filterChanged,
    refreshing: state.loaded && !filterChanged,
    error: null,
  });

  const p = fetchNotifications({
    audiences,
    category,
    unreadOnly,
    page: 1,
    pageSize: NOTIFICATIONS_PAGE_SIZE,
  })
    .then((res) => {
      if (gen !== generation) return;
      setState({
        items: Array.isArray(res.items) ? res.items : [],
        total: Math.max(0, Number(res.total) || 0),
        unreadCount: Math.max(0, Number(res.unread_count) || 0),
        page: Math.max(1, Number(res.page) || 1),
        loaded: true,
        loading: false,
        refreshing: false,
        error: null,
        unreadError: null,
      });
    })
    .catch((err) => {
      if (gen !== generation) return;
      if (isApiError(err, 'login')) {
        clearNotificationSession();
        return;
      }
      setState({
        loading: false,
        refreshing: false,
        error: errorMessage(err, 'Could not load notifications. Please try again.'),
      });
    })
    .finally(() => {
      if (gen === generation && listInFlight === p) listInFlight = null;
    });

  listInFlight = p;
  return p;
}

export async function loadMoreNotifications(): Promise<void> {
  if (!state.sessionKey || state.audiences.length === 0) return;
  if (loadMoreInFlight || state.loading || state.refreshing) return;
  if (state.items.length >= state.total) return;

  const gen = generation;
  const nextPage = state.page + 1;
  setState({ loadingMore: true, error: null });

  const p = fetchNotifications({
    audiences: state.audiences,
    category: state.category,
    unreadOnly: state.readFilter === 'UNREAD',
    page: nextPage,
    pageSize: NOTIFICATIONS_PAGE_SIZE,
  })
    .then((res) => {
      if (gen !== generation) return;
      const incoming = Array.isArray(res.items) ? res.items : [];
      const seen = new Set(state.items.map((i) => i.id));
      const merged = [...state.items, ...incoming.filter((i) => !seen.has(i.id))];
      setState({
        items: merged,
        total: Math.max(0, Number(res.total) || 0),
        unreadCount: Math.max(0, Number(res.unread_count) || 0),
        page: nextPage,
        loadingMore: false,
      });
    })
    .catch((err) => {
      if (gen !== generation) return;
      if (isApiError(err, 'login')) {
        clearNotificationSession();
        return;
      }
      setState({
        loadingMore: false,
        error: errorMessage(err, 'Could not load more notifications.'),
      });
    })
    .finally(() => {
      if (gen === generation && loadMoreInFlight === p) loadMoreInFlight = null;
    });

  loadMoreInFlight = p;
  return p;
}

export async function markNotificationAsRead(id: number): Promise<NotificationOut | null> {
  if (!state.sessionKey || readInFlight.has(id)) return null;
  const gen = generation;
  const target = state.items.find((i) => i.id === id);
  if (target?.is_read) return target;

  readInFlight.add(id);
  emit();

  try {
    const updated = await markNotificationRead(id);
    if (gen !== generation) return null;
    const nextItems =
      state.readFilter === 'UNREAD'
        ? state.items.filter((i) => i.id !== id)
        : state.items.map((i) => (i.id === id ? updated : i));
    const wasUnread = target ? !target.is_read : true;
    setState({
      items: nextItems,
      unreadCount: wasUnread ? Math.max(0, state.unreadCount - 1) : state.unreadCount,
      total: state.readFilter === 'UNREAD' && wasUnread ? Math.max(0, state.total - 1) : state.total,
    });
    void refreshNotificationUnreadCount();
    return updated;
  } catch (err) {
    if (gen !== generation) return null;
    if (isApiError(err, 'login')) {
      clearNotificationSession();
      return null;
    }
    setState({ error: errorMessage(err, 'Could not mark notification as read.') });
    return null;
  } finally {
    if (gen === generation) {
      readInFlight.delete(id);
      emit();
    }
  }
}

export async function markAllNotificationsAsRead(): Promise<void> {
  if (!state.sessionKey || state.audiences.length === 0 || markAllInFlight) return;
  const gen = generation;
  setState({ markingAll: true, error: null });

  const p = markAllNotificationsRead(state.audiences)
    .then((res) => {
      if (gen !== generation) return;
      const nowIso = new Date().toISOString();
      const nextItems =
        state.readFilter === 'UNREAD'
          ? []
          : state.items.map((i) => (i.is_read ? i : { ...i, is_read: true, read_at: i.read_at || nowIso }));
      setState({
        items: nextItems,
        unreadCount: Math.max(0, Number(res.unread_count) || 0),
        total: state.readFilter === 'UNREAD' ? 0 : state.total,
        markingAll: false,
      });
    })
    .catch((err) => {
      if (gen !== generation) return;
      if (isApiError(err, 'login')) {
        clearNotificationSession();
        return;
      }
      setState({
        markingAll: false,
        error: errorMessage(err, 'Could not mark all notifications as read.'),
      });
    })
    .finally(() => {
      if (gen === generation && markAllInFlight === p) markAllInFlight = null;
    });

  markAllInFlight = p;
  return p;
}

export async function deleteNotificationItem(id: number): Promise<boolean> {
  if (!state.sessionKey || deleteInFlight.has(id)) return false;
  const gen = generation;
  const target = state.items.find((i) => i.id === id);

  deleteInFlight.add(id);
  emit();

  try {
    await deleteNotification(id);
    if (gen !== generation) return false;
    const wasUnread = Boolean(target && !target.is_read);
    setState({
      items: state.items.filter((i) => i.id !== id),
      total: Math.max(0, state.total - 1),
      unreadCount: wasUnread ? Math.max(0, state.unreadCount - 1) : state.unreadCount,
    });
    void refreshNotificationUnreadCount();
    return true;
  } catch (err) {
    if (gen !== generation) return false;
    if (isApiError(err, 'login')) {
      clearNotificationSession();
      return false;
    }
    setState({ error: errorMessage(err, 'Could not delete notification.') });
    return false;
  } finally {
    if (gen === generation) {
      deleteInFlight.delete(id);
      emit();
    }
  }
}

export function useNotificationsState(): NotificationsState {
  const [snap, setSnap] = useState<NotificationsState>(getNotificationsState);
  useEffect(() => {
    setSnap(getNotificationsState());
    return subscribeNotifications(setSnap);
  }, []);
  return snap;
}

/**
 * Sync store to authenticated session + poll unread count every 30s while
 * visible + refresh on tab focus/visibility change.
 */
export function useNotificationSync(session: Pick<Session, 'userId' | 'role'> | null): NotificationsState {
  const snap = useNotificationsState();
  const userId = session?.userId ?? null;
  const role = session?.role ?? null;

  useEffect(() => {
    const changed = setNotificationSession(session);
    if (!userId) return;
    if (changed || !getNotificationsState().loaded) {
      void refreshNotificationUnreadCount();
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshNotificationUnreadCount();
      }
    };
    const onFocus = () => {
      if (document.visibilityState === 'visible') {
        void refreshNotificationUnreadCount();
      }
    };

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshNotificationUnreadCount();
      }
    }, UNREAD_POLL_INTERVAL_MS);

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, role]);

  return snap;
}
