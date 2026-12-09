"use client";

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import PropertyCard from '@/components/property/PropertyCard';
import { errorMessage } from '@/lib/api/client';
import { cardToProperty } from '@/lib/api/mappers';
import { listBrokerListings } from '@/lib/api/broker';
import { getBrokerPurchasedLocations, type DealerPurchasedLocationOut } from '@/lib/api/subscriptions';
import { formatAreaPinLabel } from '@/lib/agentLocations';
import type { Property } from '@/data/properties';
import { dealerCard } from '@/app/dealer/dashboard/ui';
import { Building2, Loader2, RefreshCw, Search, X } from 'lucide-react';

const PURPOSES = [
  { label: 'All', value: '' },
  { label: 'Buy', value: 'BUY' },
  { label: 'Rent', value: 'RENT' },
  { label: 'Resale', value: 'RESALE' },
  { label: 'Lease', value: 'LEASE' },
] as const;

const TYPES = [
  { label: 'All Types', value: '' },
  { label: 'Apartment', value: 'APARTMENT' },
  { label: 'Home / Villa', value: 'HOME_VILLA' },
  { label: 'House', value: 'HOUSE' },
  { label: 'Commercial', value: 'COMMERCIAL' },
  { label: 'Plot', value: 'PLOT' },
] as const;

const BHKS = [
  { label: 'All BHK', value: '' },
  { label: '1 BHK', value: '1' },
  { label: '2 BHK', value: '2' },
  { label: '3 BHK', value: '3' },
  { label: '4+ BHK', value: '4+' },
] as const;

const SORTS = [
  { label: 'Relevance', value: 'relevance' },
  { label: 'Price: Low to High', value: 'price_asc' },
  { label: 'Price: High to Low', value: 'price_desc' },
] as const;

const selectCls =
  'h-11 cursor-pointer rounded-[16px] border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 outline-none';

const PAGE_SIZE = 20;

export default function SalesProperties() {
  const [coveredPins, setCoveredPins] = useState<DealerPurchasedLocationOut[]>([]);
  const [items, setItems] = useState<Property[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [deal, setDeal] = useState('');
  const [propertyType, setPropertyType] = useState('');
  const [bhk, setBhk] = useState('');
  const [selectedPin, setSelectedPin] = useState('');
  const [sort, setSort] = useState<'relevance' | 'price_asc' | 'price_desc'>('relevance');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => window.clearTimeout(t);
  }, [query]);

  useEffect(() => {
    getBrokerPurchasedLocations()
      .then((res) => setCoveredPins(res.active || []))
      .catch(() => setCoveredPins([]));
  }, []);

  const fetchPage = useCallback(
    async (targetPage: number, append: boolean) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError(null);

      try {
        const res = await listBrokerListings({
          page: targetPage,
          page_size: PAGE_SIZE,
          deal: (deal || undefined) as 'BUY' | 'RESALE' | 'RENT' | 'LEASE' | undefined,
          property_type: (propertyType || undefined) as
            | 'APARTMENT'
            | 'HOME_VILLA'
            | 'HOUSE'
            | 'COMMERCIAL'
            | 'PLOT'
            | undefined,
          pincodes: selectedPin ? [selectedPin] : undefined,
          bedrooms: bhk && bhk !== '4+' ? Number(bhk) : undefined,
          bedrooms_min: bhk === '4+' ? 4 : undefined,
          q: debouncedQuery || undefined,
          sort,
        });
        const mapped = (res.items || []).map(cardToProperty);
        setItems((prev) => (append ? [...prev, ...mapped] : mapped));
        setTotal(res.total || 0);
        setPage(targetPage);
      } catch (e) {
        setError(errorMessage(e, 'Could not load properties in your covered locations.'));
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [deal, propertyType, selectedPin, bhk, debouncedQuery, sort],
  );

  useEffect(() => {
    void fetchPage(1, false);
  }, [fetchPage]);

  const hasFilters = useMemo(
    () => Boolean(deal || propertyType || bhk || selectedPin || debouncedQuery || sort !== 'relevance'),
    [deal, propertyType, bhk, selectedPin, debouncedQuery, sort],
  );

  const reset = () => {
    setDeal('');
    setPropertyType('');
    setBhk('');
    setSelectedPin('');
    setSort('relevance');
    setQuery('');
  };

  return (
    <div className="space-y-6" data-testid="dealer-my-ads">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">My Ads</h1>
          <p className="mt-1 text-sm text-slate-500">
            Live owner-listed properties across your active PIN-code coverage.
          </p>
        </div>
        <p className="text-sm text-slate-500" data-testid="dealer-coverage-count">
          Coverage:{' '}
          <span className="font-semibold text-slate-900">
            {coveredPins.length} {coveredPins.length === 1 ? 'PIN Location' : 'PIN Locations'}
          </span>
        </p>
      </div>

      {/* Search & Filters */}
      <div className="space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row">
          <label className="relative flex h-11 flex-1 items-center gap-2 rounded-[16px] border border-slate-200 bg-white px-4">
            <Search size={17} className="text-slate-400 shrink-0" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by locality, PIN code, title or BHK..."
              data-testid="dealer-ads-search"
              className="w-full bg-transparent text-sm outline-none pr-6"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X size={15} />
              </button>
            )}
          </label>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:flex">
            <select
              aria-label="Covered Location"
              value={selectedPin}
              onChange={(e) => setSelectedPin(e.target.value)}
              data-testid="dealer-ads-pin-filter"
              className={selectCls}
            >
              <option value="">All Covered PINs</option>
              {coveredPins.map((c) => (
                <option key={c.subscription_record_id} value={c.pincode}>
                  {formatAreaPinLabel(c)}
                </option>
              ))}
            </select>

            <select
              aria-label="Property type"
              value={propertyType}
              onChange={(e) => setPropertyType(e.target.value)}
              data-testid="dealer-ads-type-filter"
              className={selectCls}
            >
              {TYPES.map((t) => (
                <option key={t.label} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>

            <select
              aria-label="BHK"
              value={bhk}
              onChange={(e) => setBhk(e.target.value)}
              data-testid="dealer-ads-bhk-filter"
              className={selectCls}
            >
              {BHKS.map((b) => (
                <option key={b.label} value={b.value}>
                  {b.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort"
              value={sort}
              onChange={(e) => setSort(e.target.value as typeof sort)}
              data-testid="dealer-ads-sort"
              className={selectCls}
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {PURPOSES.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setDeal(p.value)}
                data-testid={`dealer-ads-deal-${p.label.toLowerCase()}`}
                className={`cursor-pointer rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                  deal === p.value
                    ? 'bg-[#087ed9] text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <p className="text-sm text-slate-500">
            Showing <span className="font-semibold text-slate-900">{items.length}</span> of{' '}
            <span className="font-semibold text-slate-900">{total}</span> properties
          </p>
        </div>
      </div>

      {/* Loading */}
      {loading && (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3" data-testid="dealer-ads-loading">
          {[1, 2, 3].map((n) => (
            <div key={n} className={`${dealerCard} h-72 animate-pulse bg-slate-100`} />
          ))}
        </div>
      )}

      {/* Error */}
      {!loading && error && (
        <div
          data-testid="dealer-ads-error"
          className={`${dealerCard} p-8 text-center space-y-3`}
        >
          <p className="font-semibold text-rose-700">{error}</p>
          <button
            type="button"
            onClick={() => void fetchPage(1, false)}
            data-testid="dealer-ads-retry-btn"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#087ed9] px-4 py-2 text-xs font-bold text-white hover:bg-sky-600 cursor-pointer"
          >
            <RefreshCw size={13} /> Retry
          </button>
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && items.length === 0 && (
        <div className={`${dealerCard} py-16 px-4 text-center space-y-3`} data-testid="dealer-ads-empty">
          <Building2 size={32} className="mx-auto text-slate-300" />
          <p className="font-semibold text-slate-900">
            {coveredPins.length === 0
              ? 'No active PIN-code coverage yet'
              : 'No properties match your filters'}
          </p>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            {coveredPins.length === 0
              ? 'Purchase Area – PIN Code coverage to browse live owner properties in your selected micro-markets.'
              : 'Try clearing filters or searching another locality in your covered PINs.'}
          </p>
          {coveredPins.length === 0 ? (
            <Link
              href="/dealer/payment"
              className="inline-flex h-10 items-center rounded-xl bg-[#087ed9] px-5 text-xs font-bold text-white hover:bg-sky-600"
            >
              Choose PIN Locations
            </Link>
          ) : (
            hasFilters && (
              <button
                type="button"
                onClick={reset}
                data-testid="dealer-ads-reset-btn"
                className="text-sm font-semibold text-[#087ed9] hover:underline cursor-pointer"
              >
                Reset Filters
              </button>
            )
          )}
        </div>
      )}

      {/* Results Grid */}
      {!loading && !error && items.length > 0 && (
        <>
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3" data-testid="dealer-ads-grid">
            {items.map((p) => (
              <PropertyCard key={p.id} property={p} />
            ))}
          </div>

          {items.length < total && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void fetchPage(page + 1, true)}
                data-testid="dealer-ads-load-more"
                className="inline-flex h-11 items-center gap-2 rounded-2xl border border-slate-200 bg-white px-6 text-sm font-bold text-slate-800 hover:border-sky-300 hover:text-[#087ed9] disabled:opacity-50 cursor-pointer"
              >
                {loadingMore ? (
                  <>
                    <Loader2 size={15} className="animate-spin" /> Loading more…
                  </>
                ) : (
                  `Load more (${items.length} of ${total})`
                )}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
