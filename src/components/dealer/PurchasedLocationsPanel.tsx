'use client';

import Link from 'next/link';
import { Clock, MapPin, RefreshCw } from 'lucide-react';
import { formatAreaPinLabel } from '@/lib/agentLocations';
import type {
  DealerPurchasedLocationOut,
  DealerPurchasedLocationsResponse,
} from '@/lib/api/subscriptions';

function fmtDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function validityText(item: DealerPurchasedLocationOut): string {
  if (item.remaining_days > 0) {
    return `${item.remaining_days} ${item.remaining_days === 1 ? 'day' : 'days'} left`;
  }
  if (item.remaining_hours > 0) {
    return `${item.remaining_hours} ${item.remaining_hours === 1 ? 'hr' : 'hrs'} left`;
  }
  return 'Expires today';
}

export default function PurchasedLocationsPanel({
  data,
  loading,
  error,
  onRetry,
}: {
  data: DealerPurchasedLocationsResponse | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  if (loading) {
    return (
      <div className="px-5 py-4 space-y-2" data-testid="purchased-locations-loading">
        <div className="h-12 rounded-xl bg-slate-100 animate-pulse" />
        <div className="h-12 rounded-xl bg-slate-100 animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="px-5 py-4 flex items-center justify-between gap-3 text-xs text-rose-700" data-testid="purchased-locations-error">
        <span>{error}</span>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1 font-bold text-[#087ed9] hover:underline cursor-pointer"
        >
          <RefreshCw size={12} /> Retry
        </button>
      </div>
    );
  }

  const active = data?.active || [];
  const expired = data?.expired || [];

  if (active.length === 0 && expired.length === 0) {
    return (
      <div className="px-5 py-5 text-xs text-slate-500" data-testid="purchased-locations-empty">
        No purchased PIN-code locations yet.{' '}
        <Link href="/dealer/payment" className="font-bold text-[#087ed9] hover:underline">
          Choose locations
        </Link>
      </div>
    );
  }

  return (
    <div className="px-5 py-4 space-y-4" data-testid="purchased-locations-panel">
      {active.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
            Active Locations ({active.length})
          </p>
          <div className="space-y-2">
            {active.map((loc) => (
              <div
                key={loc.subscription_record_id}
                data-testid={`purchased-active-${loc.pincode}`}
                className="rounded-xl border border-emerald-100 bg-emerald-50/40 px-3.5 py-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-slate-900 flex items-center gap-1.5">
                      <MapPin size={12} className="text-[#087ed9] shrink-0" />
                      {formatAreaPinLabel(loc)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {loc.duration_days} Days · Activated {fmtDate(loc.purchased_at)} · Expires {fmtDate(loc.expires_at)}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        loc.expiring_soon ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      <Clock size={10} /> {loc.expiring_soon ? 'Expiring Soon' : 'Active'}
                    </span>
                    <p className="mt-1 text-[11px] font-semibold text-slate-700">{validityText(loc)}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {expired.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Expired Locations ({expired.length})
          </p>
          <div className="space-y-2">
            {expired.map((loc) => (
              <div
                key={loc.subscription_record_id}
                data-testid={`purchased-expired-${loc.pincode}`}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs flex items-center justify-between gap-3"
              >
                <div>
                  <p className="font-bold text-slate-800 flex items-center gap-1.5">
                    <MapPin size={12} className="text-slate-400 shrink-0" />
                    {formatAreaPinLabel(loc)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Expired on {fmtDate(loc.expires_at)}
                  </p>
                </div>
                <Link
                  href="/dealer/payment"
                  data-testid={`repurchase-pin-${loc.pincode}`}
                  className="shrink-0 rounded-lg bg-[#087ed9] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-sky-600 transition"
                >
                  Repurchase
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
