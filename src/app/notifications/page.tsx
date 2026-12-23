'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bell,
  Building2,
  CalendarCheck,
  CheckCheck,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { loginHref, useSession } from '@/lib/api/session';
import {
  categoryLabel,
  formatNotificationDateTime,
  resolveNotificationHref,
  type NotificationCategory,
  type NotificationOut,
} from '@/lib/api/notifications';
import {
  deleteNotificationItem,
  loadMoreNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  refreshNotificationList,
  useNotificationSync,
  type NotificationReadFilter,
} from '@/lib/notificationsStore';

const CATEGORY_TABS: Array<{ key: NotificationCategory | null; label: string }> = [
  { key: null, label: 'All' },
  { key: 'PROPERTIES', label: 'Properties' },
  { key: 'VISITS', label: 'Visits' },
  { key: 'SYSTEM', label: 'System' },
];

const READ_FILTERS: Array<{ key: NotificationReadFilter; label: string }> = [
  { key: 'ALL', label: 'All' },
  { key: 'UNREAD', label: 'Unread' },
  { key: 'READ', label: 'Read' },
];

function CategoryIcon({ category }: { category: NotificationCategory }) {
  if (category === 'VISITS') return <CalendarCheck size={17} />;
  if (category === 'SYSTEM') return <ShieldCheck size={17} />;
  return <Building2 size={17} />;
}

export default function NotificationsPage() {
  const router = useRouter();
  const { session } = useSession();
  const state = useNotificationSync(session);

  useEffect(() => {
    if (!session) return;
    void refreshNotificationList({ category: null, readFilter: 'ALL' });
  }, [session?.userId, session?.role]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleCategoryChange = (cat: NotificationCategory | null) => {
    void refreshNotificationList({ category: cat });
  };

  const handleReadFilterChange = (rf: NotificationReadFilter) => {
    void refreshNotificationList({ readFilter: rf });
  };

  const handleOpen = async (item: NotificationOut) => {
    if (!session) return;
    if (!item.is_read) {
      await markNotificationAsRead(item.id);
    }
    const href = resolveNotificationHref(item, session.availableRoles);
    if (href) {
      router.push(href);
    }
  };

  const displayedItems =
    state.readFilter === 'READ' ? state.items.filter((i) => i.is_read) : state.items;
  const hasMore = state.items.length < state.total;

  return (
    <>
      <Header />
      <main className="min-h-screen bg-slate-50/70 py-8 sm:py-12">
        <div className="container-site mx-auto max-w-3xl px-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
                Notifications
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-slate-500">
                {session
                  ? state.unreadCount > 0
                    ? `${state.unreadCount} unread notification${state.unreadCount === 1 ? '' : 's'}`
                    : 'All caught up'
                  : 'Sign in to view your notifications.'}
              </p>
            </div>

            {session && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void refreshNotificationList()}
                  disabled={state.loading || state.refreshing}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 h-10 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw size={14} className={state.refreshing ? 'animate-spin' : ''} />
                  Refresh
                </button>
                {state.unreadCount > 0 && (
                  <button
                    type="button"
                    disabled={state.markingAll}
                    onClick={() => void markAllNotificationsAsRead()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#087ed9] px-4 h-10 text-xs font-bold text-white hover:bg-[#066db9] disabled:opacity-50 cursor-pointer"
                  >
                    <CheckCheck size={14} />
                    {state.markingAll ? 'Updating…' : 'Mark all read'}
                  </button>
                )}
              </div>
            )}
          </div>

          {!session ? (
            <div className="mt-8 rounded-3xl border border-slate-200 bg-white p-10 text-center shadow-xs">
              <Bell size={28} className="mx-auto text-slate-300" />
              <h2 className="mt-3 text-base font-bold text-slate-900">Sign in required</h2>
              <p className="mt-1 text-sm text-slate-500">
                Log in to view your enquiries, visit updates, and account notifications.
              </p>
              <Link
                href={loginHref('/notifications')}
                className="mt-5 inline-flex items-center justify-center rounded-xl bg-[#087ed9] px-5 h-11 text-sm font-bold text-white hover:bg-[#066db9]"
              >
                Login / Register
              </Link>
            </div>
          ) : (
            <>
              {/* Category + Read filters */}
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Notification categories">
                  {CATEGORY_TABS.map(({ key, label }) => {
                    const active = state.category === key;
                    return (
                      <button
                        key={label}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => handleCategoryChange(key)}
                        className={`rounded-full px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${
                          active
                            ? 'bg-[#087ed9] text-white shadow-xs'
                            : 'bg-white border border-slate-200 text-slate-600 hover:border-slate-300 hover:text-slate-900'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                <div className="inline-flex rounded-full bg-slate-200/70 p-0.5">
                  {READ_FILTERS.map(({ key, label }) => {
                    const active = state.readFilter === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleReadFilterChange(key)}
                        className={`rounded-full px-3 py-1 text-[11px] font-semibold transition cursor-pointer ${
                          active
                            ? 'bg-white text-[#087ed9] shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {state.error && (
                <div
                  role="alert"
                  className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700"
                >
                  <span>{state.error}</span>
                  <button
                    type="button"
                    onClick={() => void refreshNotificationList()}
                    className="rounded-lg bg-rose-600 px-3 py-1 font-semibold text-white hover:bg-rose-700 cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              )}

              <div className="mt-5 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs">
                {state.loading && displayedItems.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                    <Loader2 size={24} className="animate-spin text-[#087ed9]" />
                    <p className="mt-2 text-sm">Loading notifications…</p>
                  </div>
                ) : displayedItems.length === 0 ? (
                  <div className="px-6 py-16 text-center">
                    <Bell size={28} className="mx-auto text-slate-300" />
                    <p className="mt-3 text-sm font-semibold text-slate-700">No notifications found</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {state.readFilter === 'UNREAD'
                        ? 'You have no unread notifications in this category.'
                        : state.readFilter === 'READ'
                        ? 'No read notifications among loaded items.'
                        : 'Updates about your enquiries, visits, and listings will appear here.'}
                    </p>
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {displayedItems.map((item) => {
                      const isDeleting = state.pendingDeleteIds.includes(item.id);
                      const isMarking = state.pendingReadIds.includes(item.id);
                      return (
                        <li
                          key={item.id}
                          className={`flex items-start gap-3 sm:gap-4 px-4 sm:px-5 py-4 transition ${
                            !item.is_read ? 'bg-sky-50/50' : 'bg-white'
                          } hover:bg-slate-50`}
                        >
                          <button
                            type="button"
                            onClick={() => void handleOpen(item)}
                            className="flex min-w-0 flex-1 items-start gap-3 sm:gap-4 text-left cursor-pointer"
                          >
                            <span
                              className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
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
                              <span className="flex flex-wrap items-center gap-2">
                                {!item.is_read && (
                                  <span className="h-2 w-2 rounded-full bg-rose-500 shrink-0" />
                                )}
                                <span
                                  className={`text-sm sm:text-base ${
                                    !item.is_read ? 'font-bold text-slate-900' : 'font-semibold text-slate-700'
                                  }`}
                                >
                                  {item.title}
                                </span>
                              </span>
                              <span className="mt-1 block text-xs sm:text-sm leading-relaxed text-slate-600">
                                {item.body}
                              </span>
                              <span className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-400">
                                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-600">
                                  {categoryLabel(item.category)}
                                </span>
                                <span>{formatNotificationDateTime(item.created_at)}</span>
                              </span>
                            </span>
                          </button>

                          <div className="flex items-center gap-1 shrink-0">
                            {!item.is_read && (
                              <button
                                type="button"
                                title="Mark as read"
                                aria-label="Mark as read"
                                disabled={isMarking}
                                onClick={() => void markNotificationAsRead(item.id)}
                                className="rounded-lg p-2 text-[#087ed9] hover:bg-sky-100 disabled:opacity-40 cursor-pointer"
                              >
                                <CheckCheck size={16} />
                              </button>
                            )}
                            <button
                              type="button"
                              title="Delete notification"
                              aria-label="Delete notification"
                              disabled={isDeleting}
                              onClick={() => void deleteNotificationItem(item.id)}
                              className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 cursor-pointer"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {hasMore && (
                <div className="mt-5 flex justify-center">
                  <button
                    type="button"
                    disabled={state.loadingMore}
                    onClick={() => void loadMoreNotifications()}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 h-10 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                  >
                    {state.loadingMore && <Loader2 size={14} className="animate-spin" />}
                    {state.loadingMore ? 'Loading…' : 'Load more'}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
