'use client';

/**
 * Dealer PIN-code group selection: displays the 112 verified, published PIN-code
 * groups from GET /locations/agent-groups?include_status=true.
 * Each PIN group is one selectable purchase unit and includes all localities
 * mapped to that PIN code.
 */
import { useMemo, useState } from 'react';
import { Check, CheckCircle2, Clock, List, Loader2, Map as MapIcon, MapPin, RefreshCw, Search, X } from 'lucide-react';
import DealerLocationMap from '@/components/dealer/DealerLocationMap';
import {
  filterAgentGroups,
  isDealerPinGroupActive,
  isDealerPinGroupExpired,
  isDealerPinGroupSelectable,
  MAX_DEALER_PINCODES,
  type AgentLocationGroup,
} from '@/lib/agentLocations';

type Props = {
  groups: AgentLocationGroup[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  selectedIds: number[];
  onToggle: (groupId: number) => void;
  unitPricePaise: number | null;
};

function fmtDate(iso?: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function rupees(paise: number | null): string {
  if (paise == null || paise <= 0) return '—';
  const r = paise / 100;
  return `₹${r.toLocaleString('en-IN', { maximumFractionDigits: r % 1 === 0 ? 0 : 2 })}`;
}

export default function DealerPinSelector({ groups, loading, error, onRetry, selectedIds, onToggle, unitPricePaise }: Props) {
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');

  const filtered = useMemo(
    () => filterAgentGroups(groups, query, 'All', 'All'),
    [groups, query],
  );

  const sorted = useMemo(
    () =>
      [...filtered].sort((a, b) => {
        const pinDiff = (a.pincode || '').localeCompare(b.pincode || '');
        if (pinDiff !== 0) return pinDiff;
        return (a.primary_name || '').localeCompare(b.primary_name || '');
      }),
    [filtered],
  );

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const limitReached = selectedIds.length >= MAX_DEALER_PINCODES;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by PIN code, area or locality..."
            data-testid="dealer-pin-search-input"
            className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-9 text-sm text-slate-900 outline-none focus:border-[#087ed9]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X size={14} />
            </button>
          )}
        </div>
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            data-testid="dealer-view-list-btn"
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              viewMode === 'list' ? 'bg-[#087ed9] text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <List size={14} /> List
          </button>
          <button
            type="button"
            onClick={() => setViewMode('map')}
            data-testid="dealer-view-map-btn"
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              viewMode === 'map' ? 'bg-[#087ed9] text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <MapIcon size={14} /> Map
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>
          Showing {sorted.length} of {groups.length} PIN-code groups (each PIN includes all mapped localities)
        </span>
        <span className="font-semibold text-slate-700">
          {selectedIds.length} / {MAX_DEALER_PINCODES} selected
        </span>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-100 bg-white py-14 text-sm text-slate-500">
          <Loader2 size={18} className="animate-spin text-[#087ed9]" /> Loading PIN-code groups...
        </div>
      ) : error ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-4 text-sm text-rose-700">
          <span>{error}</span>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 shadow-xs hover:bg-rose-100"
          >
            <RefreshCw size={13} /> Retry
          </button>
        </div>
      ) : viewMode === 'map' ? (
        <DealerLocationMap
          groups={sorted}
          selectedIds={selectedIds}
          onToggle={(groupId) => {
            const group = sorted.find((g) => g.id === groupId);
            if (group && isDealerPinGroupSelectable(group)) {
              onToggle(groupId);
            }
          }}
          onPlaceFilter={(text) => setQuery(text)}
        />
      ) : sorted.length === 0 ? (
        <div className="rounded-2xl border border-slate-100 bg-white py-12 text-center text-sm text-slate-500">
          No PIN-code groups match your search.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {sorted.map((g) => {
                  const active = isDealerPinGroupActive(g);
                  const expired = isDealerPinGroupExpired(g);
                  const selectable = isDealerPinGroupSelectable(g) && g.id != null;
                  const selected = g.id != null && selectedSet.has(g.id);
                  const disabled = !selectable || (!selected && limitReached);
                  const expLabel = fmtDate(g.expires_at);
                  return (
                    <button
                      key={g.id ?? g.pincode}
                      type="button"
                      disabled={disabled}
                      onClick={() => g.id != null && onToggle(g.id)}
                      data-testid={`dealer-pin-card-${g.pincode}`}
                      data-group-id={g.id ?? undefined}
                      data-selected={selected ? 'true' : 'false'}
                      className={`group flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
                        active
                          ? 'border-emerald-200 bg-emerald-50/50 opacity-85 cursor-not-allowed'
                          : selected
                            ? 'border-[#087ed9] bg-sky-50/70 ring-1 ring-[#087ed9] cursor-pointer'
                            : disabled
                              ? 'border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed'
                              : 'border-slate-200 bg-white hover:border-[#087ed9]/60 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2 py-0.5 text-xs font-extrabold text-white">
                              <MapPin size={11} /> PIN {g.pincode}
                            </span>
                            <span className="truncate text-sm font-bold text-slate-900">{g.primary_name}</span>
                          </div>
                          <p className="mt-1.5 line-clamp-2 text-xs text-slate-500">
                            {(g.localities && g.localities.length > 0 ? g.localities : [g.primary_name]).join(', ')}
                          </p>
                        </div>
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition ${
                            active
                              ? 'border-emerald-500 bg-emerald-500 text-white'
                              : selected
                                ? 'border-[#087ed9] bg-[#087ed9] text-white'
                                : 'border-slate-300 bg-white'
                          }`}
                        >
                          {(active || selected) && <Check size={13} strokeWidth={3} />}
                        </span>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px]">
                        <span className="text-slate-500">
                          {g.locality_count} {g.locality_count === 1 ? 'locality' : 'localities'} included
                        </span>
                        {active ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                            <CheckCircle2 size={12} /> Already Active{expLabel ? ` · Valid until ${expLabel}` : ''}
                          </span>
                        ) : expired ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                            <Clock size={12} /> Expired · Renew{expLabel ? ` (${expLabel})` : ''}
                          </span>
                        ) : (
                          <span className="font-bold text-[#087ed9]">{rupees(unitPricePaise)}</span>
                        )}
                      </div>
                    </button>
                  );
                })}
        </div>
      )}
    </div>
  );
}
