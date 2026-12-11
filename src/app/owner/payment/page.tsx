"use client";

import { useEffect, useRef, useState } from 'react';
import { toast } from '@/lib/notify';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { getSession } from '@/lib/api/session';
import { fetchMe } from '@/lib/api/auth';
import {
  getMySubscriptions,
  getPaymentConfig,
  isOwnerPlanActiveConflict,
  startCCAvenueCheckout,
  type PaymentConfigOut,
} from '@/lib/api/subscriptions';
import { errorMessage } from '@/lib/api/client';
import { activateOwnerPlan, syncOwnerSubscription, useBackendOwnerPlans, type OwnerPlan } from '@/lib/ownerPlan';
import { ArrowRight, Check, Crown, ShieldCheck, Sparkles } from 'lucide-react';

export default function OwnerPaymentPage() {
  const router = useRouter();
  // Purchasable plans come only from the backend catalogue (no local fallback).
  const catalog = useBackendOwnerPlans();
  const plans = catalog.plans ?? [];
  const [selectedId, setSelectedId] = useState<string>('');
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfigOut | null>(null);
  const [busy, setBusy] = useState(false);
  const isSubmittingRef = useRef(false);
  const [error, setError] = useState('');
  // 409 OWNER_PLAN_ACTIVE_WITH_CREDITS: the backend refused a second purchase.
  const [conflict, setConflict] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const session = getSession();
    if (!session) {
      router.replace('/login?role=owner&next=/owner/payment');
      return;
    }

    let cancelled = false;
    Promise.all([
      fetchMe().catch(() => null),
      syncOwnerSubscription().catch(() => null),
      getPaymentConfig().catch(() => null),
    ]).then(([me, _sub, cfg]) => {
      if (cancelled) return;
      if (me && !me.profile_completed) {
        router.replace('/login');
        return;
      }
      setPaymentConfig(cfg);
      setReady(true);
    });

    return () => {
      cancelled = true;
    };
  }, [router]);

  useEffect(() => {
    if (!selectedId && plans.length > 0) {
      const preferred = plans.find((p) => p.highlight) ?? plans[0];
      setSelectedId(preferred.id);
    }
  }, [plans, selectedId]);

  const selectedPlan: OwnerPlan | undefined =
    plans.find((p) => p.id === selectedId) ?? plans.find((p) => p.highlight) ?? plans[0];

  const handleActivate = async () => {
    if (!selectedPlan || busy || isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setBusy(true);
    setError('');
    try {
      setConflict('');
      // Resolves only after server-side activation/verification AND a fresh
      // GET /subscriptions/me confirming the plan (see activateOwnerPlan).
      await activateOwnerPlan(selectedPlan);
      router.push('/owner/dashboard/payments?activated=1');
    } catch (e) {
      if (isOwnerPlanActiveConflict(e)) {
        // Not a payment and not a success: explain, then re-read the current plan.
        setConflict(errorMessage(e, 'You already have an active Owner plan with posting credits remaining.'));
        await Promise.all([syncOwnerSubscription().catch(() => null), getMySubscriptions().catch(() => null)]);
        return;
      }
      setError(
        `Your plan was not activated. ${errorMessage(e, e instanceof Error ? e.message : 'Could not complete plan activation.')}`,
      );
    } finally {
      isSubmittingRef.current = false;
      setBusy(false);
    }
  };

  const handleCCAvenuePay = async () => {
    if (!selectedPlan || busy || isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setBusy(true);
    setError('');
    setConflict('');
    try {
      await startCCAvenueCheckout({
        role: 'OWNER',
        kind: 'owner',
        planCode: selectedPlan.id,
        returnTo: '/owner/dashboard/payments?activated=1',
      });
    } catch (e) {
      isSubmittingRef.current = false;
      if (isOwnerPlanActiveConflict(e)) {
        setConflict(errorMessage(e, 'You already have an active Owner plan with posting credits remaining.'));
        await Promise.all([syncOwnerSubscription().catch(() => null), getMySubscriptions().catch(() => null)]);
        setBusy(false);
        return;
      }
      const msg = errorMessage(e, e instanceof Error ? e.message : 'Could not start CCAvenue checkout.');
      setError(`Your plan was not activated. ${msg}`);
      toast.error('Could not start payment', { description: msg });
      setBusy(false);
    }
  };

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
                Activate an Owner plan to list properties directly and receive verified buyer leads, or skip to explore your dashboard first.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <div className="hidden sm:flex items-center gap-2 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3.5 py-1.5 rounded-full">
                <ShieldCheck size={15} className="text-emerald-600" />
                <span>Verified Owner Onboarding</span>
              </div>
              <button
                type="button"
                data-testid="owner-payment-skip-btn"
                onClick={() => router.push('/owner/dashboard')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 h-10 text-xs font-bold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                Skip for now <ArrowRight size={14} />
              </button>
            </div>
          </div>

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
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-8 grid gap-4 sm:grid-cols-2">
                {plans.map((plan) => {
                  const active = selectedPlan?.id === plan.id;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(plan.id);
                        if (error) setError('');
                      }}
                      className={`text-left rounded-[24px] border p-6 transition cursor-pointer flex flex-col justify-between ${
                        active
                          ? 'border-[#087ed9] bg-white ring-2 ring-[#087ed9]/20 shadow-md'
                          : 'border-slate-200 bg-white hover:border-slate-300 shadow-2xs'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#087ed9]">
                            <Crown size={14} /> {plan.name}
                          </span>
                          {plan.highlight && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-[10px] font-bold text-[#087ed9]">
                              <Sparkles size={10} /> {plan.highlight}
                            </span>
                          )}
                        </div>
                        <p className="mt-3 text-2xl font-extrabold text-slate-900">
                          {plan.price === 0 ? 'Free' : `₹${plan.price.toLocaleString('en-IN')}`}
                          {plan.validityDays ? (
                            <span className="ml-1 text-xs font-medium text-slate-500">
                              / {plan.validityDays} days
                            </span>
                          ) : null}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">{plan.priceSub1}</p>

                        <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-700">
                          {plan.features.map((feat) => (
                            <li key={feat} className="flex items-start gap-2">
                              <Check size={14} className="mt-0.5 shrink-0 text-emerald-600" />
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="lg:col-span-4 rounded-[24px] border border-slate-200 bg-white p-6 shadow-sm space-y-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Summary</p>
                  <h2 className="mt-1 text-lg font-extrabold text-slate-900">
                    {selectedPlan?.name || 'Owner Plan'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {selectedPlan?.listingLimit && selectedPlan.listingLimit >= 999
                      ? 'Unlimited property listings'
                      : `Up to ${selectedPlan?.listingLimit ?? 1} property listings`}
                  </p>
                </div>

                <div className="border-t border-slate-100 pt-4 space-y-2 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Plan Amount</span>
                    <span className="font-semibold text-slate-900">
                      ₹{(selectedPlan?.price ?? 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm font-black text-slate-900 pt-2 border-t border-slate-100">
                    <span>Total Payable</span>
                    <span className="text-[#087ed9]">
                      ₹{(selectedPlan?.price ?? 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                {conflict && (
                  <div role="alert" data-testid="owner-plan-conflict" className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs font-medium text-amber-800">
                    <p>{conflict}</p>
                    <Link href="/owner/dashboard/payments" className="mt-1.5 inline-block font-bold text-[#087ed9] hover:underline">
                      View my current plan
                    </Link>
                  </div>
                )}

                {error && (
                  <p data-testid="owner-plan-error" role="alert" className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-medium text-rose-700">
                    {error}
                  </p>
                )}

                {paymentConfig && !paymentConfig.bypass_enabled && paymentConfig.provider === 'none' && (
                  <p className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
                    Online payment checkout is not active on this environment yet. You can skip for now and activate anytime from Owner Dashboard.
                  </p>
                )}

                <button
                  type="button"
                  disabled={busy || !selectedPlan}
                  onClick={handleActivate}
                  className="w-full h-11 rounded-xl bg-[#087ed9] hover:bg-[#0070c9] text-sm font-semibold text-white transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <span>
                    {busy
                      ? 'Processing…'
                      : paymentConfig?.bypass_enabled
                      ? 'Activate Plan & Continue'
                      : 'Proceed to Pay'}
                  </span>
                  <ArrowRight size={16} />
                </button>

                {!paymentConfig?.bypass_enabled && (
                  <button
                    type="button"
                    data-testid="owner-ccavenue-pay-btn"
                    disabled={busy || !selectedPlan}
                    onClick={handleCCAvenuePay}
                    className="w-full h-11 rounded-xl border border-[#087ed9] bg-sky-50 hover:bg-sky-100 text-sm font-semibold text-[#087ed9] transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <span>{busy ? 'Redirecting…' : 'Pay with CCAvenue'}</span>
                    <ArrowRight size={16} />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => router.push('/owner/dashboard')}
                  className="w-full h-10 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
                >
                  Skip for now &amp; open Dashboard
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
