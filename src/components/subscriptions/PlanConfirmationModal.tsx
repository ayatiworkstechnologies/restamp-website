'use client';

import { useEffect, useId } from 'react';
import Link from 'next/link';
import { Check, Crown, Info, Loader2, Sparkles, X } from 'lucide-react';

export type ConfirmablePlan = {
  code: string;
  name: string;
  role: 'BUYER' | 'OWNER';
  description?: string | null;
  badge?: string | null;
  priceRupees: number;
  mrpRupees?: number | null;
  isFree: boolean;
  billingCycleLabel?: string | null;
  durationLabel: string;
  limitLabel: string;
  features: string[];
  recommended?: boolean;
};

type PlanConfirmationModalProps = {
  open: boolean;
  plan: ConfirmablePlan | null;
  busy: boolean;
  error?: string;
  conflict?: string;
  conflictHref?: string;
  conflictLinkLabel?: string;
  gatewayUnavailableNotice?: boolean;
  onConfirm: () => void;
  onClose: () => void;
};

const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

/**
 * Reusable floating confirmation modal shared by Buyer (/plans) and Owner
 * (/owner/payment) plan selection flows.
 *
 * Strictly renders Admin-configured values passed from the backend plan object.
 * Opening or closing this modal never triggers activation or checkout API calls.
 */
export function PlanConfirmationModal({
  open,
  plan,
  busy,
  error,
  conflict,
  conflictHref,
  conflictLinkLabel,
  gatewayUnavailableNotice = false,
  onConfirm,
  onClose,
}: PlanConfirmationModalProps) {
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, busy, onClose]);

  if (!open || !plan) return null;

  const hasMrpDiscount =
    !plan.isFree &&
    typeof plan.mrpRupees === 'number' &&
    plan.mrpRupees > plan.priceRupees;

  const primaryLabel = plan.isFree
    ? busy
      ? 'Activating…'
      : 'Activate Free Plan'
    : busy
    ? 'Redirecting…'
    : 'Proceed to Payment';

  return (
    <div
      data-testid="plan-confirmation-overlay"
      onClick={() => {
        if (!busy) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/55 backdrop-blur-[2px] p-0 sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        data-testid="plan-confirmation-modal"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white p-6 sm:p-7 shadow-2xl border border-slate-200/80"
      >
        <button
          type="button"
          data-testid="plan-modal-close-btn"
          aria-label="Close confirmation modal"
          disabled={busy}
          onClick={onClose}
          className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <X size={18} />
        </button>

        <div className="pr-10">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[#087ed9]">
              <Crown size={12} /> {plan.role === 'OWNER' ? 'Owner Plan' : 'Buyer Plan'}
            </span>
            {plan.recommended && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#087ed9] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">
                <Sparkles size={11} /> Recommended
              </span>
            )}
            {plan.badge && (
              <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                {plan.badge}
              </span>
            )}
          </div>

          <h2 id={titleId} className="mt-3 text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
            Confirm {plan.name}
          </h2>
          {plan.description ? (
            <p id={descId} className="mt-1 text-xs sm:text-sm text-slate-500">
              {plan.description}
            </p>
          ) : (
            <p id={descId} className="mt-1 text-xs sm:text-sm text-slate-500">
              Review your selected plan details before continuing.
            </p>
          )}
        </div>

        <div className="mt-5 rounded-2xl border border-slate-100 bg-slate-50/80 p-4">
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="text-3xl font-extrabold tracking-tight text-slate-900">
              {plan.isFree ? 'Free (₹0)' : inr(plan.priceRupees)}
            </span>
            {hasMrpDiscount && (
              <span className="text-sm font-semibold text-slate-400 line-through">
                {inr(plan.mrpRupees!)}
              </span>
            )}
            {!plan.isFree && plan.billingCycleLabel && (
              <span className="text-xs font-medium text-slate-500">
                · {plan.billingCycleLabel}
              </span>
            )}
          </div>

          <dl className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 border-t border-slate-200/70 pt-3 text-xs">
            <div>
              <dt className="font-medium text-slate-500">Duration</dt>
              <dd className="font-semibold text-slate-900">{plan.durationLabel}</dd>
            </div>
            <div>
              <dt className="font-medium text-slate-500">Allowance</dt>
              <dd className="font-semibold text-slate-900">{plan.limitLabel}</dd>
            </div>
          </dl>
        </div>

        {plan.features.length > 0 && (
          <div className="mt-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Included benefits
            </p>
            <ul className="mt-2 space-y-2 text-xs sm:text-sm text-slate-700">
              {plan.features.map((feat) => (
                <li key={feat} className="flex items-start gap-2">
                  <Check size={15} className="mt-0.5 shrink-0 text-[#087ed9]" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <p
          className={`mt-5 flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-xs ${
            plan.isFree
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
              : 'bg-sky-50 border border-sky-200 text-sky-900'
          }`}
        >
          <Info size={15} className="mt-0.5 shrink-0" />
          <span>
            {plan.isFree
              ? 'No payment is required. Your Free Plan will activate immediately after confirmation.'
              : 'You will be redirected to CCAvenue secure checkout. Your plan activates only after server verification.'}
          </span>
        </p>

        {!plan.isFree && gatewayUnavailableNotice && (
          <p className="mt-3 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-800">
            CCAvenue online payment checkout is not configured on this environment yet.
          </p>
        )}

        {conflict && (
          <div
            role="alert"
            data-testid="plan-modal-conflict"
            className="mt-3 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs font-medium text-amber-800"
          >
            <p>{conflict}</p>
            {conflictHref && conflictLinkLabel && (
              <Link href={conflictHref} className="mt-1.5 inline-block font-bold text-[#087ed9] hover:underline">
                {conflictLinkLabel}
              </Link>
            )}
          </div>
        )}

        {error && (
          <p
            role="alert"
            data-testid="plan-modal-error"
            className="mt-3 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700"
          >
            {error}
          </p>
        )}

        <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
          <button
            type="button"
            data-testid="plan-modal-cancel-btn"
            disabled={busy}
            onClick={onClose}
            className="w-full sm:w-auto rounded-xl border border-slate-200 bg-white px-5 h-11 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid={plan.isFree ? 'plan-modal-confirm-free-btn' : 'plan-modal-confirm-pay-btn'}
            disabled={busy}
            onClick={onConfirm}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#087ed9] hover:bg-[#066db9] px-5 h-11 text-sm font-bold text-white shadow-sm transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {busy && <Loader2 size={16} className="animate-spin" />}
            {primaryLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
