"use client";

import React, { useEffect, useMemo, useState } from "react";
import { FileDown, Loader2, Mail, Printer, Search, X } from "lucide-react";
import { toast } from "@/lib/notify";
import { invoiceNumber } from "@/lib/invoice";
import type { PaymentRecord } from "@/types/subscription";
import {
  deliverAdminInvoice,
  downloadAdminInvoicePdf,
  listAdminInvoices,
  type AdminInvoice,
} from "@/lib/api/admin";
import { errorMessage } from "@/lib/api/client";
import { AdminShell } from "@/components/dashboard/admin-shell";
import {
  Card,
  EmptyState,
  Notice,
  Pagination,
  PaymentBadge,
  RoleBadge,
  SeedTag,
  TableSkeleton,
  btnPdf,
  btnPrint,
  btnSecondary,
  fmtDateTime,
  inr,
  selectCls,
  useActor,
  usePaged,
} from "@/components/subscriptions/ui";
import { useSubscriptionData } from "@/lib/admin-billing";
import { ROLE_LABEL, type PaymentVerification, type SubscriberRole } from "@/types/subscription";

const VERIFICATIONS: PaymentVerification[] = ["verified", "unverified", "pending", "failed", "refunded"];

export default function PaymentsPage() {
  const { ready, payments } = useSubscriptionData();
  const { canManage } = useActor();
  const [invoicesByPaymentId, setInvoicesByPaymentId] = useState<Record<number, AdminInvoice>>({});
  const [pdfBusy, setPdfBusy] = useState<string | null>(null);
  const [deliverBusy, setDeliverBusy] = useState<number | null>(null);
  const [role, setRole] = useState<"all" | SubscriberRole>("all");
  const [ver, setVer] = useState<"all" | PaymentVerification>("all");
  const [q, setQ] = useState("");
  const [userIdFilter, setUserIdFilter] = useState("");
  const [txnFilter, setTxnFilter] = useState("");

  useEffect(() => {
    listAdminInvoices({ page_size: 100 })
      .then((res) => {
        const map: Record<number, AdminInvoice> = {};
        for (const inv of res.items) map[inv.payment_id] = inv;
        setInvoicesByPaymentId(map);
      })
      .catch(() => {});
  }, []);

  const downloadPdf = async (p: PaymentRecord) => {
    const inv = invoicesByPaymentId[Number(p.id)];
    if (p.verification !== "verified" || !inv) {
      toast.error("No invoice: only verified paid transactions have an official invoice.");
      return;
    }
    setPdfBusy(p.id);
    try {
      const { blob, filename } = await downloadAdminInvoicePdf(inv.id, `${inv.invoice_number}.pdf`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(`Invoice ${inv.invoice_number} downloaded`);
    } catch (e) {
      toast.error(errorMessage(e, "Could not download the invoice PDF."));
    } finally {
      setPdfBusy(null);
    }
  };

  const sendInvoice = async (inv: AdminInvoice) => {
    setDeliverBusy(inv.id);
    try {
      const d = await deliverAdminInvoice(inv.id);
      toast.success(`Invoice ${inv.invoice_number} queued to ${d.recipient_email}`);
    } catch (e) {
      toast.error(errorMessage(e, "Could not deliver the invoice email."));
    } finally {
      setDeliverBusy(null);
    }
  };

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    const uq = userIdFilter.trim();
    const tq = txnFilter.trim().toLowerCase();
    return payments.filter((p) => {
      if (role !== "all" && p.role !== role) return false;
      if (ver !== "all" && p.verification !== ver) return false;
      const uidRaw = p.subscriberPhone.startsWith("uid:") ? p.subscriberPhone.slice(4) : "";
      if (uq && uidRaw !== uq) return false;
      const inv = invoicesByPaymentId[Number(p.id)];
      const invNo = inv?.invoice_number || invoiceNumber(p);
      if (tq && !`${p.transactionRef} ${inv?.transaction_id || ""} ${invNo}`.toLowerCase().includes(tq)) return false;
      if (s && !`${invNo} ${p.transactionRef} ${uidRaw} ${p.id} ${p.subscriberName} ${p.subscriberPhone} ${p.planName}`.toLowerCase().includes(s)) return false;
      return true;
    });
  }, [payments, invoicesByPaymentId, role, ver, q, userIdFilter, txnFilter]);
  const paged = usePaged(filtered, `${role}|${ver}|${q}|${userIdFilter}|${txnFilter}`);
  const verifiedRevenue = payments.filter((p) => p.verification === "verified").reduce((a, p) => a + p.total, 0);
  const unverifiedAmount = payments.filter((p) => p.verification === "unverified").reduce((a, p) => a + p.total, 0);
  const hasFilters = role !== "all" || ver !== "all" || q || userIdFilter || txnFilter;

  return (
    <AdminShell section="Subscription Management" title="Payments & Invoices">
      <Notice tone="info">
        Official immutable invoices are automatically generated for verified gateway payments (Razorpay / CCAvenue) using GST-inclusive calculations. Search by customer name, User ID, or Transaction ID, preview/download PDFs, or deliver to the customer. Manage layout and GSTIN in <a href="/admin-dashboard/subscriptions/invoice-settings" className="font-bold underline">Invoice Settings</a>.
      </Notice>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          ["Transactions", String(payments.length)],
          ["Verified revenue (incl. GST)", inr(verifiedRevenue)],
          ["Unverified / non-gateway amount", inr(unverifiedAmount)],
        ].map(([k, v]) => (
          <Card key={k} className="p-4">
            <div className="text-[12px] font-semibold text-[#8896aa]">{k}</div>
            <div className="mt-1 text-[24px] font-extrabold tracking-[-0.04em] text-[#16233d]">{ready ? v : "—"}</div>
          </Card>
        ))}
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-[#f1f4f9] p-4">
          <div className="relative min-w-[200px] flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9da9bc]" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search customer name, invoice no, or plan" className="w-full rounded-xl border border-[#e2e8f2] bg-[#fbfcfe] h-9 py-2 pl-9 pr-3 text-xs outline-none focus:border-[#087ed9]" />
          </div>
          <input type="search" value={userIdFilter} onChange={(e) => setUserIdFilter(e.target.value)} placeholder="User ID" className="w-28 rounded-xl border border-[#e2e8f2] bg-[#fbfcfe] h-9 px-3 text-xs outline-none focus:border-[#087ed9]" />
          <input type="search" value={txnFilter} onChange={(e) => setTxnFilter(e.target.value)} placeholder="Transaction ID" className="w-40 rounded-xl border border-[#e2e8f2] bg-[#fbfcfe] h-9 px-3 text-xs outline-none focus:border-[#087ed9]" />
          <select aria-label="Role" className={selectCls} value={role} onChange={(e) => setRole(e.target.value as typeof role)}>
            <option value="all">All roles</option>
            {(["buyer", "owner", "dealer"] as const).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </select>
          <select aria-label="Verification" className={selectCls} value={ver} onChange={(e) => setVer(e.target.value as typeof ver)}>
            <option value="all">Any verification</option>
            {VERIFICATIONS.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
          {hasFilters && (
            <button type="button" className="inline-flex items-center gap-1 text-xs font-bold text-[#087ed9]" onClick={() => { setRole("all"); setVer("all"); setQ(""); setUserIdFilter(""); setTxnFilter(""); }}>
              <X size={13} /> Clear
            </button>
          )}
        </div>
        {!ready ? (
          <TableSkeleton />
        ) : filtered.length === 0 ? (
          <EmptyState title="No payments" hint={hasFilters ? "Try clearing a filter." : "Payments appear here after a checkout."} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1200px] text-left text-xs">
              <thead className="bg-[#fafbfe] text-[10px] font-extrabold uppercase tracking-wider text-[#94a1b5]">
                <tr>
                  <th className="px-4 py-3">Transaction ID</th>
                  <th className="px-3 py-3">Subscriber</th>
                  <th className="px-3 py-3">Plan</th>
                  <th className="px-3 py-3 text-right">Amount</th>
                  <th className="px-3 py-3">Date</th>
                  <th className="px-3 py-3">Provider / method</th>
                  <th className="px-3 py-3">Verification</th>
                  <th className="px-4 py-3">Invoice</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f4f9]">
                {paged.slice.map((p) => {
                  const inv = invoicesByPaymentId[Number(p.id)];
                  const invNo = inv?.invoice_number || invoiceNumber(p);
                  const viewId = inv ? String(inv.id) : p.id;
                  return (
                  <tr key={p.id} className="hover:bg-[#fafcff]">
                    <td className="px-4 py-3 font-mono text-[11px] text-[#24324b]">{p.transactionRef || inv?.transaction_id || "—"}{p.source === "seed" && <span className="ml-1.5"><SeedTag /></span>}</td>
                    <td className="px-3 py-3">
                      <div className="font-bold text-[#1f2e48]">{p.subscriberName}</div>
                      <div className="mt-0.5 flex items-center gap-1.5"><RoleBadge role={p.role} /><span className="text-[10px] text-[#8896aa]">{p.subscriberPhone}</span></div>
                    </td>
                    <td className="px-3 py-3 font-semibold">{p.planName}</td>
                    <td className="px-3 py-3 text-right">
                      <div className="font-bold text-[#16233d]">{inr(p.total)}</div>
                      {inv ? (
                        <div className="text-[10px] text-[#8090a6]">incl. GST ₹{((inv.cgst_paise + inv.sgst_paise) / 100).toFixed(2)}</div>
                      ) : (
                        <div className="text-[10px] text-[#8090a6]">{inr(p.baseAmount)}</div>
                      )}
                    </td>
                    <td className="px-3 py-3">{fmtDateTime(p.createdAt)}</td>
                    <td className="px-3 py-3">
                      <div className="font-semibold">{p.provider}</div>
                      <div className="text-[11px] text-[#8090a6]">{p.method}</div>
                    </td>
                    <td className="px-3 py-3"><PaymentBadge status={p.verification} /></td>
                    <td className="px-4 py-3">
                      <div className="font-mono text-[11px] text-[#24324b]">{invNo}{inv ? ` (v${inv.template_version})` : ""}</div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        <a
                          href={`/invoice/${encodeURIComponent(viewId)}?print=1`}
                          target="_blank"
                          rel="noreferrer"
                          className={btnPrint}
                          aria-label={`Print invoice ${invNo}`}
                        >
                          <Printer size={13} /> View / Print
                        </a>
                        <button
                          type="button"
                          className={btnPdf}
                          disabled={pdfBusy === p.id || !inv}
                          onClick={() => downloadPdf(p)}
                          aria-label={`Download PDF ${invNo}`}
                        >
                          {pdfBusy === p.id ? <Loader2 size={13} className="animate-spin" /> : <FileDown size={13} />} PDF
                        </button>
                        {inv && canManage && (
                          <button
                            type="button"
                            className={btnSecondary}
                            disabled={deliverBusy === inv.id}
                            onClick={() => void sendInvoice(inv)}
                            aria-label={`Deliver invoice ${invNo}`}
                          >
                            {deliverBusy === inv.id ? <Loader2 size={13} className="animate-spin" /> : <Mail size={13} />} Deliver
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination {...paged} />
      </Card>
    </AdminShell>
  );
}
