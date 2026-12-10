"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { FileDown, Loader2, Printer } from "lucide-react";
import { toast } from "@/lib/notify";
import { downloadInvoicePdf, type InvoiceData } from "@/lib/invoice";
import { DEFAULT_TEMPLATE, type InvoiceTemplate } from "@/lib/invoice-template";
import { downloadAdminInvoicePdf, getAdminInvoice, type AdminInvoice } from "@/lib/api/admin";
import { apiDownloadBlob, apiGet } from "@/lib/api/client";
import { InvoiceDocument } from "@/components/invoice/InvoiceDocument";

function mapTemplateSnapshot(snap: Record<string, unknown>, fallbackTitle?: string): InvoiceTemplate {
  return {
    title: String(fallbackTitle || snap.title || DEFAULT_TEMPLATE.title),
    brandName: String(snap.brand_name || DEFAULT_TEMPLATE.brandName),
    legalName: String(snap.legal_name || DEFAULT_TEMPLATE.legalName),
    address: String(snap.address || DEFAULT_TEMPLATE.address),
    email: String(snap.email || DEFAULT_TEMPLATE.email),
    phone: String(snap.phone || ""),
    gstin: String(snap.gstin || ""),
    cgstRate: Number(snap.cgst_rate ?? 9),
    sgstRate: Number(snap.sgst_rate ?? 9),
    accentColor: String(snap.accent_color || DEFAULT_TEMPLATE.accentColor),
    showLogo: Boolean(snap.show_logo ?? true),
    showTransactionId: Boolean(snap.show_transaction_id ?? true),
    showPaymentDetails: Boolean(snap.show_payment_details ?? true),
    notes: String(snap.notes || ""),
    footerText: String(snap.footer_text || ""),
  };
}

function fromBackendInvoice(inv: AdminInvoice): { data: InvoiceData; tpl: InvoiceTemplate; kind: "admin" } {
  const tpl = mapTemplateSnapshot(inv.template_snapshot || {}, inv.document_title);
  const totalRupees = inv.total_paise / 100;
  const taxableRupees = inv.taxable_paise / 100;
  const cgstRupees = inv.cgst_paise / 100;
  const sgstRupees = inv.sgst_paise / 100;
  const payload = (inv.snapshot_payload || {}) as Record<string, unknown>;
  const roleStr = String(payload.plan_role || "OWNER").toUpperCase();
  const role = roleStr === "BUYER" ? "buyer" : roleStr === "BROKER" ? "dealer" : "owner";
  return {
    kind: "admin",
    tpl,
    data: {
      number: inv.invoice_number,
      date: new Date(inv.issued_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }),
      payment: {
        id: String(inv.payment_id),
        transactionRef: inv.transaction_id || "",
        subscriptionId: inv.subscription_id ? String(inv.subscription_id) : undefined,
        role,
        subscriberName: inv.customer_name || `User #${inv.user_id}`,
        subscriberPhone: inv.customer_phone || `uid:${inv.user_id}`,
        planId: inv.plan_code || "",
        planName: inv.plan_name || inv.plan_code || "Subscription",
        baseAmount: totalRupees,
        discount: 0,
        gst: cgstRupees + sgstRupees,
        total: totalRupees,
        currency: "INR",
        method: inv.provider,
        provider: inv.provider,
        verification: "verified",
        invoiceRef: inv.invoice_number,
        createdAt: inv.issued_at,
        verifiedAt: inv.issued_at,
        source: "checkout",
      },
      subscription: payload.period_start
        ? {
            id: String(inv.subscription_id || ""),
            role,
            subscriberName: inv.customer_name || `User #${inv.user_id}`,
            subscriberPhone: inv.customer_phone || `uid:${inv.user_id}`,
            planId: inv.plan_code || "",
            snapshot: { name: inv.plan_name || "", price: totalRupees, billingCycle: "one_time", validityDays: null, limits: {}, version: inv.template_version },
            amountPaid: totalRupees,
            currency: "INR",
            activatedAt: String(payload.period_start),
            expiresAt: payload.period_end ? String(payload.period_end) : null,
            usage: {},
            source: "checkout",
          }
        : undefined,
      lines: [{ label: `${inv.plan_name || inv.plan_code || "Subscription Plan"}`, amount: totalRupees }],
      cgst: cgstRupees,
      sgst: sgstRupees,
      cgstRate: Number(inv.cgst_rate || 0),
      sgstRate: Number(inv.sgst_rate || 0),
      taxable: taxableRupees,
      total: totalRupees,
    },
  };
}

function InvoiceView() {
  const { id } = useParams<{ id: string }>();
  const search = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [invState, setInvState] = useState<{ data: InvoiceData; tpl: InvoiceTemplate; backendId?: number; mode: "admin" | "payment" } | null>(null);
  const [busy, setBusy] = useState(false);
  const printed = useRef(false);

  useEffect(() => {
    const raw = decodeURIComponent(id || "");
    const numericId = Number(raw);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const adm = await getAdminInvoice(numericId);
        if (!cancelled) {
          const mapped = fromBackendInvoice(adm);
          setInvState({ ...mapped, backendId: adm.id, mode: "admin" });
          setLoading(false);
          return;
        }
      } catch {
        /* Try user payment invoice endpoint if caller is a regular customer or passed payment_id */
      }
      try {
        const payInv = await apiGet<{
          id?: number;
          invoice_number: string;
          issued_at: string;
          seller: { name: string; legal_name?: string; gstin?: string; support?: string };
          buyer: { user_id: number; name?: string; email?: string };
          plan: { code?: string; name?: string; description?: string };
          payment: { provider: string; provider_payment_id?: string; provider_order_id?: string; paid_at?: string };
          amount_paise: number;
          taxable_paise?: number;
          cgst_rate?: number;
          sgst_rate?: number;
          cgst_paise?: number;
          sgst_paise?: number;
          document_title?: string;
        }>(`/payments/${numericId}/invoice`);
        if (!cancelled) {
          const total = payInv.amount_paise / 100;
          const taxable = (payInv.taxable_paise ?? payInv.amount_paise) / 100;
          const cgst = (payInv.cgst_paise ?? 0) / 100;
          const sgst = (payInv.sgst_paise ?? 0) / 100;
          const tpl: InvoiceTemplate = {
            ...DEFAULT_TEMPLATE,
            title: payInv.document_title || DEFAULT_TEMPLATE.title,
            brandName: payInv.seller.name || DEFAULT_TEMPLATE.brandName,
            legalName: payInv.seller.legal_name || payInv.seller.name || DEFAULT_TEMPLATE.legalName,
            email: payInv.seller.support || DEFAULT_TEMPLATE.email,
            gstin: payInv.seller.gstin || "",
            cgstRate: payInv.cgst_rate ?? 0,
            sgstRate: payInv.sgst_rate ?? 0,
          };
          setInvState({
            backendId: numericId,
            mode: "payment",
            tpl,
            data: {
              number: payInv.invoice_number,
              date: new Date(payInv.issued_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }),
              payment: {
                id: String(numericId),
                transactionRef: payInv.payment.provider_payment_id || payInv.payment.provider_order_id || "",
                role: "owner",
                subscriberName: payInv.buyer.name || `User #${payInv.buyer.user_id}`,
                subscriberPhone: payInv.buyer.email || `uid:${payInv.buyer.user_id}`,
                planId: payInv.plan.code || "",
                planName: payInv.plan.name || "Subscription Plan",
                baseAmount: total,
                discount: 0,
                gst: cgst + sgst,
                total,
                currency: "INR",
                method: payInv.payment.provider,
                provider: payInv.payment.provider,
                verification: "verified",
                invoiceRef: payInv.invoice_number,
                createdAt: payInv.issued_at,
                verifiedAt: payInv.payment.paid_at || payInv.issued_at,
                source: "checkout",
              },
              lines: [{ label: payInv.plan.name || "Subscription Plan", amount: total }],
              cgst,
              sgst,
              cgstRate: payInv.cgst_rate ?? 0,
              sgstRate: payInv.sgst_rate ?? 0,
              taxable,
              total,
            },
          });
        }
      } catch {
        /* Handled by not found UI */
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    if (invState && search.get("print") === "1" && !printed.current) {
      printed.current = true;
      setTimeout(() => window.print(), 300);
    }
  }, [invState, search]);

  if (loading) return <div className="p-10 text-center text-sm text-slate-500">Loading invoice…</div>;
  if (!invState) return <div className="p-10 text-center text-sm text-slate-500">Invoice not found.</div>;

  const pdf = async () => {
    setBusy(true);
    try {
      if (invState.backendId) {
        const { blob, filename } =
          invState.mode === "admin"
            ? await downloadAdminInvoicePdf(invState.backendId, `${invState.data.number}.pdf`)
            : await apiDownloadBlob(`/payments/${invState.backendId}/invoice/download`, `${invState.data.number}.pdf`);
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      } else {
        await downloadInvoicePdf(invState.data, invState.tpl);
      }
      toast.success(`Invoice ${invState.data.number} downloaded`);
    } catch {
      toast.error("Could not download the invoice PDF. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-neutral-200 px-4 py-8 print:bg-white print:p-0">
      <style>{`@media print { @page { size: A4; margin: 14mm; } }`}</style>
      <div className="mx-auto mb-4 flex max-w-[794px] flex-wrap justify-end gap-2 print:hidden">
        <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-xl bg-[#334155] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#1e293b]">
          <Printer size={14} /> Print
        </button>
        <button type="button" onClick={pdf} disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl bg-[#dc2626] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#b91c1c] disabled:opacity-60">
          {busy ? <Loader2 size={14} className="animate-spin" /> : <FileDown size={14} />} Download PDF
        </button>
      </div>

      <InvoiceDocument inv={invState.data} template={invState.tpl} />
    </main>
  );
}

export default function InvoicePage() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-sm text-slate-500">Loading invoice…</div>}>
      <InvoiceView />
    </Suspense>
  );
}
