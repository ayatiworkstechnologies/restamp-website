'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bell, Building2, CalendarCheck, CheckCheck, Loader2, ShieldCheck, Trash2 } from 'lucide-react';
import type { Profile } from '@/lib/profile';
import { useSession } from '@/lib/api/session';
import {
  categoryLabel,
  formatNotificationRelativeTime,
  resolveNotificationHref,
  type NotificationCategory,
  type NotificationOut,
} from '@/lib/api/notifications';
import {
  deleteNotificationItem,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  refreshNotificationList,
  useNotificationSync,
} from '@/lib/notificationsStore';

function CategoryIcon({ category }: { category: NotificationCategory }) {
  if (category === 'VISITS') return <CalendarCheck size={15} />;
  if (category === 'SYSTEM') return <ShieldCheck size={15} />;
  return <Building2 size={15} />;
}

/**
 * Shared header notification bell backed strictly by Restamp-Backend
 * (`/notifications*`). Uses the server-confirmed session role (`BUYER` | `OWNER`)
 * plus `ACCOUNT` — never localStorage or fake notification records.
 */
export function NotificationBell({ profile }: { profile?: Profile | null }) {
  void profile; // Retained for backward-compatible call sites; session is authoritative.
  const router = useRouter();
  const { session } = useSession();
  const state = useNotificationSync(session);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!session) return null;

  const toggleOpen = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        void refreshNotificationList({ category: null, readFilter: 'ALL' });
      }
      return next;
    });
  };

  const handleRowClick = async (item: NotificationOut) => {
    if (!item.is_read) {
      await markNotificationAsRead(item.id);
    }
    const href = resolveNotificationHref(item, session.availableRoles);
    setOpen(false);
    if (href) {
      router.push(href);
    }
  };

  const unread = state.unreadCount;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        data-testid="notification-bell-btn"
        aria-label={`Notifications${unread > 0 ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={toggleOpen}
        className="relative flex items-center justify-center rounded-xl p-2.5 text-slate-600 transition hover:bg-slate-100 hover:text-[#087ed9] cursor-pointer"
      >
        <Bell size={20} />
        {unread > 0 && (
          <span
            data-testid="notification-unread-badge"
            className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white"
          >
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          data-testid="notification-dropdown"
          className="header-popover absolute right-0 top-12 z-50 w-[min(380px,calc(100vw-24px))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <span className="text-sm font-bold text-slate-900">Notifications</span>
            {unread > 0 && (
              <button
                type="button"
                data-testid="notification-mark-all-btn"
                disabled={state.markingAll}
                onClick={() => void markAllNotificationsAsRead()}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#087ed9] hover:underline disabled:opacity-50 cursor-pointer"
              >
                <CheckCheck size={14} />
                {state.markingAll ? 'Updating…' : 'Mark all read'}
              </button>
            )}
          </div>

          <div className="max-h-[400px] overflow-y-auto">
            {state.loading && state.items.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-slate-400">
                <Loader2 size={20} className="animate-spin text-[#087ed9]" />
                <p className="mt-2 text-xs">Loading notifications…</p>
              </div>
            ) : state.error && state.items.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-xs font-medium text-rose-600">{state.error}</p>
                <button
                  type="button"
                  onClick={() => void refreshNotificationList({ category: null, readFilter: 'ALL' })}
                  className="mt-3 rounded-lg bg-[#087ed9] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#066db9] cursor-pointer"
                >
                  Retry
                </button>
              </div>
            ) : state.items.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-slate-500">You&apos;re all caught up.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {state.items.slice(0, 10).map((item) => {
                  const isDeleting = state.pendingDeleteIds.includes(item.id);
                  const isMarking = state.pendingReadIds.includes(item.id);
                  return (
                    <li
                      key={item.id}
                      className={`group flex gap-3 px-4 py-3 transition ${
                        !item.is_read ? 'bg-sky-50/60' : 'bg-white'
                      } hover:bg-slate-50`}
                    >
                      <button
                        type="button"
                        onClick={() => void handleRowClick(item)}
                        className="flex min-w-0 flex-1 gap-3 text-left cursor-pointer"
                      >
                        <span
                          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                            item.category === 'VISITS'
                              ? 'bg-emerald-50 text-emerald-600'
                              : item.category === 'SYSTEM'
                              ? 'bg-slate-100 text-slate-600'
                              : 'bg-sky-50 text-[#087ed9]'
                          }`}
                        >
                          <CategoryIcon category={item.category} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-start justify-between gap-2">
                            <span
                              className={`text-sm leading-snug ${
                                !item.is_read ? 'font-bold text-slate-900' : 'font-semibold text-slate-700'
                              }`}
                            >
                              {item.title}
                            </span>
                            <span className="shrink-0 text-[11px] text-slate-400">
                              {formatNotificationRelativeTime(item.created_at)}
                            </span>
                          </span>
                          <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">
                            {item.body}
                          </span>
                          <span className="mt-1 inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                            {!item.is_read && <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />}
                            {categoryLabel(item.category)}
                          </span>
                        </span>
                      </button>

                      <div className="flex flex-col items-center gap-1 shrink-0">
                        {!item.is_read && (
                          <button
                            type="button"
                            title="Mark as read"
                            aria-label="Mark as read"
                            disabled={isMarking}
                            onClick={(e) => {
                              e.stopPropagation();
                              void markNotificationAsRead(item.id);
                            }}
                            className="rounded-lg p-1.5 text-[#087ed9] hover:bg-sky-100 disabled:opacity-40 cursor-pointer"
                          >
                            <CheckCheck size={14} />
                          </button>
                        )}
                        <button
                          type="button"
                          title="Delete notification"
                          aria-label="Delete notification"
                          disabled={isDeleting}
                          onClick={(e) => {
                            e.stopPropagation();
                            void deleteNotificationItem(item.id);
                          }}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 text-center">
            <Link
              href="/notifications"
              data-testid="notification-view-all-link"
              onClick={() => setOpen(false)}
              className="text-xs font-bold text-[#087ed9] hover:underline"
            >
              View all notifications
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
