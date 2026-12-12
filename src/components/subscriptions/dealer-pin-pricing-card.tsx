"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, RefreshCw, RotateCcw, Save, UploadCloud } from "lucide-react";
import { toast } from "@/lib/notify";
import {
  Card,
  Notice,
  TableSkeleton,
  btnPrimary,
  btnSecondary,
  fmtDate,
  inputCls,
  inr,
} from "@/components/subscriptions/ui";
import {
  discardAdminAgentPricingDraft,
  getAdminAgentPricing,
  publishAdminAgentPricing,
  saveAdminAgentPricingDraft,
  type AdminAgentPinPricingTier,
} from "@/lib/api/admin";
import { errorMessage } from "@/lib/api/client";

function parseRupeesToPaise(raw: string): number | null {
  const num = Number(String(raw || "").trim());
  if (!Number.isFinite(num) || num < 1 || num > 100_000) return null;
  const paise = Math.round(num * 100);
  if (paise < 100 || paise > 10_000_000) return null;
  return paise;
}

export function DealerPinPricingCard({ canManage }: { canManage: boolean }) {
  const [tiers, setTiers] = useState<AdminAgentPinPricingTier[]>([]);
  const [inputs, setInputs] = useState<Record<number, string>>({ 30: "", 60: "" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyDuration, setBusyDuration] = useState<30 | 60 | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await getAdminAgentPricing();
      const items = res.items || [];
      setTiers(items);
      const nextInputs: Record<number, string> = { 30: "", 60: "" };
      for (const item of items) {
        const activeRupees =
          item.has_draft && item.draft_price_per_pin_rupees != null
            ? item.draft_price_per_pin_rupees
            : item.price_per_pin_rupees;
        nextInputs[item.duration_days] = String(activeRupees);
      }
      setInputs(nextInputs);
    } catch (e) {
      setError(errorMessage(e, "Could not load Dealer PIN pricing."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaveDraft = async (durationDays: 30 | 60) => {
    const paise = parseRupeesToPaise(inputs[durationDays] || "");
    if (paise === null) {
      toast.error("Enter a valid per-PIN price between ₹1 and ₹1,00,000.");
      return;
    }
    setBusyDuration(durationDays);
    try {
      await saveAdminAgentPricingDraft(durationDays, paise);
      toast.success(`${durationDays}-day Dealer PIN draft saved (live price unchanged).`);
      await load();
    } catch (e) {
      toast.error(errorMessage(e, "Could not save draft price."));
    } finally {
      setBusyDuration(null);
    }
  };

  const handlePublish = async (tier: AdminAgentPinPricingTier) => {
    const durationDays = tier.duration_days;
    const paise = parseRupeesToPaise(inputs[durationDays] || "");
    if (paise === null) {
      toast.error("Enter a valid per-PIN price between ₹1 and ₹1,00,000.");
      return;
    }
    setBusyDuration(durationDays);
    try {
      const currentTargetPaise =
        tier.has_draft && tier.draft_price_per_pin_paise != null
          ? tier.draft_price_per_pin_paise
          : tier.price_per_pin_paise;
      if (paise !== currentTargetPaise || (!tier.has_draft && paise !== tier.price_per_pin_paise)) {
        await saveAdminAgentPricingDraft(durationDays, paise);
      }
      await publishAdminAgentPricing(durationDays);
      toast.success(`${durationDays}-day Dealer PIN price published.`);
      await load();
    } catch (e) {
      toast.error(errorMessage(e, "Could not publish Dealer PIN price."));
    } finally {
      setBusyDuration(null);
    }
  };

  const handleDiscard = async (durationDays: 30 | 60) => {
    setBusyDuration(durationDays);
    try {
      await discardAdminAgentPricingDraft(durationDays);
      toast.success(`${durationDays}-day Dealer PIN draft discarded.`);
      await load();
    } catch (e) {
      toast.error(errorMessage(e, "Could not discard draft price."));
    } finally {
      setBusyDuration(null);
    }
  };

  return (
    <Card className="p-5">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-extrabold text-[#1f2e48]">
            Dealer Per-PIN Pricing (30-Day &amp; 60-Day)
          </h2>
          <p className="text-[11px] text-[#8896aa]">
            Single source of truth for Dealer checkout and public pricing. Save a draft to review before publishing live; existing subscribers keep their historical snapshot price.
          </p>
        </div>
        <button type="button" className={btnSecondary} onClick={() => void load()} disabled={loading}>
          <RefreshCw size={13} /> Refresh
        </button>
      </div>

      {loading ? (
        <div className="mt-4">
          <TableSkeleton rows={2} />
        </div>
      ) : error ? (
        <div className="mt-4">
          <Notice tone="warn">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <AlertTriangle size={14} /> {error}
              </span>
              <button type="button" className={btnSecondary} onClick={() => void load()}>
                Retry
              </button>
            </div>
          </Notice>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          {tiers.map((tier) => {
            const busy = busyDuration === tier.duration_days;
            const parsedPaise = parseRupeesToPaise(inputs[tier.duration_days] || "");
            const invalid = parsedPaise === null;
            return (
              <div
                key={tier.duration_days}
                className="rounded-2xl border border-[#e3eaf3] bg-[#fafcff] p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-[#1f2e48]">
                      {tier.duration_days}-Day Per-PIN Access
                    </div>
                    <div className="text-[11px] text-[#8896aa]">
                      Published: <strong className="text-[#16233d]">{inr(tier.price_per_pin_rupees)}</strong> / PIN
                      {" · "}v{tier.version}
                      {tier.published_at ? ` · ${fmtDate(tier.published_at)}` : ""}
                    </div>
                  </div>
                  {tier.has_draft && tier.draft_price_per_pin_rupees != null ? (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                      Draft: {inr(tier.draft_price_per_pin_rupees)}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                      <CheckCircle2 size={11} /> Published
                    </span>
                  )}
                </div>

                <div>
                  <label
                    htmlFor={`dealer-pin-price-${tier.duration_days}`}
                    className="block text-[11px] font-semibold text-[#6f7e95]"
                  >
                    Price per PIN (₹)
                  </label>
                  <input
                    id={`dealer-pin-price-${tier.duration_days}`}
                    type="number"
                    min={1}
                    max={100000}
                    step="1"
                    disabled={!canManage || busy}
                    value={inputs[tier.duration_days] ?? ""}
                    onChange={(e) =>
                      setInputs((prev) => ({ ...prev, [tier.duration_days]: e.target.value }))
                    }
                    className={`${inputCls} mt-1`}
                  />
                  {invalid && (
                    <p className="mt-1 text-[11px] font-semibold text-rose-600">
                      Price must be between ₹1 and ₹1,00,000.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!canManage || busy || invalid}
                    onClick={() => void handleSaveDraft(tier.duration_days)}
                    className={btnSecondary}
                  >
                    <Save size={13} /> Save Draft
                  </button>
                  <button
                    type="button"
                    disabled={!canManage || busy || invalid}
                    onClick={() => void handlePublish(tier)}
                    className={btnPrimary}
                  >
                    <UploadCloud size={13} /> Publish
                  </button>
                  {tier.has_draft && (
                    <button
                      type="button"
                      disabled={!canManage || busy}
                      onClick={() => void handleDiscard(tier.duration_days)}
                      className={btnSecondary}
                    >
                      <RotateCcw size={13} /> Discard Draft
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
