"use client";

/**
 * Owner Lead Detail (mobile OwnerLeadDetailScreen parity), backend-driven:
 *   GET /owner/leads/{id} (+ messages), GET/POST /owner/leads/{id}/notes,
 *   POST /owner/leads/{id}/messages, PATCH /owner/leads/{id} (NEW↔CONTACTED, →CLOSED),
 *   GET /owner/visits?property_listing_id (filtered to this buyer), PATCH /owner/visits/{id}.
 * Visit buttons come only from each visit's backend `actions` flags. A closed
 * lead is read-only (no reopen, no reply, no visit actions); notes stay allowed.
 */
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, CalendarClock, Loader2, Send } from 'lucide-react';
import RoleTag from '@/components/common/RoleTag';
import { confirmDialog } from '@/components/common/confirm-dialog';
import { errorMessage, isApiError } from '@/lib/api/client';
import {
  addOwnerLeadNote,
  getOwnerLead,
  listAllOwnerListings,
  listAllOwnerVisits,
  listOwnerLeadNotes,
  replyToOwnerLead,
  updateOwnerLead,
  updateOwnerVisit,
  type LeadNoteOut,
  type OwnerLeadDetailOut,
  type OwnerListingOut,
  type OwnerVisitOut,
} from '@/lib/api/owner';
import { buyerName, formatDateTime, isOpenVisit, visitActions, visitBlockedReason, visitLabel, type VisitAction } from '@/lib/leadCore';
import { toast } from '@/lib/notify';
import { CloseLeadDialog, ContactActions, ProposeVisitDialog, primaryBtn, secondaryBtn } from '@/components/owner/leads/LeadDialogs';
import { card } from '../../ui';

type Load = { kind: 'loading' } | { kind: 'missing' } | { kind: 'error'; message: string } | { kind: 'ready' };

export default function OwnerLeadDetailPage() {
  const raw = useParams<{ id: string }>()?.id;
  const leadId = Number(raw);
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [lead, setLead] = useState<OwnerLeadDetailOut | null>(null);
  const [notes, setNotes] = useState<LeadNoteOut[]>([]);
  const [notesError, setNotesError] = useState('');
  const [visits, setVisits] = useState<OwnerVisitOut[]>([]);
  const [listing, setListing] = useState<OwnerListingOut | null>(null);
  const [reply, setReply] = useState('');
  const [replyError, setReplyError] = useState('');
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [visitBusy, setVisitBusy] = useState<number | null>(null);
  const [closing, setClosing] = useState(false);
  const [proposing, setProposing] = useState(false);

  const loadVisits = useCallback(async (l: OwnerLeadDetailOut) => {
    const all = await listAllOwnerVisits(l.property_listing_id);
    setVisits(all.filter((v) => v.buyer_user_id === l.buyer_user_id));
  }, []);

  const reload = useCallback(async () => {
    if (!Number.isInteger(leadId) || leadId <= 0) return setLoad({ kind: 'missing' });
    setLoad({ kind: 'loading' });
    try {
      const l = await getOwnerLead(leadId);
      setLead(l);
      const [, n, ls] = await Promise.all([
        loadVisits(l),
        listOwnerLeadNotes(leadId).then(
          (r) => (setNotesError(''), r.items),
          () => (setNotesError('Could not load notes.'), [] as LeadNoteOut[]),
        ),
        listAllOwnerListings().catch(() => [] as OwnerListingOut[]),
      ]);
      setNotes(n);
      setListing(ls.find((x) => x.listing_id === l.property_listing_id) || null);
      setLoad({ kind: 'ready' });
    } catch (e) {
      if (isApiError(e) && e.status === 404) setLoad({ kind: 'missing' });
      else setLoad({ kind: 'error', message: errorMessage(e, 'Could not load this lead.') });
    }
  }, [leadId, loadVisits]);

  useEffect(() => {
    void reload();
  }, [reload]);

  if (load.kind === 'loading')
    return (
      <div data-testid="lead-detail-loading" className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
        <Loader2 size={18} className="animate-spin" /> Loading lead…
      </div>
    );
  if (load.kind === 'missing' || load.kind === 'error' || !lead)
    return (
      <div className="space-y-4">
        <BackLink />
        <div role="alert" data-testid="lead-detail-error" className={`${card} flex flex-wrap items-center justify-between gap-3 p-5`}>
          <p className="text-sm font-medium text-rose-600">
            {load.kind === 'error' ? load.message : 'This lead is no longer available.'}
          </p>
          {load.kind === 'error' && (
            <button type="button" onClick={() => void reload()} className="cursor-pointer text-sm font-semibold text-[#087ed9] hover:underline">Retry</button>
          )}
        </div>
      </div>
    );

  const closed = lead.status === 'CLOSED';
  const openVisit = visits.find(isOpenVisit) || null;
  const blocked = visitBlockedReason(lead, listing);
  const merge = (u: Partial<OwnerLeadDetailOut>) => setLead((l) => (l ? { ...l, ...u, messages: l.messages } : l));

  const setStatus = async (status: 'NEW' | 'CONTACTED') => {
    if (status === lead.status) return;
    setStatusBusy(true);
    try {
      merge(await updateOwnerLead(lead.id, status));
      toast.success(`Lead marked ${status === 'NEW' ? 'New' : 'Contacted'}.`);
    } catch (e) {
      toast.error(isApiError(e) && e.status === 422 && e.detail ? e.detail : errorMessage(e, 'Could not update the lead.'));
    } finally {
      setStatusBusy(false);
    }
  };

  const send = async () => {
    const body = reply.trim();
    if (!body) return;
    setSending(true);
    setReplyError('');
    try {
      const m = await replyToOwnerLead(lead.id, body);
      setLead((l) => (l ? { ...l, messages: [...l.messages.filter((x) => x.id == null || x.id !== m.id), m] } : l));
      setReply('');
    } catch (e) {
      setReplyError(
        isApiError(e) && e.status === 429
          ? 'This conversation has reached its message limit.'
          : isApiError(e) && e.status === 422
            ? e.detail && e.detail !== 'Invalid request' ? e.detail : 'Messages must be 1–2000 characters, and closed leads cannot be replied to.'
            : errorMessage(e, 'Could not send your message.'),
      );
    } finally {
      setSending(false);
    }
  };

  const saveNote = async () => {
    const body = note.trim();
    if (!body) return;
    setSavingNote(true);
    setNoteError('');
    try {
      const n = await addOwnerLeadNote(lead.id, body);
      setNotes((xs) => [...xs, n]);
      setNote('');
    } catch (e) {
      setNoteError(errorMessage(e, 'Could not save the note.'));
    } finally {
      setSavingNote(false);
    }
  };

  const runVisit = async (v: OwnerVisitOut, a: VisitAction) => {
    const ok = await confirmDialog({
      title: a.title,
      body: a.key === 'confirm' ? `Confirm the visit on ${formatDateTime(v.scheduled_at)}?` : a.body,
      confirmLabel: a.label,
      cancelLabel: 'Not Now',
      tone: a.danger ? 'danger' : 'default',
    });
    if (!ok) return;
    setVisitBusy(v.id);
    try {
      await updateOwnerVisit(v.id, a.status);
      toast.success(a.done);
    } catch (e) {
      toast.error(isApiError(e) && (e.status === 422 || e.status === 409) && e.detail ? e.detail : errorMessage(e, 'Could not update the visit.'));
    } finally {
      setVisitBusy(null);
      await loadVisits(lead).catch(() => undefined); // refresh actions from the server
    }
  };

  return (
    <div className="space-y-6">
      <BackLink />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 data-testid="lead-detail-name" className="text-2xl font-bold tracking-tight text-slate-900">{buyerName(lead)}</h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-slate-500">
            <RoleTag role={lead.source_role} />
            Enquired {formatDateTime(lead.created_at)}
          </p>
        </div>
        {closed ? (
          <span data-testid="lead-detail-status" className="rounded-full bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-700">
            Closed{lead.closing_reason ? ` · ${lead.closing_reason}` : ''}
          </span>
        ) : (
          <select
            aria-label="Lead status"
            data-testid="lead-detail-status"
            value={lead.status}
            disabled={statusBusy}
            onChange={(e) => void setStatus(e.target.value as 'NEW' | 'CONTACTED')}
            className="h-10 cursor-pointer rounded-full border border-slate-200 bg-white px-3 text-sm font-semibold outline-none"
          >
            <option value="NEW">New</option>
            <option value="CONTACTED">Contacted</option>
          </select>
        )}
      </div>

      {closed && (
        <p data-testid="lead-readonly" className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
          This lead is read-only.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <section className={`${card} p-5`}>
            <h2 className="font-semibold text-slate-900">Interested in</h2>
            <p className="mt-2 text-sm font-semibold text-slate-800">{lead.listing?.title}</p>
            <p className="text-sm text-slate-500">
              {[lead.listing?.property_type, lead.listing?.locality, lead.listing?.city].filter(Boolean).join(' · ')}
              {lead.listing_removed ? ' · Listing removed' : ''}
            </p>
            {lead.message && <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">{lead.message}</p>}
          </section>

          <section className={`${card} p-5`} data-testid="lead-thread">
            <h2 className="font-semibold text-slate-900">Conversation</h2>
            {lead.messages.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No messages yet</p>
            ) : (
              <ul className="mt-3 space-y-4">
                {lead.messages.map((m, i) => (
                  <li key={m.id ?? `m${i}`} className={`flex flex-col gap-1.5 ${m.sender === 'OWNER' ? 'items-end' : 'items-start'}`}>
                    <RoleTag role={m.sender === 'OWNER' ? 'OWNER' : lead.source_role} />
                    <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${m.sender === 'OWNER' ? 'bg-[#087ed9] text-white' : 'bg-slate-100 text-slate-800'}`}>
                      <p className="whitespace-pre-wrap break-words">{m.body}</p>
                      <p className={`mt-1 text-[11px] ${m.sender === 'OWNER' ? 'text-sky-100' : 'text-slate-400'}`}>{formatDateTime(m.created_at)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {!closed && (
              <div className="mt-4">
                <div className="flex gap-2">
                  <textarea
                    data-testid="lead-reply"
                    value={reply}
                    maxLength={2000}
                    rows={2}
                    onChange={(e) => setReply(e.target.value)}
                    placeholder="Message the buyer…"
                    className="flex-1 rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-[#087ed9]"
                  />
                  <button type="button" data-testid="lead-reply-send" aria-label="Send message" disabled={sending || !reply.trim()} onClick={() => void send()} className={primaryBtn}>
                    {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                  </button>
                </div>
                {replyError && <p role="alert" data-testid="lead-reply-error" className="mt-2 text-sm font-medium text-rose-600">{replyError}</p>}
              </div>
            )}
          </section>

          <section className={`${card} p-5`} data-testid="lead-notes">
            <h2 className="font-semibold text-slate-900">Internal notes</h2>
            <p className="text-xs text-slate-400">Private to you. The buyer never sees these.</p>
            {notesError && <p className="mt-2 text-sm text-rose-600">{notesError}</p>}
            <ul className="mt-3 space-y-2">
              {notes.map((n) => (
                <li key={n.id} className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-slate-800">
                  <p className="whitespace-pre-wrap break-words">{n.body}</p>
                  <p className="mt-1 text-[11px] text-slate-400">{formatDateTime(n.created_at)}</p>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex gap-2">
              <textarea
                data-testid="lead-note-input"
                value={note}
                maxLength={2000}
                rows={2}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Add an internal note about this buyer…"
                className="flex-1 rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-[#087ed9]"
              />
              <button type="button" data-testid="lead-note-save" disabled={savingNote || !note.trim()} onClick={() => void saveNote()} className={secondaryBtn}>
                {savingNote && <Loader2 size={16} className="animate-spin" />} Save
              </button>
            </div>
            {noteError && <p role="alert" className="mt-2 text-sm font-medium text-rose-600">{noteError}</p>}
          </section>
        </div>

        <aside className="space-y-6">
          <section className={`${card} space-y-3 p-5`}>
            <h2 className="font-semibold text-slate-900">Contact</h2>
            <ContactActions lead={lead} onContacted={(u) => merge(u)} />
          </section>

          <section className={`${card} p-5`} data-testid="lead-visits">
            <h2 className="font-semibold text-slate-900">Site visits</h2>
            {visits.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">No site visits yet.</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {visits.map((v) => {
                  const actions = visitActions(v, closed);
                  return (
                    <li key={v.id} data-testid={`visit-${v.id}`} className="rounded-xl border border-slate-100 p-3">
                      <p className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                        <CalendarClock size={14} /> {formatDateTime(v.scheduled_at)}
                      </p>
                      <p data-testid={`visit-status-${v.id}`} className="mt-1 text-xs font-semibold text-amber-700">{visitLabel(v)}</p>
                      {actions.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {actions.map((a) => (
                            <button
                              key={a.key}
                              type="button"
                              data-testid={`visit-${v.id}-${a.key}`}
                              disabled={visitBusy === v.id}
                              onClick={() => void runVisit(v, a)}
                              className={`${a.danger ? secondaryBtn : primaryBtn} h-9 px-3 text-xs`}
                            >
                              {a.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {!closed && !openVisit && (
              blocked ? (
                <p data-testid="lead-visit-blocked" className="mt-3 text-xs text-slate-500">{blocked}</p>
              ) : (
                <button type="button" data-testid="lead-propose-visit" onClick={() => setProposing(true)} className={`${primaryBtn} mt-4 w-full`}>
                  <CalendarClock size={16} /> Propose Visit
                </button>
              )
            )}
          </section>

          {!closed && (
            <button type="button" data-testid="lead-close" onClick={() => setClosing(true)} className={`${secondaryBtn} w-full`}>
              Close Lead
            </button>
          )}
        </aside>
      </div>

      {closing && (
        <CloseLeadDialog
          lead={lead}
          onClose={() => setClosing(false)}
          onClosed={(u) => {
            setClosing(false);
            merge(u);
            void loadVisits({ ...lead, ...u }).catch(() => undefined);
          }}
        />
      )}
      {proposing && (
        <ProposeVisitDialog
          lead={lead}
          onClose={() => setProposing(false)}
          onProposed={() => {
            setProposing(false);
            void loadVisits(lead).catch(() => undefined);
          }}
        />
      )}
    </div>
  );
}

function BackLink() {
  return (
    <Link href="/owner/dashboard/leads" className="inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-slate-900">
      <ArrowLeft size={16} /> Back to leads
    </Link>
  );
}
