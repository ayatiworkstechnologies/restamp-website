"use client";

import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import ListPropertyLink from '@/components/common/ListPropertyLink';
import { HugeiconsIcon } from '@hugeicons/react';
import { Location01Icon, SearchIcon } from '@hugeicons/core-free-icons';
import { ChevronDown, X, MapPin, Building2, Briefcase, Home, Loader2, Sparkles } from 'lucide-react';
import { getSearchSuggestions, type SearchSuggestionItem } from '@/lib/api/buyer';
import {
  autocompleteLocations,
  createLocationSessionToken,
  formatLocationLevelLabel,
  resolveLocation,
  type ResolvedLocation,
} from '@/lib/api/locationSearch';
import { leaseSafePriceDisplay } from '@/lib/leasePricing';
import {
  normalizePropertyTypeUi,
  STANDARD_PROPERTY_TYPES,
} from '@/lib/propertyTypes';

const tabs = ['Buy', 'Resale', 'Rent', 'Lease'] as const;
const DEAL_BY_TAB: Record<string, 'BUY' | 'RESALE' | 'RENT' | 'LEASE'> = {
  Buy: 'BUY',
  Resale: 'RESALE',
  Rent: 'RENT',
  Lease: 'LEASE',
};

const RECENT_KEY = 'restamp_recent_searches';

type RecentSearchItem = {
  id: number;
  title: string;
  subtitle: string;
  category?: string;
  query: string;
  icon: 'home' | 'building' | 'map-pin' | 'briefcase';
};

export default function SearchPanel() {
  const [activeTab, setActiveTab] = useState<string>('Buy');
  const [query, setQuery] = useState('');
  const [isPhone, setIsPhone] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsPhone(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const [propertyType, setPropertyType] = useState<string>('All property types');
  const [isFocused, setIsFocused] = useState(false);
  const [suggestions, setSuggestions] = useState<Array<SearchSuggestionItem & { place_id?: string | null; location_level?: string }>>([]);
  const [suggLoading, setSuggLoading] = useState(false);
  const [activeSuggIdx, setActiveSuggIdx] = useState(-1);
  const [resolving, setResolving] = useState(false);
  const sessionTokenRef = useRef<string>(createLocationSessionToken());
  const router = useRouter();
  const containerRef = useRef<HTMLFormElement>(null);

  const [recentSearches, setRecentSearches] = useState<RecentSearchItem[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(RECENT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setRecentSearches(parsed.slice(0, 5));
      }
    } catch {
      /* ignore */
    }
  }, []);

  const saveRecentSearch = (trimmed: string, category: string) => {
    if (!trimmed) return;
    setRecentSearches((prev) => {
      const deduped = prev.filter((item) => item.query.toLowerCase() !== trimmed.toLowerCase());
      const next: RecentSearchItem[] = [
        {
          id: Date.now(),
          title: trimmed,
          subtitle: `${activeTab} · All India`,
          category,
          query: trimmed,
          icon: category === 'Commercial' ? ('briefcase' as const) : ('map-pin' as const),
        },
        ...deduped,
      ].slice(0, 5);
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsFocused(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFocused(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!isFocused || trimmed.length < 2) {
      setSuggestions([]);
      setSuggLoading(false);
      setActiveSuggIdx(-1);
      return;
    }

    const controller = new AbortController();
    setSuggLoading(true);
    const timer = window.setTimeout(() => {
      Promise.allSettled([
        autocompleteLocations(
          {
            q: trimmed,
            sessionToken: sessionTokenRef.current,
            limit: 6,
          },
          controller.signal,
        ),
        getSearchSuggestions(
          {
            q: trimmed,
            deal: DEAL_BY_TAB[activeTab],
            limit: 6,
          },
          controller.signal,
        ),
      ])
        .then(([locRes, suggRes]) => {
          if (controller.signal.aborted) return;
          const merged: Array<SearchSuggestionItem & { place_id?: string | null; location_level?: string }> = [];
          const seen = new Set<string>();
          const push = (item: SearchSuggestionItem & { place_id?: string | null; location_level?: string }) => {
            const key = `${item.kind}:${item.label.trim().toLowerCase()}`;
            if (seen.has(key)) return;
            seen.add(key);
            merged.push(item);
          };

          if (locRes.status === 'fulfilled' && Array.isArray(locRes.value?.items)) {
            for (const loc of locRes.value.items) {
              const subtitle = [
                formatLocationLevelLabel(loc.location_level),
                loc.secondary_text,
              ]
                .filter(Boolean)
                .join(' · ');
              push({
                kind: 'LOCATION',
                label: loc.primary_text,
                subtitle,
                query: loc.primary_text,
                state: loc.state,
                district: loc.district,
                city: loc.city,
                locality: loc.locality,
                pincode: loc.pincode,
                place_id: loc.place_id,
                location_level: loc.location_level,
              });
            }
          }

          if (suggRes.status === 'fulfilled' && Array.isArray(suggRes.value?.suggestions)) {
            for (const s of suggRes.value.suggestions) {
              // Skip duplicate LOCATION rows if Google+DB master already listed it
              if (s.kind === 'LOCATION') {
                const softKey = `LOCATION:${(s.locality || s.city || s.district || s.state || s.label).trim().toLowerCase()}`;
                if ([...seen].some((k) => k === softKey || k.startsWith(`${softKey},`) || k.includes(`(${s.pincode || '__none__'})`))) {
                  continue;
                }
              }
              push(s);
            }
          }

          setSuggestions(merged.slice(0, 10));
          setActiveSuggIdx(-1);
        })
        .finally(() => {
          if (!controller.signal.aborted) setSuggLoading(false);
        });
    }, 280);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, activeTab, isFocused]);

  const navigateWithSearch = (
    nextQuery: string,
    nextType = propertyType,
    extra?: {
      state?: string;
      district?: string;
      city?: string;
      locality?: string;
      pincode?: string;
      stateId?: number | null;
      districtId?: number | null;
      cityId?: number | null;
      localityId?: number | null;
    },
  ) => {
    const params = new URLSearchParams();
    params.set('purpose', activeTab);
    if (nextType && nextType !== 'All property types') {
      params.set('type', nextType);
    }
    if (nextQuery.trim()) {
      params.set('q', nextQuery.trim());
      saveRecentSearch(nextQuery.trim(), nextType);
    }
    if (extra?.state) params.set('state', extra.state);
    if (extra?.district) params.set('district', extra.district);
    if (extra?.city) params.set('city', extra.city);
    if (extra?.locality) params.set('locality', extra.locality);
    if (extra?.pincode) params.set('pincode', extra.pincode);
    if (extra?.stateId) params.set('state_id', String(extra.stateId));
    if (extra?.districtId) params.set('district_id', String(extra.districtId));
    if (extra?.cityId) params.set('city_id', String(extra.cityId));
    if (extra?.localityId) params.set('locality_id', String(extra.localityId));
    setIsFocused(false);
    router.push(`/buy?${params.toString()}`);
  };

  const navigateFromResolved = (resolved: ResolvedLocation, fallbackLabel: string) => {
    const level = resolved.location_level;
    const isStateOnly = level === 'STATE';
    const isDistrictOnly = level === 'DISTRICT';
    const isPincode = level === 'PINCODE';
    const nextLocality =
      !isStateOnly && !isDistrictOnly && !isPincode ? resolved.locality || undefined : undefined;
    const nextCity = !isStateOnly && !isDistrictOnly ? resolved.city || undefined : undefined;
    const displayLabel = resolved.label || fallbackLabel;
    const nextQ = isStateOnly || isDistrictOnly || isPincode || nextLocality ? '' : displayLabel;
    setQuery(displayLabel);
    navigateWithSearch(nextQ, propertyType, {
      state: resolved.state || undefined,
      district: resolved.district || undefined,
      city: nextCity,
      locality: nextLocality,
      pincode: resolved.pincode || undefined,
      stateId: resolved.state_id,
      districtId: resolved.district_id,
      cityId: resolved.city_id,
      localityId: resolved.locality_id,
    });
  };

  const handleSelectSuggestion = async (
    item: SearchSuggestionItem & { place_id?: string | null; location_level?: string },
  ) => {
    if (item.kind === 'LISTING' && item.listing_id) {
      setIsFocused(false);
      router.push(`/properties/${item.listing_id}`);
      return;
    }
    if (item.kind === 'PROPERTY_TYPE') {
      const resolved = normalizePropertyTypeUi(item.property_type || item.label);
      setPropertyType(resolved);
      navigateWithSearch('', resolved);
      return;
    }
    if (item.kind === 'LOCATION') {
      if (resolving) return;
      setResolving(true);
      try {
        const resolved = await resolveLocation({
          place_id: item.place_id || undefined,
          session_token: item.place_id ? sessionTokenRef.current : undefined,
          query: item.query || item.label,
          state: item.state || undefined,
          district: item.district || undefined,
          city: item.city || undefined,
          locality: item.locality || undefined,
          pincode: item.pincode || undefined,
          label: item.label,
        });
        sessionTokenRef.current = createLocationSessionToken();
        navigateFromResolved(resolved, item.label);
      } catch {
        navigateWithSearch(item.locality || item.city ? '' : item.query, propertyType, {
          state: item.state || undefined,
          district: item.district || undefined,
          city: item.city || undefined,
          locality: item.locality || undefined,
          pincode: item.pincode || undefined,
        });
      } finally {
        setResolving(false);
      }
      return;
    }
    setQuery(item.query);
    navigateWithSearch(item.query, item.property_type ? normalizePropertyTypeUi(item.property_type) : propertyType);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (isFocused && activeSuggIdx >= 0 && suggestions[activeSuggIdx]) {
      void handleSelectSuggestion(suggestions[activeSuggIdx]);
      return;
    }
    navigateWithSearch(query, propertyType);
  };

  return (
    <div className={`bg-white rounded-2xl shadow-[0_12px_45px_-10px_rgba(0,0,0,0.1)] hover:shadow-[0_20px_50px_-10px_rgba(8,126,217,0.14)] transition-shadow duration-300 border border-slate-100 p-4 sm:p-6 md:p-8 max-w-4xl mx-auto mt-5 md:-mt-6 xl:-mt-16 relative ${isFocused ? 'z-40' : 'z-30'}`}>
      {/* Navigation Tabs */}
      <div className="flex items-center justify-between gap-3 sm:gap-6 mb-4 sm:mb-6 border-b border-slate-100 sm:border-0 pb-1 sm:pb-0">
        <div className="flex items-center gap-5 sm:gap-8 overflow-x-auto no-scrollbar scrollbar-none py-0.5">
          {tabs.map((tab) => {
            const isActive = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className="relative pb-2.5 text-sm sm:text-[15px] font-medium transition cursor-pointer shrink-0 whitespace-nowrap group/tab"
              >
                <span
                  className={
                    isActive
                      ? 'font-bold text-[#0077e6]'
                      : 'text-slate-600 hover:text-slate-900 group-hover/tab:text-slate-900'
                  }
                >
                  {tab}
                </span>
                {isActive && (
                  <span className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-[#0077e6] rounded-full animate-fadeIn" />
                )}
              </button>
            );
          })}
        </div>
        <ListPropertyLink
          data-testid="search-panel-list-property-btn"
          className="hidden sm:inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-900 shadow-sm hover:border-[#087ed9] hover:text-[#087ed9] hover:shadow-md transition shrink-0 whitespace-nowrap ml-auto mb-1.5"
        >
          <span>List Your Property</span>
          <span className="rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">Free</span>
        </ListPropertyLink>
      </div>

      {/* Search Input Container */}
      <form onSubmit={handleSearch} ref={containerRef} className="relative">
        <div className="flex flex-col sm:flex-row sm:items-center border border-slate-200 rounded-xl p-2 sm:pl-4 bg-white focus-within:border-sky-400 transition gap-3 sm:gap-0">
          <div className="flex items-center flex-1 min-w-0 px-2 sm:px-0">
            <span className="text-slate-400 shrink-0 mr-3 flex items-center justify-center">
              <HugeiconsIcon icon={Location01Icon} size={19} />
            </span>
            <label className="sr-only" htmlFor="homepage-search">Search properties across India</label>
            <input
              id="homepage-search"
              type="text"
              value={query}
              autoComplete="off"
              aria-expanded={isFocused}
              aria-autocomplete="list"
              onFocus={() => setIsFocused(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setIsFocused(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown' && suggestions.length > 0) {
                  e.preventDefault();
                  setIsFocused(true);
                  setActiveSuggIdx((i) => Math.min(suggestions.length - 1, i + 1));
                } else if (e.key === 'ArrowUp' && suggestions.length > 0) {
                  e.preventDefault();
                  setActiveSuggIdx((i) => Math.max(-1, i - 1));
                } else if (e.key === 'Escape') {
                  setIsFocused(false);
                  setActiveSuggIdx(-1);
                }
              }}
              placeholder={isPhone ? 'Search city, locality, 3 BHK Villa...' : 'Search across India (e.g. 3 BHK Villa Chennai, Bengaluru, Swimming Pool)...'}
              className="w-full outline-none text-sm text-slate-800 placeholder:text-slate-400 bg-transparent py-1.5"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setSuggestions([]);
                }}
                className="text-slate-400 hover:text-slate-600 p-1 mr-2 cursor-pointer"
                aria-label="Clear query"
              >
                <X size={15} />
              </button>
            )}
          </div>

          <div className="hidden sm:block h-7 w-[1px] bg-slate-200 mx-4 shrink-0" />

          {/* Standardized Property Type Dropdown */}
          <div className="relative flex items-center border-t border-slate-100 px-2 pt-3 sm:shrink-0 sm:border-0 sm:px-0 sm:pt-0 sm:pr-4">
            <span className="text-slate-400 shrink-0 mr-3 flex w-[19px] items-center justify-center sm:hidden">
              <Home size={18} strokeWidth={1.8} />
            </span>
            <select
              value={propertyType}
              onChange={(e) => setPropertyType(e.target.value)}
              aria-label="Property type"
              className="w-full sm:w-auto appearance-none bg-transparent outline-none text-sm text-slate-700 font-medium pr-7 cursor-pointer py-1.5"
            >
              <option value="All property types">All property types</option>
              {STANDARD_PROPERTY_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <ChevronDown
              size={16}
              className="text-slate-500 absolute right-2 pointer-events-none"
            />
          </div>

          <button
            type="submit"
            className="bg-[#0077e6] hover:bg-blue-600 active:scale-[0.97] hover:-translate-y-0.5 text-white rounded-lg px-7 py-3 text-sm font-semibold flex items-center justify-center gap-2 transition duration-200 w-full sm:w-auto shrink-0 cursor-pointer shadow-sm hover:shadow-md"
          >
            <HugeiconsIcon icon={SearchIcon} size={17} />
            <span>Search</span>
          </button>
        </div>

        {/* Live Autocomplete & Quick Category Dropdown */}
        {isFocused && (
          <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-2xl shadow-2xl border border-slate-100 p-4 sm:p-5 z-50 text-slate-800 animate-in fade-in slide-in-from-top-2 duration-150 text-left">
            <div className="mb-4">
              <p className="text-xs font-semibold text-slate-400 mb-2">
                I&apos;m looking for
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {STANDARD_PROPERTY_TYPES.map((category) => {
                  const isSelected = propertyType === category;
                  return (
                    <button
                      key={category}
                      type="button"
                      onClick={() => {
                        setPropertyType(isSelected ? 'All property types' : category);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                        isSelected
                          ? 'bg-sky-50 text-[#0077e6] border border-sky-200 shadow-xs'
                          : 'bg-slate-100/80 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <span>{category}</span>
                      {isSelected && <X size={12} className="text-[#0077e6]" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {query.trim().length >= 2 ? (
              <div>
                <div className="flex items-center justify-between mb-2 pb-1 border-b border-slate-100">
                  <p className="text-xs font-semibold text-slate-400">Suggestions</p>
                  {suggLoading && <Loader2 size={14} className="animate-spin text-[#0077e6]" />}
                </div>
                {suggestions.length > 0 ? (
                  <div role="listbox" className="space-y-1 max-h-64 overflow-y-auto">
                    {suggestions.map((item, idx) => {
                      const active = idx === activeSuggIdx;
                      return (
                        <button
                          key={`${item.kind}-${item.label}-${idx}`}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onMouseEnter={() => setActiveSuggIdx(idx)}
                          onClick={() => handleSelectSuggestion(item)}
                          className={`w-full flex items-center justify-between p-2.5 rounded-xl text-left transition cursor-pointer ${
                            active ? 'bg-sky-50 border border-sky-100' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {item.cover_image_url ? (
                              <img
                                src={item.cover_image_url}
                                alt=""
                                className="w-9 h-9 rounded-lg object-cover shrink-0 border border-slate-200"
                              />
                            ) : (
                              <span className="w-8 h-8 rounded-lg bg-sky-50 text-[#087ed9] flex items-center justify-center shrink-0">
                                {item.kind === 'LOCATION' ? (
                                  <MapPin size={15} />
                                ) : item.kind === 'PROPERTY_TYPE' ? (
                                  <Building2 size={15} />
                                ) : (
                                  <Sparkles size={15} />
                                )}
                              </span>
                            )}
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-semibold text-slate-800 truncate">
                                {item.label}
                              </p>
                              {item.subtitle && (
                                <p className="text-[11px] text-slate-400 truncate">
                                  {item.subtitle}
                                </p>
                              )}
                            </div>
                          </div>
                          {item.price_display && (
                            <span className="text-xs font-bold text-[#087ed9] bg-sky-50 px-2 py-0.5 rounded-md shrink-0 ml-2">
                              {leaseSafePriceDisplay(item.price_display, activeTab)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ) : !suggLoading ? (
                  <p className="text-xs text-slate-400 py-3 text-center">
                    No instant suggestions. Press Search to search &ldquo;{query.trim()}&rdquo; across India.
                  </p>
                ) : null}
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between mb-2 pb-1 border-b border-slate-100">
                  <p className="text-xs font-semibold text-slate-400">Recent</p>
                  {recentSearches.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setRecentSearches([]);
                        try {
                          localStorage.removeItem(RECENT_KEY);
                        } catch {
                          /* ignore */
                        }
                      }}
                      className="text-xs text-slate-400 hover:text-slate-700 font-medium transition cursor-pointer"
                    >
                      Clear All
                    </button>
                  )}
                </div>

                {recentSearches.length > 0 ? (
                  <div className="space-y-1">
                    {recentSearches.map((item) => (
                      <div
                        key={item.id}
                        onClick={() => {
                          setQuery(item.query);
                          if (item.category) setPropertyType(normalizePropertyTypeUi(item.category));
                          navigateWithSearch(item.query, item.category ? normalizePropertyTypeUi(item.category) : propertyType);
                        }}
                        className="flex items-center justify-between p-2.5 rounded-xl cursor-pointer transition hover:bg-slate-50"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-8 h-8 rounded-lg bg-[#087ed9] text-white flex items-center justify-center shrink-0">
                            {item.icon === 'home' && <Home size={15} />}
                            {item.icon === 'building' && <Building2 size={15} />}
                            {item.icon === 'map-pin' && <MapPin size={15} />}
                            {item.icon === 'briefcase' && <Briefcase size={15} />}
                          </span>
                          <div className="flex items-center gap-2 truncate">
                            <span className="text-xs sm:text-sm font-semibold text-slate-800">
                              {item.title}
                            </span>
                            <span className="text-xs text-slate-400">
                              {item.subtitle}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const next = recentSearches.filter((s) => s.id !== item.id);
                            setRecentSearches(next);
                            try {
                              localStorage.setItem(RECENT_KEY, JSON.stringify(next));
                            } catch {
                              /* ignore */
                            }
                          }}
                          className="text-slate-300 hover:text-slate-600 p-1 rounded-full transition cursor-pointer"
                          aria-label="Remove recent search"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 py-2">
                    Try searching &ldquo;3 BHK Villa Chennai&rdquo;, &ldquo;Apartment Bengaluru&rdquo;, or &ldquo;Swimming Pool&rdquo;.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </form>
      <div className="mt-3 sm:hidden">
        <ListPropertyLink
          data-testid="search-panel-list-property-mobile-btn"
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-900 shadow-sm hover:border-[#087ed9] hover:text-[#087ed9] transition"
        >
          <span>List Your Property</span>
          <span className="rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">Free</span>
        </ListPropertyLink>
      </div>
    </div>
  );
}
