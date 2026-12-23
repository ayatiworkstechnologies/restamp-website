'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Eye, FileDown, Loader2, Printer, X } from 'lucide-react';
import { toast } from '@/lib/notify';
import { errorMessage } from '@/lib/api/client';
import type { BackendRole } from '@/lib/api/session';
import {
  downloadPaymentInvoicePdf,
  getPaymentHistory,
  getPaymentInvoice,
  type PaymentHistoryItem,
  type PaymentInvoice,
} from '@/lib/api/subscriptions';

type Load<T> = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; data: T };

// Backend timestamps without a zone are UTC.
const asUtc = (v: string | null | undefined) => (v ? (/[zZ]|[+-]\d{2}:\d{2}$/.test(v) ? v : `${v}Z`) : null);
const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const money = (paise: number, currency = 'INR') =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 2 }).format(paise / 100);

const statusTone: Record<string, string> = {
  SUCCESS: 'bg-emerald-50 text-emerald-700',
  FAILED: 'bg-rose-50 text-rose-700',
  INITIATED: 'bg-amber-50 text-amber-700',
};

const ROLE_LABEL: Record<BackendRole, string> = {
  BUYER: 'Buyer',
  OWNER: 'Owner',
  BROKER: 'Dealer',
};

export function invoiceUrlForPayment(paymentId: number, role: BackendRole, print = false): string {
  const base = `/invoice/${paymentId}?source=payment&role=${encodeURIComponent(role)}`;
  return print ? `${base}&print=1` : base;
}

type PaymentHistorySectionProps = {
  role: BackendRole;
  /** Increment to trigger a refresh from the parent page. */
  refreshKey?: number;
  className?: string;
};

/**
 * Shared role-isolated Payment History & Invoice viewer section used by both
 * Buyer Plans & Pricing (/plans) and Owner Plan & Payments (/owner/dashboard/payments).
 *
 * Security: requests strictly filter by `role` on the backend (`GET /payments/history?role=...`
 * and `GET /payments/{id}/invoice?role=...`), never relying solely on frontend filtering.
 */
export function PaymentHistorySection({
  role,
  refreshKey = 0,
  className = 'rounded-[20px] border border-slate-200 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.03)]',
}: PaymentHistorySectionProps) {
  const [history, setHistory] = useState<Load<PaymentHistoryItem[]>>({ state: 'loading' });
  const [selected, setSelected] = useState<PaymentHistoryItem | null>(null);

  const load = useCallback(() => {
    setHistory({ state: 'loading' });
    getPaymentHistory(role)
      .then((items) => setHistory({ state: 'ready', data: items }))
      .catch((e) => setHistory({ state: 'error', message: errorMessage(e, 'Could not load your payment history.') }));
  }, [role]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  return (
    <>
      <section className={`${className} overflow-x-auto`} data-testid="payment-history">
        <h2 className="px-6 pt-5 font-bold text-slate-900">Payment history</h2>
        <p className="px-6 text-xs text-slate-400">
          {ROLE_LABEL[role]} plan payments and invoices on your account.
        </p>
        {history.state === 'loading' ? (
          <p className="px-6 py-8 text-sm text-slate-400">Loading payments…</p>
        ) : history.state === 'error' ? (
          <div role="alert" className="px-6 py-8" data-testid="payment-history-error">
            <p className="text-sm font-medium text-rose-600">{history.message}</p>
            <button type="button" onClick={load} className="mt-2 text-sm font-semibold text-[#087ed9] hover:underline cursor-pointer">
              Retry
            </button>
          </div>
        ) : history.data.length === 0 ? (
          <p className="px-6 py-8 text-sm text-slate-500" data-testid="payment-history-empty">No payments yet.</p>
        ) : (
          <table className="mt-3 w-full min-w-[720px] text-left text-sm">
            <thead className="border-y border-slate-100 bg-slate-50 text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-6 py-3 font-semibold">Reference</th>
                <th className="px-6 py-3 font-semibold">Plan</th>
                <th className="px-6 py-3 font-semibold">Date</th>
                <th className="px-6 py-3 font-semibold">Status</th>
                <th className="px-6 py-3 text-right font-semibold">Amount</th>
                <th className="px-6 py-3 text-right font-semibold">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {history.data.map((p) => (
                <tr key={p.payment_id} data-testid="payment-row">
                  <td className="px-6 py-3 font-mono text-xs text-slate-600">
                    {p.provider_payment_id || p.provider_order_id || `#${p.payment_id}`}
                  </td>
                  <td className="px-6 py-3 font-semibold text-slate-900">{p.plan_name || p.plan_code || '—'}</td>
                  <td className="px-6 py-3 text-slate-600">
                    {p.paid_at || p.created_at ? shortDate(asUtc(p.paid_at || p.created_at)!) : '—'}
                  </td>
                  <td className="px-6 py-3">
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${statusTone[p.status] || 'bg-slate-100 text-slate-600'}`}>
                      {p.status}
                    </span>
                  </td>
                  <td className="px-6 py-3 text-right font-semibold text-slate-900">{money(p.amount_paise, p.currency)}</td>
                  <td className="px-6 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setSelected(p)}
                      className="text-xs font-semibold text-[#087ed9] hover:underline cursor-pointer"
                    >
                      View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {selected && (
        <PaymentDetailsModal
          payment={selected}
          role={role}
          onClose={() => setSelected(null)}
        />
      )}
    </>
  );
}

function PaymentDetailsModal({
  payment,
  role,
  onClose,
}: {
  payment: PaymentHistoryItem;
  role: BackendRole;
  onClose: () => void;
}) {
  const [invoice, setInvoice] = useState<Load<PaymentInvoice> | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (payment.status !== 'SUCCESS') {
      setInvoice(null);
      return;
    }
    let cancelled = false;
    setInvoice({ state: 'loading' });
    getPaymentInvoice(payment.payment_id, role)
      .then((data) => {
        if (!cancelled) setInvoice({ state: 'ready', data });
      })
      .catch((e) => {
        if (!cancelled) setInvoice({ state: 'error', message: errorMessage(e, 'Could not load the invoice.') });
      });
    return () => {
      cancelled = true;
    };
  }, [payment, role]);

  const handleDownloadPdf = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const fallbackName =
        invoice?.state === 'ready' ? `${invoice.data.invoice_number}.pdf` : payment.invoice_number ? `${payment.invoice_number}.pdf` : undefined;
      const { blob, filename } = await downloadPaymentInvoicePdf(payment.payment_id, role, fallbackName);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      toast.error(errorMessage(e, 'Could not download invoice PDF.'));
    } finally {
      setDownloading(false);
    }
  };

  const rows: [string, string | null][] = [
    ['Account Role', ROLE_LABEL[role]],
    ['Plan', payment.plan_name || payment.plan_code],
    ['Amount', money(payment.amount_paise, payment.currency)],
    ['Status', payment.status],
    ['Provider', payment.provider],
    ['Payment ID', payment.provider_payment_id],
    ['Order ID', payment.provider_order_id],
    ['Created', payment.created_at ? shortDate(asUtc(payment.created_at)!) : null],
    ['Paid', payment.paid_at ? shortDate(asUtc(payment.paid_at)!) : null],
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        data-testid="payment-details"
        className="w-full max-w-md rounded-[20px] bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <h3 className="text-lg font-bold text-slate-900">Payment details</h3>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X size={18} />
          </button>
        </div>
        <dl className="mt-4 space-y-2 text-sm">
          {rows
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4">
                <dt className="text-slate-500">{k}</dt>
                <dd className="break-all text-right font-medium text-slate-900">{v}</dd>
              </div>
            ))}
        </dl>
        {invoice && (
          <div className="mt-5 border-t border-slate-100 pt-4 text-sm" data-testid="payment-invoice">
            {invoice.state === 'loading' ? (
              <p className="text-slate-400">Loading invoice…</p>
            ) : invoice.state === 'error' ? (
              <p className="text-rose-600">{invoice.message}</p>
            ) : (
              <>
                <p className="font-semibold text-slate-900">Invoice {invoice.data.invoice_number}</p>
                <p className="text-xs text-slate-500">
                  Issued {shortDate(asUtc(invoice.data.issued_at)!)} · {invoice.data.seller.name}
                </p>
                {invoice.data.note && <p className="mt-2 text-xs text-slate-500">{invoice.data.note}</p>}
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link
                    href={invoiceUrlForPayment(payment.payment_id, role)}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="payment-view-invoice-btn"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#087ed9] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#066db9]"
                  >
                    <Eye size={14} /> View Invoice
                  </Link>
                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    disabled={downloading}
                    data-testid="payment-download-pdf-btn"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
                  >
                    {downloading ? <Loader2 size={14} className="animate-spin" /> : <FileDown size={14} />}
                    {downloading ? 'Downloading…' : 'Download PDF'}
                  </button>
                  <Link
                    href={invoiceUrlForPayment(payment.payment_id, role, true)}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="payment-print-invoice-btn"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    <Printer size={14} /> Print
                  </Link>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
