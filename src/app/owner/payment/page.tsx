"use client";

import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from '@/lib/notify';
import { useRouter } from 'next/navigation';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import {
  PlanConfirmationModal,
  type ConfirmablePlan,
} from '@/components/subscriptions/PlanConfirmationModal';
import { getSession } from '@/lib/api/session';
import { fetchMe, normalizeRoles } from '@/lib/api/auth';
import {
  activateFreePlan,
  getMySubscriptions,
  getPaymentConfig,
  isOwnerPlanActiveConflict,
  startCCAvenueCheckout,
  type PaymentConfigOut,
} from '@/lib/api/subscriptions';
import { errorMessage } from '@/lib/api/client';
import { OWNER_PLAN_CHANGE_EVENT, syncOwnerSubscription, useBackendOwnerPlans, type OwnerPlan } from '@/lib/ownerPlan';
import { Check, Crown, ShieldCheck, Sparkles } from 'lucide-react';

/**
 * Owner plans & payment page backed strictly by GET /subscriptions/plans?role=OWNER.
 * Clicking Activate Free Plan or Choose Plan opens the shared floating
 * PlanConfirmationModal; activation or CCAvenue checkout runs only after confirmation.
 */
export default function OwnerPaymentPage() {
  const router = useRouter();
  const catalog = useBackendOwnerPlans();
  const plans = catalog.plans ?? [];
  const [selectedPlan, setSelectedPlan] = useState<OwnerPlan | null>(null);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfigOut | null>(null);
  const [busy, setBusy] = useState(false);
  const isSubmittingRef = useRef(false);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState('');
  const [ready, setReady] = useState(false);
  const [isReturningOwner, setIsReturningOwner] = useState(false);
  const [currentOwnerPlanCode, setCurrentOwnerPlanCode] = useState<string | null>(null);
  const [ownerUsage, setOwnerUsage] = useState<{ used: number; limit: number | null; remaining: number | null } | null>(null);
  const [ownerBadge, setOwnerBadge] = useState<
    | { state: 'loading' }
    | { state: 'error' }
    | { state: 'ready'; label: string; active: boolean }
  >({ state: 'loading' });
  const ownerBadgeInFlightRef = useRef(false);

  // Read GET /subscriptions/me directly (never syncOwnerSubscription here, because
  // syncOwnerSubscription emits OWNER_PLAN_CHANGE_EVENT and would loop).
  const refreshOwnerBadge = useCallback(async (showLoading = false) => {
    if (ownerBadgeInFlightRef.current) return;
    ownerBadgeInFlightRef.current = true;
    if (showLoading) setOwnerBadge({ state: 'loading' });
    try {
      const mine = await getMySubscriptions();
      const oEntry = mine.subscriptions?.OWNER;
      const oSub = oEntry?.subscription ?? null;
      const oUsage = oEntry?.usage as Record<string, unknown> | undefined;
      if (oUsage && typeof oUsage.listings_used === 'number') {
        setOwnerUsage({
          used: oUsage.listings_used,
          limit: typeof oUsage.listing_limit === 'number' ? oUsage.listing_limit : null,
          remaining: typeof oUsage.listings_remaining === 'number' ? oUsage.listings_remaining : null,
        });
      } else {
        setOwnerUsage(null);
      }
      if (oSub?.plan?.name) {
        const statusLabel = oSub.status === 'ACTIVE' ? 'Active' : oSub.status;
        setCurrentOwnerPlanCode(oSub.plan.code || null);
        setOwnerBadge({
          state: 'ready',
          label: `${oSub.plan.name} – ${statusLabel}`,
          active: oSub.status === 'ACTIVE',
        });
      } else {
        setCurrentOwnerPlanCode(null);
        const oState = oEntry?.subscription_state;
        const label =
          oState === 'EXPIRED'
            ? 'Expired'
            : oState === 'CANCELLED'
            ? 'Cancelled'
            : oState === 'SUSPENDED'
            ? 'Suspended'
            : 'No Active Plan';
        setOwnerBadge({ state: 'ready', label, active: false });
      }
    } catch {
      setOwnerBadge({ state: 'error' });
    } finally {
      ownerBadgeInFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    const session = getSession();
    if (!session) {
      router.replace('/login?role=owner&next=/owner/payment');
      return;
    }

    let cancelled = false;
    Promise.all([
      fetchMe().catch(() => null),
      getPaymentConfig().catch(() => null),
      refreshOwnerBadge(true),
    ]).then(([me, cfg]) => {
      if (cancelled) return;
      if (me && !me.profile_completed) {
        router.replace('/login');
        return;
      }
      setIsReturningOwner(Boolean(me && normalizeRoles(me.available_roles).length > 0));
      setPaymentConfig(cfg);
      setReady(true);
    });

    const onOwnerPlanChange = () => {
      void refreshOwnerBadge(false);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshOwnerBadge(false);
      }
    };
    window.addEventListener(OWNER_PLAN_CHANGE_EVENT, onOwnerPlanChange);
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      cancelled = true;
      window.removeEventListener(OWNER_PLAN_CHANGE_EVENT, onOwnerPlanChange);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [router, refreshOwnerBadge]);

  const openModal = (plan: OwnerPlan) => {
    if (currentOwnerPlanCode && plan.id === currentOwnerPlanCode) return;
    setError('');
    setConflict('');
    setSelectedPlan(plan);
  };

  const closeModal = () => {
    if (busy || isSubmittingRef.current) return;
    setSelectedPlan(null);
    setError('');
    setConflict('');
  };

  const handleConfirm = async () => {
    if (!selectedPlan || busy || isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setBusy(true);
    setError('');
    setConflict('');

    if (selectedPlan.price === 0) {
      try {
        await activateFreePlan('OWNER', selectedPlan.id);
        await syncOwnerSubscription().catch(() => null);
        await refreshOwnerBadge(false);
        setSelectedPlan(null);
        toast.success(`${selectedPlan.name} activated`);
        router.push('/owner/dashboard');
      } catch (e) {
        isSubmittingRef.current = false;
        const msg = errorMessage(e, 'Could not activate the Free Plan.');
        setError(msg);
        toast.error('Free Plan unavailable', { description: msg });
        setBusy(false);
      }
      return;
    }

    let redirecting = false;
    try {
      await startCCAvenueCheckout({
        role: 'OWNER',
        kind: 'owner',
        planCode: selectedPlan.id,
        returnTo: '/owner/dashboard/payments?activated=1',
      });
      redirecting = true;
    } catch (e) {
      if (isOwnerPlanActiveConflict(e)) {
        setConflict(errorMessage(e, 'You already have an active Owner plan with posting credits remaining.'));
        await syncOwnerSubscription().catch(() => null);
        await refreshOwnerBadge(false);
      } else {
        const msg = errorMessage(e, e instanceof Error ? e.message : 'Could not start CCAvenue checkout.');
        setError(`Your plan was not activated. ${msg}`);
        toast.error('Could not start payment', { description: msg });
      }
    } finally {
      if (!redirecting) {
        isSubmittingRef.current = false;
        setBusy(false);
      }
    }
  };

  const modalPlan: ConfirmablePlan | null = selectedPlan
    ? {
        code: selectedPlan.id,
        name: selectedPlan.name,
        role: 'OWNER',
        description: selectedPlan.description ?? null,
        badge: selectedPlan.highlight ?? null,
        priceRupees: selectedPlan.price,
        mrpRupees: selectedPlan.mrp ?? null,
        isFree: selectedPlan.price === 0,
        billingCycleLabel: selectedPlan.billingCycle ?? null,
        durationLabel: selectedPlan.price === 0
          ? 'Lifetime (no expiry)'
          : selectedPlan.validityDays
          ? `${selectedPlan.validityDays} days`
          : 'Until deal closed',
        limitLabel:
          selectedPlan.listingLimit >= 999
            ? 'Unlimited property listings'
            : `Up to ${selectedPlan.listingLimit} property listing${selectedPlan.listingLimit === 1 ? '' : 's'}`,
        features: selectedPlan.features || [],
        recommended: Boolean(selectedPlan.popular),
      }
    : null;

  if (!ready) {
    return (
      <>
        <Header />
        <main className="min-h-[70vh] bg-slate-50 flex items-center justify-center px-4">
          <p className="text-sm text-slate-400">Loading Owner Plans...</p>
        </main>
        <Footer />
      </>
    );
  }

  return (
    <>
      <Header />
      <main className="min-h-screen bg-slate-50 py-8 sm:py-12 px-4 sm:px-6 lg:px-10">
        <div className="max-w-5xl mx-auto space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
                Choose Your Owner Plan
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-slate-500">
                Activate an Owner plan to list properties directly and receive verified buyer leads.
              </p>
            </div>

            {ownerBadge.state === 'loading' ? (
              <span
                data-testid="owner-payment-owner-status"
                className="inline-flex items-center rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-400"
              >
                Owner Plan: Loading…
              </span>
            ) : ownerBadge.state === 'error' ? (
              <span
                data-testid="owner-payment-owner-status"
                className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-semibold text-rose-700"
              >
                Owner Plan: Unavailable
              </span>
            ) : (
              <span
                data-testid="owner-payment-owner-status"
                className={`inline-flex items-center rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
                  ownerBadge.active
                    ? 'border-sky-200 bg-sky-50 text-slate-700'
                    : 'border-amber-200 bg-amber-50 text-amber-800'
                }`}
              >
                Owner Plan: {ownerBadge.label}
              </span>
            )}
            {!isReturningOwner && (
              <div className="flex items-center gap-3">
                <div className="hidden sm:flex items-center gap-2 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3.5 py-1.5 rounded-full">
                  <ShieldCheck size={15} className="text-emerald-600" />
                  <span>Verified Owner Onboarding</span>
                </div>
              </div>
            )}
          </div>

          {ownerUsage && ownerUsage.limit !== null && ownerUsage.remaining === 0 && (
            <p
              data-testid="owner-posts-exhausted-banner"
              className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900"
            >
              You have used all {ownerUsage.limit} property listings on your current allowance. Choose a paid Owner plan below to post more properties.
            </p>
          )}

          {plans.length === 0 ? (
            <div className="rounded-[24px] border border-slate-200 bg-white p-8 text-center text-sm text-slate-400">
              {catalog.failed ? (
                <span role="alert" data-testid="owner-plans-error" className="text-rose-600">
                  Could not load Owner plans.{' '}
                  <button type="button" onClick={catalog.reload} className="font-semibold text-[#087ed9] hover:underline cursor-pointer">
                    Retry
                  </button>
                </span>
              ) : catalog.plans ? (
                'No Owner plans are available right now.'
              ) : (
                'Loading plans...'
              )}
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {plans.map((plan) => {
                const isCurrent = Boolean(currentOwnerPlanCode && plan.id === currentOwnerPlanCode);
                const isFree = plan.price === 0;
                return (
                  <div
                    key={plan.id}
                    className={`relative rounded-[24px] border bg-white p-6 flex flex-col justify-between shadow-2xs transition ${
                      plan.popular
                        ? 'border-[#087ed9] ring-1 ring-[#087ed9]'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {plan.popular && (
                      <span className="absolute -top-3 left-6 rounded-full bg-[#087ed9] px-3 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">
                        Recommended
                      </span>
                    )}
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#087ed9]">
                          <Crown size={14} /> {plan.name}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {isCurrent && (
                            <span className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                              Active
                            </span>
                          )}
                          {plan.highlight && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-[10px] font-bold text-[#087ed9]">
                              <Sparkles size={10} /> {plan.highlight}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap items-baseline gap-2">
                        <p className="text-2xl font-extrabold text-slate-900">
                          {isFree ? 'Free' : `₹${plan.price.toLocaleString('en-IN')}`}
                          {plan.validityDays ? (
                            <span className="ml-1 text-xs font-medium text-slate-500">
                              / {plan.validityDays} days
                            </span>
                          ) : null}
                        </p>
                        {!isFree && plan.mrp && plan.mrp > plan.price && (
                          <span className="text-xs font-semibold text-slate-400 line-through">
                            ₹{plan.mrp.toLocaleString('en-IN')}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">{plan.priceSub1}</p>
                      <p className="mt-0.5 text-xs font-medium text-slate-600">{plan.priceSub2}</p>

                      <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-700">
                        {plan.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-2">
                            <Check size={14} className="mt-0.5 shrink-0 text-emerald-600" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      disabled={isCurrent}
                      onClick={() => openModal(plan)}
                      className={`mt-6 w-full h-11 rounded-xl text-sm font-bold transition ${
                        isCurrent
                          ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                          : 'bg-[#087ed9] hover:bg-[#0070c9] text-white cursor-pointer'
                      }`}
                    >
                      {isCurrent
                        ? 'Active'
                        : isFree
                        ? 'Activate Free Plan'
                        : 'Choose Plan'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex justify-center pt-2">
            <button
              type="button"
              data-testid="owner-skip-payment-btn"
              disabled={busy}
              onClick={() => router.push('/owner/dashboard')}
              className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-5 h-10 text-xs font-semibold text-slate-600 hover:text-slate-900 transition cursor-pointer disabled:opacity-50"
            >
              Skip for Now
            </button>
          </div>
        </div>
      </main>

      <PlanConfirmationModal
        open={Boolean(selectedPlan)}
        plan={modalPlan}
        busy={busy}
        error={error}
        conflict={conflict}
        conflictHref="/owner/dashboard/payments"
        conflictLinkLabel="View my current plan"
        gatewayUnavailableNotice={Boolean(
          selectedPlan && selectedPlan.price > 0 && paymentConfig && paymentConfig.provider === 'none',
        )}
        onConfirm={handleConfirm}
        onClose={closeModal}
      />

      <Footer />
    </>
  );
}
