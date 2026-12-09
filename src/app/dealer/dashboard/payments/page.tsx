"use client";

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, Crown, MapPin } from 'lucide-react';
import {
  getDealerSubscription,
  findLocationPackage,
  type DealerSubscription,
} from '@/lib/dealerPlan';
import {
  getBrokerPurchasedLocations,
  getPaymentHistory,
  type DealerPurchasedLocationsResponse,
  type PaymentHistoryItem,
} from '@/lib/api/subscriptions';
import { errorMessage } from '@/lib/api/client';
import PurchasedLocationsPanel from '@/components/dealer/PurchasedLocationsPanel';
import { dealerCard as card } from '../ui';

const rupees = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`;
const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

const statusStyle: Record<string, string> = {
  SUCCESS: 'bg-green-50 text-green-700',
  INITIATED: 'bg-amber-50 text-amber-700',
  FAILED: 'bg-red-50 text-red-700',
};

export default function DealerPaymentsPage() {
  const [sub, setSub] = useState<DealerSubscription | null>(null);
  const [purchased, setPurchased] = useState<DealerPurchasedLocationsResponse | null>(null);
  const [purchasedLoading, setPurchasedLoading] = useState(true);
  const [purchasedError, setPurchasedError] = useState<string | null>(null);
  const [history, setHistory] = useState<PaymentHistoryItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  const loadPurchased = useCallback(async () => {
    setPurchasedLoading(true);
    setPurchasedError(null);
    try {
      const res = await getBrokerPurchasedLocations();
      setPurchased(res);
    } catch (e) {
      setPurchasedError(errorMessage(e, 'Could not load purchased PIN locations.'));
    } finally {
      setPurchasedLoading(false);
    }
  }, []);

  useEffect(() => {
    setSub(getDealerSubscription());
    void loadPurchased();
    getPaymentHistory()
      .then(setHistory)
      .catch(() => setHistory([]))
      .finally(() => setLoaded(true));
  }, [loadPurchased]);

  if (!loaded) return null;
  const pkg = sub ? findLocationPackage(sub.planId) : undefined;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Plan & Payments</h1>
        <p className="mt-1 text-sm text-slate-500">Your active plan and payment history.</p>
      </div>

      {sub ? (
        <section className={`${card} flex flex-wrap items-start justify-between gap-6 p-6`}>
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-[#087ed9]">
              <Crown size={16} /> Active plan
            </div>
            <h2 className="mt-1 text-xl font-bold text-slate-900">{sub.planName}</h2>
            <p className="mt-1 text-sm text-slate-500">
              Started {shortDate(sub.startedAt)} · {sub.expiresAt ? `Expires ${shortDate(sub.expiresAt)}` : 'No expiry'} · {sub.locationLimit} locations
            </p>
            {sub.selectedLocations.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {sub.selectedLocations.map((l) => (
                  <span key={l} className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-medium text-[#087ed9]">
                    <MapPin size={12} /> {l}
                  </span>
                ))}
              </div>
            )}
            {pkg && (
              <ul className="mt-4 space-y-1.5">
                {pkg.features.map((f) => (
                  <li key={f} className="flex items-center gap-2 text-sm text-slate-700">
                    <Check size={15} className="text-green-600" /> {f}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Link href="/dealer/payment" className="rounded-xl border border-[#087ed9] px-4 py-2.5 text-sm font-semibold text-[#087ed9] hover:bg-sky-50 transition">
            Add Locations
          </Link>
        </section>
      ) : (
        <section className={`${card} flex flex-wrap items-center justify-between gap-4 p-6`}>
          <div>
            <h2 className="text-lg font-bold text-slate-900">No active plan</h2>
            <p className="mt-1 text-sm text-slate-500">Choose Area – PIN Code locations to unlock owner properties and buyer enquiries.</p>
          </div>
          <Link href="/dealer/payment" className="rounded-xl bg-[#087ed9] px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-600 transition">
            Choose Locations
          </Link>
        </section>
      )}

      <section className={card}>
        <div className="flex items-center justify-between px-6 pt-5 pb-2 border-b border-slate-100">
          <h2 className="font-bold text-slate-900">Purchased PIN Locations</h2>
          <Link href="/dealer/payment" className="text-xs font-bold text-[#087ed9] hover:underline">
            Buy more PINs
          </Link>
        </div>
        <PurchasedLocationsPanel
          data={purchased}
          loading={purchasedLoading}
          error={purchasedError}
          onRetry={() => void loadPurchased()}
        />
      </section>

      <section className={`${card} overflow-x-auto`}>
        <h2 className="px-6 pt-5 font-bold text-slate-900">Payment history</h2>
        {history.length === 0 ? (
          <p className="px-6 py-8 text-sm text-slate-500">No payments yet.</p>
        ) : (
          <table className="mt-3 w-full min-w-[760px] text-left text-sm">
            <thead className="border-y border-slate-100 bg-slate-50 text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-6 py-3 font-semibold">Transaction ID</th>
                <th className="px-6 py-3 font-semibold">Plan</th>
                <th className="px-6 py-3 font-semibold">Date</th>
                <th className="px-6 py-3 font-semibold">Provider</th>
                <th className="px-6 py-3 font-semibold">Status</th>
                <th className="px-6 py-3 text-right font-semibold">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {history.map((p) => (
                <tr key={p.payment_id}>
                  <td className="px-6 py-3 font-mono text-xs text-slate-600">
                    {p.provider_payment_id || p.provider_order_id || `#${p.payment_id}`}
                  </td>
                  <td className="px-6 py-3 font-semibold text-slate-900">
                    {p.plan_name || p.plan_code || 'Dealer Plan'}
                  </td>
                  <td className="px-6 py-3 text-slate-600">
                    {p.paid_at || p.created_at ? shortDate((p.paid_at || p.created_at) as string) : '—'}
                  </td>
                  <td className="px-6 py-3 text-slate-600">{p.provider}</td>
                  <td className="px-6 py-3">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyle[p.status] || 'bg-slate-100 text-slate-600'}`}>
                      {p.status}
                    </span>
                  </td>
                  <td className="px-6 py-3 text-right font-semibold text-slate-900">
                    {rupees(p.amount_paise)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
