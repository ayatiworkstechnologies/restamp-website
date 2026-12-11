"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from '@/lib/notify';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import DealerPinSelector from '@/components/dealer/DealerPinSelector';
import { fetchMe } from '@/lib/api/auth';
import { errorMessage as apiErrorMessage, isApiError } from '@/lib/api/client';
import {
  completeDealerPinActivation,
  getBrokerPricing,
  getPaymentConfig,
  startCCAvenueCheckout,
  type BrokerPinPricingItem,
  type DealerPinActivationResult,
  type PaymentConfigOut,
} from '@/lib/api/subscriptions';
import {
  fetchAgentLocationGroups,
  formatAreaPinLabel,
  isDealerPinGroupSelectable,
  MAX_DEALER_PINCODES,
  type AgentLocationGroup,
} from '@/lib/agentLocations';
import { syncDealerSubscription } from '@/lib/dealerPlan';
import { getProfile, type Profile } from '@/lib/profile';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Lock,
  MapPin,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';

type DurationDays = 30 | 60;

function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `dk_${crypto.randomUUID()}`;
  }
  return `dk_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function formatPaise(paise: number): string {
  const rupees = paise / 100;
  return `₹${rupees.toLocaleString('en-IN', {
    minimumFractionDigits: rupees % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function DealerPaymentPage() {
  const router = useRouter();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfigOut | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);

  // Backend Dealer PIN-code group catalogue (112 PIN groups; include_status=true)
  const [groups, setGroups] = useState<AgentLocationGroup[]>([]);
  const [groupsLoading, setGroupsLoading] = useState(true);
  const [groupsError, setGroupsError] = useState<string | null>(null);

  // Backend authoritative per-area pricing (GET /broker/pricing; Rs 200 / Rs 300 today)
  const [pricingItems, setPricingItems] = useState<BrokerPinPricingItem[]>([]);
  const [pricingLoading, setPricingLoading] = useState(true);
  const [pricingError, setPricingError] = useState<string | null>(null);

  // Selection state
  const [durationDays, setDurationDays] = useState<DurationDays>(30);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  // Payment execution & confirmation state
  const [paymentState, setPaymentState] = useState<'idle' | 'processing' | 'success'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [successResult, setSuccessResult] = useState<{
    result: DealerPinActivationResult;
    locations: string[];
  } | null>(null);

  const isSubmittingRef = useRef(false);
  const idempotencyKeyRef = useRef(createIdempotencyKey());

  const loadLocations = useCallback(async () => {
    setGroupsLoading(true);
    setGroupsError(null);
    try {
      const valid = await fetchAgentLocationGroups(true, true);
      setGroups(valid);
      // Drop any previously selected IDs that are no longer selectable
      const selectableSet = new Set(
        valid.filter(isDealerPinGroupSelectable).map((g) => g.id).filter((id): id is number => id != null),
      );
      // "Renew" links pass ?renew=<group ids>; preselect those still purchasable.
      const renew = typeof window !== 'undefined'
        ? (new URLSearchParams(window.location.search).get('renew') || '')
            .split(',')
            .map((x) => Number(x))
            .filter((x) => Number.isInteger(x) && selectableSet.has(x))
        : [];
      if (renew.length) setSelectedIds((prev) => Array.from(new Set([...prev, ...renew])));
      setSelectedIds((prev) => prev.filter((id) => selectableSet.has(id)));
      return valid;
    } catch (e) {
      setGroupsError(apiErrorMessage(e, 'Could not load available PIN-code groups. Please retry.'));
      return null;
    } finally {
      setGroupsLoading(false);
    }
  }, []);

  const loadPricing = useCallback(async () => {
    setPricingLoading(true);
    setPricingError(null);
    try {
      const res = await getBrokerPricing();
      const valid = (res?.items || []).filter(
        (i) =>
          (i.duration_days === 30 || i.duration_days === 60) &&
          i.is_active !== false &&
          typeof i.price_per_pin_paise === 'number' &&
          i.price_per_pin_paise > 0,
      );
      if (!valid.some((i) => i.duration_days === 30) || !valid.some((i) => i.duration_days === 60)) {
        setPricingItems([]);
        setPricingError('Dealer pricing is currently unavailable. Please retry.');
      } else {
        setPricingItems(valid);
      }
    } catch (e) {
      setPricingItems([]);
      setPricingError(apiErrorMessage(e, 'Could not load Dealer pricing. Please retry.'));
    } finally {
      setPricingLoading(false);
    }
  }, []);

  const loadPaymentConfig = useCallback(async () => {
    setConfigError(null);
    try {
      const cfg = await getPaymentConfig();
      setPaymentConfig(cfg);
    } catch (e) {
      setPaymentConfig(null);
      setConfigError(apiErrorMessage(e, 'Could not load payment gateway configuration.'));
    }
  }, []);

  useEffect(() => {
    const me = getProfile();
    if (!me) {
      router.replace('/login?role=dealer&next=/dealer/payment');
      return;
    }
    setProfile(me);
    void Promise.all([loadLocations(), loadPricing(), loadPaymentConfig()]);
  }, [router, loadLocations, loadPricing, loadPaymentConfig]);

  const price30 = useMemo(
    () => pricingItems.find((i) => i.duration_days === 30)?.price_per_pin_paise ?? null,
    [pricingItems],
  );
  const price60 = useMemo(
    () => pricingItems.find((i) => i.duration_days === 60)?.price_per_pin_paise ?? null,
    [pricingItems],
  );
  const activeUnitPricePaise = durationDays === 60 ? price60 : price30;
  const pricingReady = price30 != null && price60 != null && !pricingLoading && !pricingError;

  const selectedGroups = useMemo(() => {
    const byId = new Map(groups.filter((g) => g.id != null).map((g) => [g.id as number, g]));
    return selectedIds.map((id) => byId.get(id)).filter((g): g is AgentLocationGroup => Boolean(g));
  }, [groups, selectedIds]);

  const totalPaise = activeUnitPricePaise != null ? selectedIds.length * activeUnitPricePaise : null;

  const gatewayReady = Boolean(
    paymentConfig &&
      (paymentConfig.bypass_enabled === true ||
        (paymentConfig.provider === 'razorpay' && Boolean(paymentConfig.razorpay_key_id))),
  );

  const canPay =
    paymentState === 'idle' &&
    pricingReady &&
    gatewayReady &&
    selectedIds.length > 0 &&
    !groupsLoading;

  const handleToggleGroup = (groupId: number) => {
    setErrorMessage('');
    const grp = groups.find((g) => g.id === groupId);
    if (!grp || !isDealerPinGroupSelectable(grp)) return;
    setSelectedIds((prev) => {
      let next = prev;
      if (prev.includes(groupId)) {
        next = prev.filter((id) => id !== groupId);
      } else if (prev.length < MAX_DEALER_PINCODES) {
        next = [...prev, groupId];
      }
      if (next !== prev) idempotencyKeyRef.current = createIdempotencyKey();
      return next;
    });
  };

  const handleSelectDuration = (next: DurationDays) => {
    if (next !== durationDays) {
      setDurationDays(next);
      setErrorMessage('');
      idempotencyKeyRef.current = createIdempotencyKey();
    }
  };

  const handleProcessPayment = async () => {
    if (isSubmittingRef.current || paymentState !== 'idle') return;
    if (!pricingReady) {
      setErrorMessage('Authoritative Dealer pricing is unavailable right now. Please retry.');
      return;
    }
    if (selectedIds.length === 0) {
      setErrorMessage('Please select at least one PIN-code group to continue.');
      return;
    }
    if (!gatewayReady) {
      setErrorMessage('Online payment is unavailable right now. You can skip for now and continue to your dashboard.');
      return;
    }

    isSubmittingRef.current = true;
    setErrorMessage('');
    setPaymentState('processing');

    try {
      // Revalidate selected PIN group availability against the backend before checkout
      const validLatest = await fetchAgentLocationGroups(true, true);
      setGroups(validLatest);
      const selectableIds = new Set(
        validLatest.filter(isDealerPinGroupSelectable).map((g) => g.id).filter((id): id is number => id != null),
      );
      const blockedSelected = selectedIds.filter((id) => !selectableIds.has(id));
      if (blockedSelected.length > 0) {
        const nextSelected = selectedIds.filter((id) => selectableIds.has(id));
        setSelectedIds(nextSelected);
        setPaymentState('idle');
        setErrorMessage(
          'One or more selected PIN-code groups are already active or no longer available. Selection has been updated; please review before paying.',
        );
        return;
      }

      const labelsSnapshot = selectedGroups.map((g) => formatAreaPinLabel(g));

      const result = await completeDealerPinActivation({
        durationDays,
        groupIds: selectedIds,
        idempotencyKey: idempotencyKeyRef.current,
        prefill: {
          name: profile?.name || undefined,
          email: profile?.email || undefined,
          contact: profile?.mobile || undefined,
        },
      });

      // Refresh authoritative backend plan, purchased locations, and auth/me
      await Promise.all([syncDealerSubscription(), fetchMe().catch(() => null)]);
      idempotencyKeyRef.current = createIdempotencyKey();
      setSuccessResult({ result, locations: labelsSnapshot });
      setPaymentState('success');
    } catch (err: unknown) {
      setPaymentState('idle');
      const code = (err as { code?: string })?.code;
      if (code === 'PAYMENT_CANCELLED') {
        setErrorMessage('Payment was cancelled. No amount was charged.');
      } else if (isApiError(err) && err.status === 409) {
        setErrorMessage(
          apiErrorMessage(
            err,
            'One or more selected locations already have an active subscription on your account.',
          ),
        );
        void loadLocations();
      } else if (isApiError(err) && (err.status === 401 || err.status === 403)) {
        setErrorMessage(apiErrorMessage(err, 'Please sign in as a Dealer to complete activation.'));
      } else if (isApiError(err) && err.status === 429) {
        setErrorMessage('Too many payment requests. Please wait a moment and try again.');
      } else {
        setErrorMessage(
          apiErrorMessage(err, err instanceof Error ? err.message : 'Could not complete activation. Please try again.'),
        );
      }
    } finally {
      isSubmittingRef.current = false;
    }
  };

  const canPayCCAvenue =
    paymentState === 'idle' &&
    pricingReady &&
    selectedIds.length > 0 &&
    !groupsLoading;

  const handleCCAvenuePay = async () => {
    if (isSubmittingRef.current || paymentState !== 'idle') return;
    if (!pricingReady) {
      setErrorMessage('Authoritative Dealer pricing is unavailable right now. Please retry.');
      return;
    }
    if (selectedIds.length === 0) {
      setErrorMessage('Please select at least one PIN-code group to continue.');
      return;
    }

    isSubmittingRef.current = true;
    setErrorMessage('');
    setPaymentState('processing');

    try {
      const validLatest = await fetchAgentLocationGroups(true, true);
      setGroups(validLatest);
      const selectableIds = new Set(
        validLatest.filter(isDealerPinGroupSelectable).map((g) => g.id).filter((id): id is number => id != null),
      );
      const blockedSelected = selectedIds.filter((id) => !selectableIds.has(id));
      if (blockedSelected.length > 0) {
        setSelectedIds(selectedIds.filter((id) => selectableIds.has(id)));
        setPaymentState('idle');
        isSubmittingRef.current = false;
        setErrorMessage(
          'One or more selected PIN-code groups are already active or no longer available. Selection has been updated; please review before paying.',
        );
        return;
      }

      const code = durationDays === 60 ? 'RESTAMP_AGENT_PIN_60' : 'RESTAMP_AGENT_PIN_30';
      await startCCAvenueCheckout({
        role: 'BROKER',
        kind: 'agent',
        planCode: code,
        duration_days: durationDays,
        group_ids: selectedIds,
        returnTo: '/dealer/dashboard',
      });
    } catch (err: unknown) {
      setPaymentState('idle');
      isSubmittingRef.current = false;
      toast.error('Could not start payment', {
        description: apiErrorMessage(err, err instanceof Error ? err.message : 'Please try again.'),
      });
      if (isApiError(err) && err.status === 409) {
        setErrorMessage(
          apiErrorMessage(
            err,
            'One or more selected locations already have an active subscription on your account.',
          ),
        );
        void loadLocations();
      } else if (isApiError(err) && (err.status === 401 || err.status === 403)) {
        setErrorMessage(apiErrorMessage(err, 'Please sign in as a Dealer to complete activation.'));
      } else if (isApiError(err) && err.status === 429) {
        setErrorMessage('Too many payment requests. Please wait a moment and try again.');
      } else {
        setErrorMessage(
          apiErrorMessage(err, err instanceof Error ? err.message : 'Could not start CCAvenue checkout. Please try again.'),
        );
      }
    }
  };

  return (
    <>
      <Header />
      <main className="min-h-screen bg-slate-50/80 py-8 sm:py-12 md:py-14 text-slate-900">
        <div className="container-site max-w-6xl mx-auto space-y-8">
          {/* Step Progress Bar */}
          <div className="no-scrollbar -mx-6 flex items-center gap-2 overflow-x-auto whitespace-nowrap px-6 text-xs font-bold text-slate-400 sm:mx-0 sm:flex-wrap sm:justify-center sm:gap-4 sm:overflow-visible sm:px-0 [&>*]:shrink-0">
            <span className="flex items-center gap-1.5 text-emerald-600">
              <CheckCircle2 size={16} className="text-emerald-500" />
              <span>1. Dealer Verification</span>
            </span>
            <span className="text-slate-300">&rarr;</span>
            <span
              className={`flex items-center gap-1.5 ${
                paymentState === 'success'
                  ? 'text-emerald-600'
                  : 'text-[#087ed9] bg-sky-50 px-3 py-1 rounded-full border border-sky-200'
              }`}
            >
              {paymentState === 'success' ? (
                <CheckCircle2 size={16} className="text-emerald-500" />
              ) : (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#087ed9] text-white text-[11px]">
                  2
                </span>
              )}
              <span>2. Select Locations &amp; Pay</span>
            </span>
            <span className="text-slate-300">&rarr;</span>
            <span
              className={`flex items-center gap-1.5 ${
                paymentState === 'success'
                  ? 'text-[#087ed9] bg-sky-50 px-3 py-1 rounded-full border border-sky-200'
                  : 'text-slate-400'
              }`}
            >
              <span
                className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${
                  paymentState === 'success' ? 'bg-[#087ed9] text-white' : 'bg-slate-200 text-slate-600'
                }`}
              >
                3
              </span>
              <span>3. Dealer Portal</span>
            </span>
          </div>

          {/* Heading */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <Link
                href="/login?mode=select-role"
                data-testid="dealer-payment-back-btn"
                className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-[#087ed9] transition mb-2"
              >
                <ArrowLeft size={14} /> Back to Role Selection
              </Link>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
                Activate Dealer Area Coverage
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                Choose your areas and subscription duration{profile?.name ? ` for ${profile.name}` : ''}.
              </p>
            </div>

            {paymentState !== 'success' && (
              <div className="flex flex-wrap items-center gap-3 self-start sm:self-auto">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3.5 py-1.5 rounded-full">
                  <ShieldCheck size={16} className="text-emerald-600" />
                  <span>Backend-Verified Activation</span>
                </div>
                <button
                  type="button"
                  data-testid="dealer-payment-skip-btn"
                  onClick={() => router.push('/dealer/dashboard')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 h-9 text-xs font-bold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                >
                  Skip for now <ArrowRight size={14} />
                </button>
              </div>
            )}
          </div>

          {/* SUCCESS CONFIRMATION STATE */}
          {paymentState === 'success' && successResult ? (
            <section
              data-testid="dealer-payment-success"
              className="mx-auto max-w-2xl rounded-[32px] border border-emerald-200 bg-white p-8 shadow-sm text-center space-y-5"
            >
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <CheckCircle2 size={36} />
              </div>
              <div>
                <h2 className="text-2xl font-extrabold text-slate-900">
                  Dealer Locations Activated
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Your {successResult.result.durationDays}-day subscription for {successResult.locations.length}{' '}
                  {successResult.locations.length === 1 ? 'area' : 'areas'} is now active.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4 text-left text-xs space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">Amount</span>
                  <span className="font-bold text-slate-900">
                    {formatPaise(successResult.result.amountPaise)}
                  </span>
                </div>
                {successResult.result.transactionId && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Transaction ID</span>
                    <span className="font-mono font-semibold text-slate-800">
                      {successResult.result.transactionId}
                    </span>
                  </div>
                )}
                <div className="pt-2 border-t border-slate-200">
                  <p className="font-bold text-slate-700 mb-1.5">Activated Locations</p>
                  <div className="flex flex-wrap gap-1.5">
                    {successResult.locations.map((loc) => (
                      <span
                        key={loc}
                        className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                      >
                        <MapPin size={11} className="text-[#087ed9]" />
                        {loc}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <button
                type="button"
                data-testid="dealer-success-dashboard-btn"
                onClick={() => router.push('/dealer/dashboard')}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl bg-[#087ed9] px-6 text-sm font-extrabold text-white hover:bg-sky-600 transition cursor-pointer"
              >
                Go to Dealer Dashboard <ArrowRight size={16} />
              </button>
            </section>
          ) : (
            /* MAIN SELECTION & CHECKOUT GRID */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* LEFT 7 COLS: DURATION + PIN PICKER */}
              <div className="lg:col-span-7 bg-white rounded-[32px] p-6 sm:p-8 border border-slate-200 shadow-sm space-y-6">
                {/* Duration Selector */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                      Choose Subscription Duration
                    </h2>
                    {pricingError && (
                      <button
                        type="button"
                        onClick={() => void loadPricing()}
                        data-testid="dealer-pricing-retry-btn"
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#087ed9] hover:underline cursor-pointer"
                      >
                        <RefreshCw size={12} /> Retry pricing
                      </button>
                    )}
                  </div>

                  {pricingError && (
                    <div
                      data-testid="dealer-pricing-error"
                      className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700"
                    >
                      {pricingError}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    {([30, 60] as const).map((days) => {
                      const paise = days === 30 ? price30 : price60;
                      const selected = durationDays === days;
                      return (
                        <button
                          key={days}
                          type="button"
                          onClick={() => handleSelectDuration(days)}
                          data-testid={`dealer-duration-${days}`}
                          className={`rounded-2xl border p-4 text-left transition cursor-pointer ${
                            selected
                              ? 'border-[#087ed9] bg-sky-50/70 ring-1 ring-[#087ed9]'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                            {days} Days
                          </p>
                          <p className="mt-1 text-xl font-black text-slate-900">
                            {pricingLoading ? '…' : paise != null ? formatPaise(paise) : 'Unavailable'}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500">per PIN group</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-6">
                  <DealerPinSelector
                    groups={groups}
                    loading={groupsLoading}
                    error={groupsError}
                    onRetry={() => void loadLocations()}
                    selectedIds={selectedIds}
                    onToggle={handleToggleGroup}
                    unitPricePaise={activeUnitPricePaise}
                  />
                </div>
              </div>

              {/* RIGHT 5 COLS: PURCHASE SUMMARY & PAYMENT */}
              <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-24">
                <div className="bg-white rounded-[32px] p-6 sm:p-7 border border-slate-200 shadow-sm space-y-5">
                  <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                    <h3 className="text-base font-extrabold text-slate-900 tracking-tight">
                      Purchase Summary
                    </h3>
                    <span className="text-xs font-bold text-[#087ed9] bg-sky-50 px-2.5 py-0.5 rounded-full">
                      {durationDays} Days
                    </span>
                  </div>

                  {/* Selected PIN groups */}
                  <div>
                    <p className="text-xs font-bold text-slate-700 mb-2" data-testid="summary-selected-count">
                      Selected PIN Groups ({selectedGroups.length})
                    </p>
                    {selectedGroups.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-3 py-4 text-center text-xs text-slate-500">
                        Select one or more PIN-code groups to continue.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto pr-1" data-testid="summary-selected-list">
                        {selectedGroups.map((g) => (
                          <span
                            key={g.id ?? g.pincode}
                            className="inline-flex items-center gap-1.5 text-[11px] font-semibold bg-sky-50 text-slate-800 border border-sky-100 px-2.5 py-1 rounded-lg"
                          >
                            <MapPin size={11} className="text-[#087ed9] shrink-0" />
                            <span>
                              PIN {g.pincode} · {g.primary_name}
                            </span>
                            <button
                              type="button"
                              onClick={() => g.id != null && handleToggleGroup(g.id)}
                              aria-label={`Remove PIN ${g.pincode}`}
                              data-testid={`remove-selected-pin-${g.pincode}`}
                              className="rounded p-0.5 text-slate-400 hover:bg-sky-100 hover:text-slate-700 cursor-pointer"
                            >
                              <X size={11} />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Price Breakdown */}
                  <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
                    <div className="flex justify-between text-slate-600">
                      <span>Duration</span>
                      <span className="font-semibold text-slate-900">{durationDays} Days</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Price per PIN</span>
                      <span className="font-semibold text-slate-900" data-testid="summary-unit-price">
                        {activeUnitPricePaise != null ? formatPaise(activeUnitPricePaise) : 'Unavailable'}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>PIN groups selected</span>
                      <span className="font-semibold text-slate-900">{selectedGroups.length}</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Taxes (GST)</span>
                      <span className="font-semibold text-slate-700">Included</span>
                    </div>
                    <div className="pt-2 border-t border-slate-200 flex justify-between text-sm sm:text-base font-black text-slate-900">
                      <span>Total Payable</span>
                      <span className="text-[#087ed9]" data-testid="summary-total-price">
                        {totalPaise != null ? formatPaise(totalPaise) : '—'}
                      </span>
                    </div>
                  </div>

                  {/* Payment Config Status */}
                  {paymentConfig?.provider === 'razorpay' && !paymentConfig.bypass_enabled ? (
                    <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-3.5 text-xs text-slate-700 space-y-1">
                      <p className="font-bold text-slate-900">Razorpay Secure Checkout</p>
                      <p className="leading-relaxed">
                        Supports UPI, Cards, and Net Banking. Your locations activate only after server verification.
                      </p>
                    </div>
                  ) : paymentConfig?.bypass_enabled ? (
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-900 space-y-1">
                      <p className="font-bold">Environment Payment Bypass Active</p>
                      <p className="leading-relaxed">
                        Activates your selected areas directly via backend bypass in this environment.
                      </p>
                    </div>
                  ) : configError || (paymentConfig && !paymentConfig.bypass_enabled && paymentConfig.provider === 'none') ? (
                    <div
                      data-testid="dealer-payment-unavailable"
                      className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-800 space-y-1"
                    >
                      <p className="font-bold">Online Payment Unavailable</p>
                      <p className="leading-relaxed">
                        {configError ||
                          'No payment gateway or bypass is active on this environment. You can skip for now and explore your Dealer Console.'}
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
                      Checking payment gateway configuration…
                    </div>
                  )}

                  {/* Errors */}
                  {errorMessage && (
                    <div
                      role="alert"
                      className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-2.5 text-xs font-semibold text-rose-800"
                    >
                      <AlertTriangle size={16} className="text-rose-600 shrink-0 mt-0.5" />
                      <span>{errorMessage}</span>
                    </div>
                  )}

                  {/* Submit Button */}
                  <button
                    type="button"
                    data-testid="dealer-payment-submit-btn"
                    onClick={handleProcessPayment}
                    disabled={!canPay}
                    className="w-full h-11 rounded-2xl bg-[#087ed9] hover:bg-sky-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-extrabold text-sm transition shadow-lg hover:shadow-sky-500/25 active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {paymentState === 'processing' ? (
                      <div className="flex items-center gap-2">
                        <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Confirming with Backend...</span>
                      </div>
                    ) : (
                      <>
                        <Lock size={16} />
                        <span>
                          {paymentConfig?.bypass_enabled
                            ? 'Activate Locations & Continue'
                            : paymentConfig?.provider === 'razorpay'
                            ? 'Proceed to Pay'
                            : 'Payment Unavailable'}
                        </span>
                      </>
                    )}
                  </button>

                  {!paymentConfig?.bypass_enabled && (
                    <button
                      type="button"
                      data-testid="dealer-ccavenue-pay-btn"
                      onClick={handleCCAvenuePay}
                      disabled={!canPayCCAvenue}
                      className="w-full h-11 rounded-2xl border border-[#087ed9] bg-sky-50 hover:bg-sky-100 disabled:opacity-50 disabled:cursor-not-allowed text-[#087ed9] font-extrabold text-sm transition flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Lock size={15} />
                      <span>{paymentState === 'processing' ? 'Redirecting…' : 'Pay with CCAvenue'}</span>
                    </button>
                  )}

                  <p className="text-[11px] text-center text-slate-400">
                    Authoritative pricing and subscription activation are verified strictly by the Restamp backend.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
