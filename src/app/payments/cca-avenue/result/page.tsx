'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { DEALER_ENABLED } from '@/lib/features';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, ArrowRight, CheckCircle2, Clock, Loader2, RefreshCw, XCircle } from 'lucide-react';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { getSession } from '@/lib/api/session';
import { fetchMe } from '@/lib/api/auth';
import { errorMessage, isApiError } from '@/lib/api/client';
import {
  clearCCAvenuePending,
  getCCAvenuePaymentStatus,
  getMySubscriptions,
  loadCCAvenuePending,
  type CCAvenuePendingCheckout,
  type CCAvenueStatusOut,
} from '@/lib/api/subscriptions';
import { invoiceUrlForPayment } from '@/components/subscriptions/PaymentHistorySection';
import { syncOwnerSubscription } from '@/lib/ownerPlan';
import { syncDealerSubscription } from '@/lib/dealerPlan';
import { nextCCAvenuePollDelayMs } from '@/lib/ccavenuePoll';

function inferPurchasedRole(
  pending: CCAvenuePendingCheckout | null,
  result: CCAvenueStatusOut | null,
): 'OWNER' | 'BROKER' | 'BUYER' {
  const planCode = String(result?.plan_code || pending?.plan_code || '').toUpperCase();
  if (planCode.startsWith('RESTAMP_AGENT') || planCode.includes('AGENT_PIN')) return 'BROKER';
  if (planCode.startsWith('RESTAMP_OWNER')) return 'OWNER';
  if (planCode.startsWith('RESTAMP_BUYER') || planCode.startsWith('BUYER')) return 'BUYER';
  if (pending?.role === 'OWNER' || pending?.role === 'BROKER' || pending?.role === 'BUYER') {
    return pending.role;
  }
  return 'BUYER';
}

function formatPaise(paise: number): string {
  const rupees = paise / 100;
  return `₹${rupees.toLocaleString('en-IN', {
    minimumFractionDigits: rupees % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function CCAvenueResultContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const refParam = searchParams.get('ref')?.trim() || '';
  const orderIdParam = searchParams.get('order_id')?.trim() || '';
  // Set by the backend only when the return could not be tied to a payment.
  const returnErrorParam = searchParams.get('result') === 'error';

  const [pending, setPending] = useState<CCAvenuePendingCheckout | null>(null);
  const [loading, setLoading] = useState(true);
  const [rechecking, setRechecking] = useState(false);
  const [result, setResult] = useState<CCAvenueStatusOut | null>(null);
  const [errorText, setErrorText] = useState('');
  const [expiredNoOrder, setExpiredNoOrder] = useState(false);
  // Automatic re-checks while the backend still reports INITIATED.
  const [polling, setPolling] = useState(false);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollAttemptRef = useRef(0);
  const fetchStatusRef = useRef<((isManual?: boolean, fromPoll?: boolean) => Promise<void>) | null>(null);

  const clearPollTimer = useCallback(() => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const syncRoleState = useCallback(async (roleHint?: string | null) => {
    if (roleHint === 'OWNER') {
      await syncOwnerSubscription().catch(() => null);
    } else if (roleHint === 'BROKER') {
      await syncDealerSubscription().catch(() => null);
    } else if (roleHint === 'BUYER') {
      await getMySubscriptions().catch(() => null);
    } else {
      await Promise.all([
        syncOwnerSubscription().catch(() => null),
        syncDealerSubscription().catch(() => null),
        getMySubscriptions().catch(() => null),
      ]);
    }
  }, []);

  const fetchStatus = useCallback(
    async (isManual = false, fromPoll = false) => {
      clearPollTimer();
      if (!fromPoll) pollAttemptRef.current = 0;
      const session = getSession();
      if (!session) {
        const nextPath =
          typeof window !== 'undefined'
            ? `${window.location.pathname}${window.location.search}`
            : '/payments/cca-avenue/result';
        router.replace(`/login?next=${encodeURIComponent(nextPath)}`);
        return;
      }

      const stored = loadCCAvenuePending();
      setPending(stored);
      const fallbackOrderId = orderIdParam || stored?.order_id || '';

      if (!refParam && !fallbackOrderId) {
        setLoading(false);
        setErrorText(
          returnErrorParam
            ? 'We could not match the payment gateway response to your order. If money was debited, your plan will activate automatically once the payment is confirmed. Please check your payment history.'
            : '',
        );
        return;
      }

      if (isManual) setRechecking(true);
      else if (!fromPoll) setLoading(true);
      setErrorText('');
      setExpiredNoOrder(false);

      try {
        let data: CCAvenueStatusOut;
        if (refParam) {
          try {
            data = await getCCAvenuePaymentStatus({ ref: refParam });
          } catch (err) {
            if (isApiError(err) && err.status === 400 && fallbackOrderId) {
              data = await getCCAvenuePaymentStatus({ order_id: fallbackOrderId });
            } else {
              throw err;
            }
          }
        } else {
          data = await getCCAvenuePaymentStatus({ order_id: fallbackOrderId });
        }

        setResult(data);
        if (data.status === 'SUCCESS') {
          const purchasedRole = inferPurchasedRole(stored, data);
          await fetchMe().catch(() => null);
          await syncRoleState(purchasedRole);
          clearCCAvenuePending();
        } else if (data.status === 'FAILED') {
          clearCCAvenuePending();
        }
        if (data.status === 'INITIATED') {
          // Each status call re-checks CCAvenue server-to-server; back off up to ~1 min.
          const delay = nextCCAvenuePollDelayMs(pollAttemptRef.current);
          if (delay != null) {
            pollAttemptRef.current += 1;
            setPolling(true);
            pollTimerRef.current = setTimeout(() => {
              pollTimerRef.current = null;
              void fetchStatusRef.current?.(false, true);
            }, delay);
          } else {
            setPolling(false);
          }
        } else {
          setPolling(false);
        }
      } catch (err) {
        setPolling(false);
        if (isApiError(err) && err.status === 400) {
          setExpiredNoOrder(true);
          setErrorText('Your payment confirmation link has expired. Please check your payment history or re-open your plan page.');
        } else if (isApiError(err) && err.status === 404) {
          setErrorText('No matching payment record was found for your signed-in account.');
        } else {
          setErrorText(errorMessage(err, 'Could not verify payment status right now. Please try refreshing.'));
        }
      } finally {
        setLoading(false);
        setRechecking(false);
      }
    },
    [clearPollTimer, orderIdParam, refParam, returnErrorParam, router, syncRoleState],
  );
  fetchStatusRef.current = fetchStatus;

  useEffect(() => clearPollTimer, [clearPollTimer]);

  useEffect(() => {
    void fetchStatus(false);
  }, [fetchStatus]);

  const purchasedRole = inferPurchasedRole(pending, result);

  const continueHref =
    purchasedRole === 'OWNER'
      ? pending?.return_to?.startsWith('/owner/dashboard')
        ? pending.return_to
        : '/owner/dashboard'
      : purchasedRole === 'BROKER'
      ? '/dealer/dashboard'
      : '/';

  const retryHref =
    purchasedRole === 'OWNER'
      ? '/owner/payment'
      : purchasedRole === 'BROKER'
      ? '/dealer/payment'
      : '/plans';

  const historyHref =
    purchasedRole === 'OWNER'
      ? '/owner/dashboard/payments'
      : purchasedRole === 'BROKER'
      ? '/dealer/dashboard/payments'
      : '/plans';

  return (
    <main className="min-h-[75vh] bg-slate-50 py-12 px-4 sm:px-6">
      <div className="max-w-xl mx-auto">
        <div className="rounded-[28px] border border-slate-200 bg-white p-7 sm:p-9 shadow-sm space-y-6">
          {loading ? (
            <div className="py-8 text-center space-y-3" data-testid="ccav-result-loading">
              <Loader2 size={36} className="mx-auto animate-spin text-[#087ed9]" />
              <h1 className="text-xl font-extrabold text-slate-900">Confirming Your Payment</h1>
              <p className="text-sm text-slate-500">
                Verifying transaction status directly with our payment server…
              </p>
            </div>
          ) : result?.status === 'SUCCESS' ? (
            <div className="space-y-5" data-testid="ccav-result-success">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                  <CheckCircle2 size={28} />
                </div>
                <div>
                  <h1 className="text-xl font-extrabold text-slate-900">Payment Confirmed</h1>
                  <p className="text-xs text-slate-500">
                    Your plan is now active on your account.
                  </p>
                </div>
              </div>

              <dl className="rounded-2xl border border-slate-100 bg-slate-50 p-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Order ID</dt>
                  <dd className="font-mono font-semibold text-slate-900">{result.order_id}</dd>
                </div>
                {result.transaction_id && (
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Tracking ID</dt>
                    <dd className="font-mono font-semibold text-slate-900">{result.transaction_id}</dd>
                  </div>
                )}
                <div className="flex justify-between">
                  <dt className="text-slate-500">Amount Paid</dt>
                  <dd className="font-bold text-slate-900">{formatPaise(result.amount_paise)}</dd>
                </div>
                {(result.plan_code || pending?.plan_name) && (
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Plan</dt>
                    <dd className="font-semibold text-slate-900">{pending?.plan_name || result.plan_code}</dd>
                  </div>
                )}
              </dl>

              <div className="flex flex-col sm:flex-row gap-3">
                <Link
                  href={invoiceUrlForPayment(result.payment_id, purchasedRole)}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="ccav-result-view-invoice-btn"
                  className="flex-1 h-11 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 transition flex items-center justify-center gap-2"
                >
                  View Invoice
                </Link>
                <Link
                  href={continueHref}
                  className="flex-1 h-11 rounded-xl bg-[#087ed9] hover:bg-[#0070c9] text-sm font-bold text-white transition flex items-center justify-center gap-2"
                >
                  <span>Continue</span>
                  <ArrowRight size={16} />
                </Link>
              </div>
            </div>
          ) : result?.status === 'FAILED' ? (
            <div className="space-y-5" data-testid="ccav-result-failed">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
                  <XCircle size={28} />
                </div>
                <div>
                  <h1 className="text-xl font-extrabold text-slate-900">Payment Not Completed</h1>
                  <p className="text-xs text-slate-500">
                    The transaction failed or was cancelled. No plan was activated.
                  </p>
                </div>
              </div>

              <dl className="rounded-2xl border border-slate-100 bg-slate-50 p-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Order ID</dt>
                  <dd className="font-mono font-semibold text-slate-900">{result.order_id}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Amount</dt>
                  <dd className="font-bold text-slate-900">{formatPaise(result.amount_paise)}</dd>
                </div>
              </dl>

              <div className="flex flex-col sm:flex-row gap-3">
                <Link
                  href={retryHref}
                  className="flex-1 h-11 rounded-xl bg-[#087ed9] hover:bg-[#0070c9] text-sm font-bold text-white transition flex items-center justify-center gap-2"
                >
                  <span>Try Again</span>
                  <ArrowRight size={16} />
                </Link>
              </div>
            </div>
          ) : result?.status === 'INITIATED' ? (
            <div className="space-y-5" data-testid="ccav-result-pending">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
                  <Clock size={28} />
                </div>
                <div>
                  <h1 className="text-xl font-extrabold text-slate-900">Payment Confirmation Pending</h1>
                  <p className="text-xs text-slate-500" data-testid="ccav-result-pending-text">
                    {polling
                      ? 'Waiting for the bank to confirm. This page updates automatically…'
                      : 'We have not received final confirmation yet. If money was debited, your plan activates automatically once it is confirmed.'}
                  </p>
                </div>
              </div>

              <dl className="rounded-2xl border border-slate-100 bg-slate-50 p-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Order ID</dt>
                  <dd className="font-mono font-semibold text-slate-900">{result.order_id}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Amount</dt>
                  <dd className="font-bold text-slate-900">{formatPaise(result.amount_paise)}</dd>
                </div>
              </dl>

              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={() => void fetchStatus(true)}
                  disabled={rechecking || polling}
                  data-testid="ccav-result-refresh-btn"
                  className="flex-1 h-11 rounded-xl bg-[#087ed9] hover:bg-[#0070c9] text-sm font-bold text-white transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw size={15} className={rechecking || polling ? 'animate-spin' : ''} />
                  <span>{rechecking || polling ? 'Checking…' : 'Refresh Status'}</span>
                </button>
                <Link
                  href={retryHref}
                  className="h-11 px-5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center justify-center"
                >
                  Back to Plans
                </Link>
              </div>
            </div>
          ) : errorText ? (
            <div className="space-y-5" data-testid="ccav-result-error">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
                  <AlertTriangle size={28} />
                </div>
                <div>
                  <h1 className="text-xl font-extrabold text-slate-900">
                    {expiredNoOrder ? 'Confirmation Link Expired' : 'Unable to Confirm Status'}
                  </h1>
                  <p className="text-xs text-slate-600">{errorText}</p>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                {!expiredNoOrder && (
                  <button
                    type="button"
                    onClick={() => void fetchStatus(true)}
                    disabled={rechecking}
                    className="flex-1 h-11 rounded-xl bg-[#087ed9] hover:bg-[#0070c9] text-sm font-bold text-white transition flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RefreshCw size={15} className={rechecking ? 'animate-spin' : ''} />
                    <span>Retry</span>
                  </button>
                )}
                <Link
                  href={historyHref}
                  className="flex-1 h-11 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center justify-center"
                >
                  View Payment History
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-5" data-testid="ccav-result-empty">
              <h1 className="text-xl font-extrabold text-slate-900">No Payment Reference Found</h1>
              <p className="text-sm text-slate-600">
                If you interrupted checkout before completing payment, you can return to your plan page to start again or view your payment history.
              </p>
              <div className="flex flex-wrap gap-3">
                <Link href="/plans" className="h-10 px-4 rounded-xl bg-[#087ed9] text-xs font-bold text-white flex items-center">
                  Buyer Plans
                </Link>
                <Link href="/owner/payment" className="h-10 px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 flex items-center">
                  Owner Plans
                </Link>
                {DEALER_ENABLED && (
                  <Link href="/dealer/payment" className="h-10 px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 flex items-center">
                    Dealer Plans
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

export default function CCAvenueResultPage() {
  return (
    <>
      <Header />
      <Suspense
        fallback={
          <main className="min-h-[75vh] bg-slate-50 flex items-center justify-center px-4">
            <p className="text-sm text-slate-400">Loading payment status…</p>
          </main>
        }
      >
        <CCAvenueResultContent />
      </Suspense>
      <Footer />
    </>
  );
}
