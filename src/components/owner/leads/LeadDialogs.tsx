"use client";

/**
 * Shared Owner Leads pieces used by the list and the Lead Detail page:
 *  - ContactActions: reveals the buyer's number through the audited
 *    POST /owner/leads/{id}/contact. Call / WhatsApp appear ONLY after the
 *    backend returned a number; the number lives in component memory only.
 *  - CloseLeadDialog: the four mobile outcomes; success only after the server accepts.
 *  - ProposeVisitDialog: POST /owner/visits (no reschedule — the backend refuses time edits).
 */
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarClock, Loader2, MessageCircle, Phone, X } from 'lucide-react';
import { errorMessage, isApiError } from '@/lib/api/client';
import {
  proposeOwnerVisit,
  revealOwnerLeadContact,
  updateOwnerLead,
  type OwnerLeadOut,
} from '@/lib/api/owner';
import { CLOSING_OUTCOMES, buyerName, contactErrorMessage, whatsappUrl, type ClosingOutcome } from '@/lib/leadCore';
import { toast } from '@/lib/notify';
import { IconTip, iconBtn } from './RowActions';

const btn = 'inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-[16px] px-4 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60';
export const primaryBtn = `${btn} bg-[#087ed9] text-white hover:bg-sky-600`;
export const secondaryBtn = `${btn} bg-slate-100 text-slate-900 hover:bg-slate-200`;

function Modal({ title, onClose, children, testId }: { title: string; onClose: () => void; children: React.ReactNode; testId: string }) {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} data-testid={testId} className="w-full max-w-md rounded-[20px] bg-white p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="cursor-pointer text-slate-400 hover:text-slate-700">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/**
 * Reveal-then-contact. `onContacted` fires after a NEW lead was moved to CONTACTED.
 * `iconOnly` (list rows, inside a flex-wrap row): one icon, with the revealed
 * number or the error on its own line below the icons.
 */
export function ContactActions({ lead, onContacted, compact = false, iconOnly = false }: { lead: OwnerLeadOut; onContacted?: (l: OwnerLeadOut) => void; compact?: boolean; iconOnly?: boolean }) {
  const [phone, setPhone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const reveal = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await revealOwnerLeadContact(lead.id);
      if (!res?.phone) throw new Error('no phone');
      setPhone(res.phone);
    } catch (e) {
      setError(contactErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  // The dialer / WhatsApp link was actually followed: only then NEW → CONTACTED.
  const opened = async () => {
    if (lead.status !== 'NEW') return;
    try {
      const updated = await updateOwnerLead(lead.id, 'CONTACTED');
      onContacted?.(updated);
    } catch {
      /* the contact itself succeeded; the status stays NEW and can be set manually */
    }
  };

  if (iconOnly) {
    const waLink = phone ? whatsappUrl(phone) : null;
    return (
      <>
        {!phone ? (
          <IconTip label="Get contact">
            <button type="button" aria-label="Get contact" data-testid={`reveal-contact-${lead.id}`} disabled={busy} onClick={() => void reveal()} className={iconBtn}>
              {busy ? <Loader2 size={18} className="animate-spin" /> : <Phone size={18} />}
            </button>
          </IconTip>
        ) : waLink ? (
          <IconTip label="WhatsApp">
            <a href={waLink} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" onClick={() => void opened()} data-testid={`whatsapp-${lead.id}`} className={iconBtn}>
              <MessageCircle size={18} />
            </a>
          </IconTip>
        ) : (
          <span aria-hidden="true" className="h-10 w-10" />
        )}
        {phone && (
          <a href={`tel:${phone}`} onClick={() => void opened()} data-testid={`call-${lead.id}`} className="order-last inline-flex basis-full items-center gap-1.5 whitespace-nowrap py-1 text-sm font-semibold text-[#087ed9] hover:underline md:justify-end">
            <Phone size={14} /> Call {phone}
          </a>
        )}
        {error && (
          <p role="alert" data-testid={`contact-error-${lead.id}`} className="order-last basis-full text-xs font-medium text-rose-600 md:text-right">
            {error}
          </p>
        )}
      </>
    );
  }

  if (!phone) {
    return (
      <div className={compact ? '' : 'space-y-2'}>
        <button type="button" data-testid={`reveal-contact-${lead.id}`} disabled={busy} onClick={() => void reveal()} className={`${secondaryBtn} w-full`}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Phone size={16} />} Get Contact
        </button>
        {error && (
          <p role="alert" data-testid={`contact-error-${lead.id}`} className="mt-1 text-xs font-medium text-rose-600">
            {error}
          </p>
        )}
      </div>
    );
  }
  const wa = whatsappUrl(phone);
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid={`contact-revealed-${lead.id}`}>
      <a href={`tel:${phone}`} onClick={() => void opened()} data-testid={`call-${lead.id}`} className={`${secondaryBtn} flex-1`}>
        <Phone size={16} /> Call {phone}
      </a>
      {wa && (
        <a href={wa} target="_blank" rel="noopener noreferrer" onClick={() => void opened()} data-testid={`whatsapp-${lead.id}`} className={`${secondaryBtn} flex-1`}>
          <MessageCircle size={16} /> WhatsApp
        </a>
      )}
    </div>
  );
}

export function CloseLeadDialog({ lead, onClose, onClosed }: { lead: OwnerLeadOut; onClose: () => void; onClosed: (l: OwnerLeadOut) => void }) {
  const [outcome, setOutcome] = useState<ClosingOutcome | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    if (!outcome) return;
    setBusy(true);
    setError('');
    try {
      const updated = await updateOwnerLead(lead.id, 'CLOSED', outcome);
      toast.success(
        outcome === 'Not Converted' ? 'Lead closed.' : `Congratulations on closing the deal with ${buyerName(lead)}.`,
      );
      onClosed(updated);
    } catch (e) {
      setError(isApiError(e) && e.status === 422 && e.detail ? e.detail : errorMessage(e, 'Could not close the lead. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Close Lead" onClose={onClose} testId="close-lead-dialog">
      <p className="mt-1 text-sm text-slate-500">How did this enquiry end? Closing is final and cancels any open site visit.</p>
      <div className="mt-4 space-y-2">
        {CLOSING_OUTCOMES.map((o) => (
          <label key={o.id} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${outcome === o.id ? 'border-[#087ed9] bg-sky-50' : 'border-slate-200'}`}>
            <input type="radio" name="outcome" value={o.id} checked={outcome === o.id} onChange={() => setOutcome(o.id)} className="mt-1" />
            <span>
              <span className="block text-sm font-semibold text-slate-900">{o.label}</span>
              <span className="block text-xs text-slate-500">{o.desc}</span>
            </span>
          </label>
        ))}
      </div>
      {error && <p role="alert" className="mt-3 text-sm font-medium text-rose-600">{error}</p>}
      <div className="mt-5 grid grid-cols-2 gap-3">
        <button type="button" onClick={onClose} className={secondaryBtn}>Not Now</button>
        <button type="button" data-testid="close-lead-submit" disabled={!outcome || busy} onClick={() => void submit()} className={primaryBtn}>
          {busy && <Loader2 size={16} className="animate-spin" />} Close Lead
        </button>
      </div>
    </Modal>
  );
}

export function ProposeVisitDialog({ lead, onClose, onProposed }: { lead: OwnerLeadOut; onClose: () => void; onProposed: () => void }) {
  const [when, setWhen] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    const d = new Date(when);
    if (!when || Number.isNaN(d.getTime())) return setError('Choose a date and time for the visit.');
    if (d.getTime() <= Date.now()) return setError('Choose a time in the future.');
    setBusy(true);
    setError('');
    try {
      await proposeOwnerVisit(lead.property_listing_id, lead.buyer_user_id, d.toISOString(), note.trim() || undefined);
      toast.success('Visit proposed. The buyer can now confirm or decline the proposed time.');
      onProposed();
    } catch (e) {
      const detail = isApiError(e) ? e.detail || '' : '';
      setError(
        /already/i.test(detail)
          ? 'This buyer already has an open site visit for this property.'
          : isApiError(e) && e.status === 422 && detail
            ? detail
            : errorMessage(e, 'Could not propose the visit. Please try again.'),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Propose a Visit" onClose={onClose} testId="propose-visit-dialog">
      <p className="mt-1 text-sm text-slate-500">{buyerName(lead)} · {lead.listing?.title}</p>
      <label className="mt-4 block text-sm font-semibold text-slate-700">
        Date &amp; time
        <input type="datetime-local" data-testid="propose-visit-when" value={when} onChange={(e) => setWhen(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-[#087ed9]" />
      </label>
      <label className="mt-3 block text-sm font-semibold text-slate-700">
        Note (optional)
        <textarea value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} rows={3} className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-[#087ed9]" />
      </label>
      {error && <p role="alert" className="mt-3 text-sm font-medium text-rose-600">{error}</p>}
      <div className="mt-5 grid grid-cols-2 gap-3">
        <button type="button" onClick={onClose} className={secondaryBtn}>Not Now</button>
        <button type="button" data-testid="propose-visit-submit" disabled={busy} onClick={() => void submit()} className={primaryBtn}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <CalendarClock size={16} />} Propose
        </button>
      </div>
    </Modal>
  );
}
