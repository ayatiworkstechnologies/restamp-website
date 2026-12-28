"use client";

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import PropertyCard from '@/components/property/PropertyCard';
import type { Property } from '@/data/properties';
import { formatPhoneDisplay, getProfile, type Profile } from '@/lib/profile';
import {
  useBuyerActivity,
  type ActivityEntry,
  type VisitEntry,
} from '@/lib/activity';
import {
  getEnquiryDetail,
  sendEnquiry,
  updateVisitStatus,
  type EnquiryThreadMessage,
} from '@/lib/api/buyer';
import { errorMessage } from '@/lib/api/client';
import {
  blockIfOwnerMode,
  isBuyerModeRequiredError,
  isOwnPropertyBlockedError,
  promptOwnPropertyBlocked,
  promptSwitchToBuyer,
} from '@/lib/buyerActionGuard';
import { PostedAsBadge } from '@/components/property/PostedAsBadge';
import { contactRoleLabel } from '@/lib/propertyClassification';
import { loginHref } from '@/lib/api/session';
import { toast } from '@/lib/notify';
import {
  Phone,
  MessageSquare,
  CalendarCheck,
  Eye,
  Pencil,
  ChevronRight,
  ChevronDown,
  Send,
  MapPin,
} from 'lucide-react';

type TabKey = 'calls' | 'messages' | 'visits' | 'viewed';

const tabs: {
  key: TabKey;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  emptyTitle: string;
  emptyText: string;
}[] = [
  {
    key: 'calls',
    label: 'Calls',
    icon: Phone,
    emptyTitle: 'No calls yet',
    emptyText: 'Properties where you tap a revealed owner number to call will appear here.',
  },
  {
    key: 'messages',
    label: 'Messages',
    icon: MessageSquare,
    emptyTitle: 'No messages yet',
    emptyText: 'Enquiries and messages you send to property owners will appear here.',
  },
  {
    key: 'visits',
    label: 'Site Visits',
    icon: CalendarCheck,
    emptyTitle: 'No site visits yet',
    emptyText: 'Site visits you schedule or receive from property owners will appear here.',
  },
  {
    key: 'viewed',
    label: 'Viewed',
    icon: Eye,
    emptyTitle: 'Nothing viewed yet',
    emptyText: 'Properties you open will appear here so you can find them again.',
  },
];

const NAIVE_ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/;
function parseUtc(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const s = iso.trim();
  const d = new Date(NAIVE_ISO_RE.test(s) ? `${s}Z` : s);
  return Number.isNaN(d.getTime()) ? null : d;
}

const formatTime = (iso: string | null | undefined) => {
  const d = parseUtc(iso);
  return d ? d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
};

function visitBadgeClass(status: string): string {
  switch (status.toUpperCase()) {
    case 'CONFIRMED':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'COMPLETED':
      return 'bg-sky-50 text-[#087ed9] border-sky-200';
    case 'CANCELLED':
    case 'REJECTED':
    case 'DECLINED':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    default:
      return 'bg-amber-50 text-amber-700 border-amber-200';
  }
}

function ActivityContent() {
  const params = useSearchParams();
  const requestedTab = params.get('tab');
  const initialTab: TabKey =
    requestedTab === 'messages' || requestedTab === 'visits' || requestedTab === 'viewed' || requestedTab === 'calls'
      ? requestedTab
      : 'calls';

  const activity = useBuyerActivity();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);
  const [visitBusyId, setVisitBusyId] = useState<number | null>(null);

  useEffect(() => {
    setProfile(getProfile());
    const onChange = () => setProfile(getProfile());
    window.addEventListener('profile-change', onChange);
    return () => window.removeEventListener('profile-change', onChange);
  }, []);

  useEffect(() => {
    if (requestedTab === 'messages' || requestedTab === 'visits' || requestedTab === 'viewed' || requestedTab === 'calls') {
      setActiveTab(requestedTab);
    }
  }, [requestedTab]);

  const counts: Record<TabKey, number> = {
    calls: activity.calls.length,
    messages: activity.messages.length,
    visits: activity.visits.length,
    viewed: activity.viewed.length,
  };

  const current = tabs.find((t) => t.key === activeTab)!;
  const displayName =
    profile?.name ||
    (profile ? profile.email || formatPhoneDisplay(profile.mobile) || 'Buyer' : 'Guest');

  const handleVisitAction = async (
    visitId: number,
    nextStatus: 'CONFIRMED' | 'REJECTED' | 'DECLINED' | 'CANCELLED',
  ) => {
    if (visitBusyId === visitId) return;
    if (blockIfOwnerMode('contact')) return;
    setVisitBusyId(visitId);
    try {
      await updateVisitStatus(visitId, nextStatus);
      toast.success(`Site visit ${nextStatus.toLowerCase()}.`);
      activity.reload();
    } catch (e) {
      if (isOwnPropertyBlockedError(e)) {
        promptOwnPropertyBlocked('visit');
        return;
      }
      if (isBuyerModeRequiredError(e)) {
        promptSwitchToBuyer('contact');
        return;
      }
      toast.error(errorMessage(e, 'Could not update this site visit.'));
    } finally {
      setVisitBusyId(null);
    }
  };

  return (
    <>
      <Header />
      <main className="bg-slate-50 min-h-[70vh]">
        <div className="container-site py-10">
          {/* User strip */}
          <div className="flex items-center justify-between gap-4 rounded-2xl border border-slate-100 bg-white px-5 py-4 shadow-[0_12px_45px_-10px_rgba(0,0,0,0.1)]">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative shrink-0">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#087ed9] text-lg font-bold text-white">
                  {displayName.charAt(0).toUpperCase()}
                </div>
                <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-green-500" />
              </div>
              <div className="min-w-0">
                <p className="font-bold text-slate-900 truncate">{displayName}</p>
                {profile ? (
                  <p className="text-xs text-slate-500">Buyer activity · synced to your account</p>
                ) : (
                  <Link href={loginHref('/activity')} className="text-xs text-slate-500 hover:text-[#087ed9]">
                    Log in to sync your activity
                  </Link>
                )}
              </div>
            </div>
            <Link
              href={profile ? '/profile' : loginHref('/activity')}
              aria-label={profile ? 'Edit profile' : 'Login'}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700 hover:bg-sky-50 hover:text-[#087ed9] transition"
            >
              <Pencil size={15} />
            </Link>
          </div>

          {/* Tabs: Calls, Messages, Site Visits, Viewed */}
          <div className="mt-6 overflow-x-auto border-b border-slate-200">
            <div className="flex min-w-max gap-6">
              {tabs.map((tab) => {
                const isActive = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    data-testid={`activity-tab-${tab.key}`}
                    onClick={() => setActiveTab(tab.key)}
                    className={`relative flex items-center gap-2 px-1 pb-3 text-sm font-medium transition cursor-pointer ${
                      isActive ? 'text-[#087ed9] font-semibold' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                    <span
                      data-testid={`activity-count-${tab.key}`}
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                        isActive ? 'bg-sky-50 text-[#087ed9]' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {counts[tab.key]}
                    </span>
                    {isActive && <span className="absolute bottom-0 left-0 right-0 h-[3px] rounded-full bg-[#087ed9]" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tab content */}
          <div className="mt-6">
            {activity.status === 'guest' ? (
              <div className="rounded-2xl border border-slate-100 bg-white px-6 py-14 text-center shadow-[0_12px_45px_-10px_rgba(0,0,0,0.1)]">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-400">
                  <current.icon size={24} />
                </div>
                <h2 className="mt-4 font-bold text-slate-900">Sign in to view your activity</h2>
                <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
                  Your calls, messages, scheduled site visits, and viewed properties stay synced across devices.
                </p>
                <Link
                  href={loginHref('/activity')}
                  className="mt-5 inline-flex items-center gap-1 rounded-full bg-[#087ed9] px-5 h-11 text-sm font-semibold text-white hover:bg-sky-600 transition"
                >
                  Login / Register <ChevronRight size={16} />
                </Link>
              </div>
            ) : activity.status === 'loading' ? (
              <div className="rounded-2xl border border-slate-100 bg-white px-6 py-14 text-center text-sm text-slate-400">
                Loading your {current.label.toLowerCase()}…
              </div>
            ) : activity.status === 'error' || counts[activeTab] === 0 ? (
              <div className="rounded-2xl border border-slate-100 bg-white px-6 py-14 text-center shadow-[0_12px_45px_-10px_rgba(0,0,0,0.1)]">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-400">
                  <current.icon size={24} />
                </div>
                <h2 className="mt-4 font-bold text-slate-900">
                  {activity.status === 'error' ? 'Activity could not be loaded' : current.emptyTitle}
                </h2>
                <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
                  {activity.status === 'error' ? activity.error : current.emptyText}
                </p>
                <Link
                  href="/buy"
                  className="mt-5 inline-flex items-center gap-1 rounded-full bg-[#087ed9] px-5 h-11 text-sm font-semibold text-white hover:bg-sky-600 transition"
                >
                  Explore Properties <ChevronRight size={16} />
                </Link>
              </div>
            ) : activeTab === 'visits' ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {activity.visits.map((visit) => (
                  <VisitCard
                    key={visit.id}
                    visit={visit}
                    busy={visitBusyId === visit.id}
                    onAction={handleVisitAction}
                    onMessageSent={() => activity.reload()}
                  />
                ))}
              </div>
            ) : activeTab === 'calls' ? (
              <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
                {activity.calls.map((entry, idx) => (
                  <CallEntryRow key={`${entry.propertyId}-${entry.at}-${idx}`} entry={entry} />
                ))}
              </div>
            ) : activeTab === 'messages' ? (
              <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
                {activity.messages.map((entry) => (
                  <MessageEntryRow
                    key={entry.details?.enquiryId ?? `${entry.propertyId}-${entry.at}`}
                    entry={entry}
                    onReplied={() => activity.reload()}
                  />
                ))}
              </div>
            ) : (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {activity.viewed.map((entry) => {
                  const time = formatTime(entry.at);
                  return (
                    <div key={entry.propertyId} className="flex flex-col gap-2">
                      {time && <p className="text-xs text-slate-400">Viewed · {time}</p>}
                      <PropertyCard property={entry.property} showExplore />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}

export default function ActivityPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-400">Loading activity...</div>}>
      <ActivityContent />
    </Suspense>
  );
}

function CallEntryRow({ entry }: { entry: ActivityEntry }) {
  const { property } = entry;
  return (
    <article className="flex items-center gap-4 px-4 py-3.5 hover:bg-slate-50 transition">
      <Link href={`/properties/${property.id}`} className="shrink-0">
        {property.image ? (
          <img src={property.image} alt={property.name} className="h-14 w-14 rounded-lg object-cover bg-slate-100" />
        ) : (
          <div className="h-14 w-14 rounded-lg bg-slate-100" />
        )}
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <Link href={`/properties/${property.id}`} className="truncate text-sm font-semibold text-slate-900 hover:text-[#087ed9] transition">
              {property.name}
            </Link>
            {property.postedAs && <PostedAsBadge postedAs={property.postedAs} />}
          </div>
          <span className="shrink-0 text-xs text-slate-400">{formatTime(entry.at)}</span>
        </div>
        <p className="mt-0.5 truncate text-xs text-slate-500">
          {[property.price, property.locality, property.city].filter(Boolean).join(' · ') || `${contactRoleLabel(property.postedAs)} call tapped`}
        </p>
      </div>
    </article>
  );
}

function MessageEntryRow({ entry, onReplied }: { entry: ActivityEntry; onReplied: () => void }) {
  const { property } = entry;
  const enquiryId = entry.details?.enquiryId;
  const [expanded, setExpanded] = useState(false);
  const [thread, setThread] = useState<EnquiryThreadMessage[] | null>(null);
  const [loadingThread, setLoadingThread] = useState(false);
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);

  const toggleExpand = async () => {
    const next = !expanded;
    setExpanded(next);
    if (next && enquiryId && !thread && !loadingThread) {
      setLoadingThread(true);
      try {
        const detail = await getEnquiryDetail(enquiryId);
        setThread(detail.messages ?? []);
      } catch (e) {
        toast.error(errorMessage(e, 'Could not load conversation.'));
      } finally {
        setLoadingThread(false);
      }
    }
  };

  const sendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = reply.trim();
    if (!text || sending) return;
    if (blockIfOwnerMode('contact')) return;
    setSending(true);
    try {
      await sendEnquiry(property.id, text);
      setReply('');
      if (enquiryId) {
        const detail = await getEnquiryDetail(enquiryId);
        setThread(detail.messages ?? []);
      }
      onReplied();
      toast.success('Message sent to owner');
    } catch (err) {
      if (isOwnPropertyBlockedError(err)) {
        promptOwnPropertyBlocked('enquire');
        return;
      }
      if (isBuyerModeRequiredError(err)) {
        promptSwitchToBuyer('contact');
        return;
      }
      toast.error(errorMessage(err, 'Could not send message.'));
    } finally {
      setSending(false);
    }
  };

  return (
    <article className="px-4 py-4">
      <div className="flex items-center gap-4">
        <Link href={`/properties/${property.id}`} className="shrink-0">
          {property.image ? (
            <img src={property.image} alt={property.name} className="h-14 w-14 rounded-lg object-cover bg-slate-100" />
          ) : (
            <div className="h-14 w-14 rounded-lg bg-slate-100" />
          )}
        </Link>

        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <Link href={`/properties/${property.id}`} className="truncate text-sm font-semibold text-slate-900 hover:text-[#087ed9] transition">
                {property.name}
              </Link>
              {property.postedAs && <PostedAsBadge postedAs={property.postedAs} />}
            </div>
            <span className="shrink-0 text-xs text-slate-400">{formatTime(entry.at)}</span>
          </div>
          <p className="mt-0.5 truncate text-xs text-slate-500">
            Enquiry to {contactRoleLabel(property.postedAs)}
            {entry.details?.messageCount ? ` · ${entry.details.messageCount} ${entry.details.messageCount === 1 ? 'message' : 'messages'}` : ''}
          </p>
          {entry.details?.message && (
            <p className="mt-1 truncate text-xs text-slate-700">&ldquo;{entry.details.message}&rdquo;</p>
          )}
        </div>

        {enquiryId && (
          <button
            type="button"
            onClick={() => void toggleExpand()}
            aria-label={expanded ? 'Hide messages' : 'View conversation'}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-600 hover:border-[#087ed9] hover:text-[#087ed9] transition cursor-pointer"
          >
            <ChevronDown size={15} className={`transition-transform ${expanded ? 'rotate-180' : ''}`} />
          </button>
        )}
      </div>

      {expanded && (
        <div className="mt-3 ml-[72px] rounded-xl bg-slate-50 p-3 space-y-2.5 border border-slate-100">
          {loadingThread ? (
            <p className="text-xs text-slate-400">Loading messages…</p>
          ) : thread && thread.length > 0 ? (
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {thread.map((m, idx) => (
                <div key={m.id ?? idx} className="rounded-lg bg-white border border-slate-100 px-3 py-2 text-xs">
                  <div className="flex justify-between gap-2 text-[10px] font-semibold text-slate-400 mb-0.5">
                    <span>{String(m.sender || '').toUpperCase() === 'OWNER' ? 'Owner' : 'You'}</span>
                    <span>{formatTime(m.created_at)}</span>
                  </div>
                  <p className="text-slate-800">{m.body}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">{entry.details?.message}</p>
          )}

          {entry.details?.status !== 'CLOSED' && (
            <form onSubmit={sendReply} className="flex gap-2 pt-1">
              <input
                type="text"
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                placeholder="Write a follow-up message to the owner…"
                className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#087ed9]"
              />
              <button
                type="submit"
                disabled={sending || !reply.trim()}
                className="inline-flex items-center gap-1 rounded-lg bg-[#087ed9] px-3 py-2 text-xs font-semibold text-white hover:bg-sky-600 disabled:opacity-50 cursor-pointer"
              >
                <Send size={12} /> Send
              </button>
            </form>
          )}
        </div>
      )}
    </article>
  );
}

function VisitCard({
  visit,
  busy,
  onAction,
  onMessageSent,
}: {
  visit: VisitEntry;
  busy: boolean;
  onAction: (id: number, status: 'CONFIRMED' | 'REJECTED' | 'DECLINED' | 'CANCELLED') => void;
  onMessageSent: () => void;
}) {
  const [msgOpen, setMsgOpen] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [sending, setSending] = useState(false);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim() || sending) return;
    if (blockIfOwnerMode('contact')) return;
    setSending(true);
    try {
      await sendEnquiry(visit.propertyId, noteText.trim());
      setNoteText('');
      setMsgOpen(false);
      onMessageSent();
      toast.success('Message sent to owner');
    } catch (err) {
      if (isOwnPropertyBlockedError(err)) {
        promptOwnPropertyBlocked('enquire');
        return;
      }
      if (isBuyerModeRequiredError(err)) {
        promptSwitchToBuyer('contact');
        return;
      }
      toast.error(errorMessage(err, 'Could not send message to owner.'));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:border-sky-300 transition flex flex-col justify-between gap-4">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            {visit.property.postedAs && (
              <div className="mb-1.5">
                <PostedAsBadge postedAs={visit.property.postedAs} />
              </div>
            )}
            <p className="text-xs font-semibold text-slate-400">
              {visit.initiator === 'OWNER' ? `Proposed by ${contactRoleLabel(visit.property.postedAs)}` : 'Requested Visit'} · {visit.ownerName}
            </p>
            <Link href={`/properties/${visit.propertyId}`} className="mt-0.5 block font-bold text-slate-900 hover:text-[#087ed9] truncate">
              {visit.property.name}
            </Link>
          </div>
          <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${visitBadgeClass(visit.status)}`}>
            {visit.status}
          </span>
        </div>

        {(visit.property.locality || visit.property.city) && (
          <p className="flex items-center gap-1.5 text-xs text-slate-500">
            <MapPin size={13} className="shrink-0 text-slate-400" />
            <span className="truncate">{[visit.property.locality, visit.property.city].filter(Boolean).join(', ')}</span>
          </p>
        )}

        <p className="text-xs font-semibold text-slate-700">
          Scheduled: <span className="text-[#087ed9]">{formatTime(visit.scheduledAt) || visit.scheduledAt}</span>
        </p>

        {visit.note && (
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
            Note: {visit.note}
          </p>
        )}
      </div>

      <div className="space-y-2 pt-2 border-t border-slate-100">
        <div className="flex flex-wrap gap-2">
          {visit.actions.can_confirm && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onAction(visit.id, 'CONFIRMED')}
              className="flex-1 rounded-lg bg-[#087ed9] px-3 py-2 text-xs font-semibold text-white hover:bg-sky-600 transition disabled:opacity-50 cursor-pointer"
            >
              Confirm
            </button>
          )}
          {visit.actions.can_reject && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onAction(visit.id, 'REJECTED')}
              className="flex-1 rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 transition disabled:opacity-50 cursor-pointer"
            >
              Reject
            </button>
          )}
          {visit.actions.can_decline && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onAction(visit.id, 'DECLINED')}
              className="flex-1 rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 transition disabled:opacity-50 cursor-pointer"
            >
              Decline
            </button>
          )}
          {visit.actions.can_cancel && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onAction(visit.id, 'CANCELLED')}
              className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition disabled:opacity-50 cursor-pointer"
            >
              Cancel Visit
            </button>
          )}
          <button
            type="button"
            onClick={() => setMsgOpen((o) => !o)}
            className="rounded-lg border border-sky-200 px-3 py-2 text-xs font-semibold text-[#087ed9] hover:bg-sky-50 transition cursor-pointer"
          >
            Message {contactRoleLabel(visit.property.postedAs)}
          </button>
        </div>

        {msgOpen && (
          <form onSubmit={handleSendMessage} className="flex gap-2 pt-1">
            <input
              type="text"
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Message owner about this visit…"
              className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-[#087ed9]"
            />
            <button
              type="submit"
              disabled={sending || !noteText.trim()}
              className="rounded-lg bg-[#087ed9] px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-600 disabled:opacity-50 cursor-pointer"
            >
              Send
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
