"use client";

import { useState, useMemo, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import {
  Search,
  RotateCcw,
  SlidersHorizontal,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
  CheckCircle2,
  Home,
  Building2,
  MapPin,
  Briefcase,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { getSearchSuggestions, searchListings, type SearchSuggestionItem } from '@/lib/api/buyer';
import {
  autocompleteLocations,
  createLocationSessionToken,
  extractIndianPincode,
  formatLocationLevelLabel,
  resolveLocation,
} from '@/lib/api/locationSearch';
import { leaseSafePriceDisplay } from '@/lib/leasePricing';
import { errorMessage } from '@/lib/api/client';
import { cardToProperty } from '@/lib/api/mappers';
import { getBuyerBhkRequest, parseBuyerBhkQuery, setBuyerBhkQuery } from '@/lib/buyerListingBhk';
import { BUYER_LISTING_PURPOSES, type BuyerListingPurpose } from '@/lib/buyerListingPurpose';
import {
  budgetBoundsRupees,
  buildListingSearchFromUi,
  parseUrlSearchState,
  SEARCH_PAGE_SIZE,
  type SearchSortValue,
} from '@/lib/buyerSearchUrl';
import {
  normalizePropertyTypeUi,
  SEARCH_PROPERTY_TYPE_OPTIONS,
  STANDARD_PROPERTY_TYPES,
} from '@/lib/propertyTypes';
import { submitEnquiry } from '@/lib/buyerEnquiry';
import { toast } from '@/lib/notify';
import { ScrollReveal } from '@/components/common/ScrollReveal';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import PropertyCard from '@/components/property/PropertyCard';
import StateDistrictFilter from '@/components/property/StateDistrictFilter';
import FullFiltersModal, {
  initialFilterValues,
  countActiveFilters,
  filterPropertiesWithValues,
  type FilterValues,
} from '@/components/property/FullFiltersModal';
import type { Property } from '@/data/properties';

const { bhk: _initialBhk, ...initialListingFilters } = initialFilterValues;
type LocalListingFilters = typeof initialListingFilters;

const RECENT_KEY = 'restamp_recent_searches';

const buyBudgetOptions = [
  { label: 'Any budget', value: 'any' },
  { label: 'Under ₹30 Lac', value: 'under-30l' },
  { label: '₹30 Lac – ₹50 Lac', value: '30l-50l' },
  { label: '₹50 Lac – ₹1.5 Cr', value: '50l-1.5cr' },
  { label: 'Above ₹1.5 Cr', value: 'above-1.5cr' },
  { label: 'Under ₹75 Lac', value: 'under-75l' },
  { label: '₹75 Lac – ₹1.25 Cr', value: '75l-1.25cr' },
  { label: '₹1.25 Cr – ₹2 Cr', value: '1.25cr-2cr' },
  { label: 'Above ₹2 Cr', value: 'above-2cr' },
];

const resaleBudgetOptions = [
  { label: 'Any budget', value: 'any' },
  { label: 'Under ₹50 Lac', value: 'under-50l' },
  { label: '₹50 Lac – ₹1 Cr', value: '50l-1cr' },
  { label: '₹1 Cr – ₹2 Cr', value: '1cr-2cr' },
  { label: 'Above ₹2 Cr', value: 'above-2cr' },
];

const rentBudgetOptions = [
  { label: 'Any budget', value: 'any' },
  { label: 'Under ₹25,000 /mo', value: 'under-25k' },
  { label: '₹25,000 – ₹50,000 /mo', value: '25k-50k' },
  { label: '₹50,000 – ₹1 Lac /mo', value: '50k-1l' },
  { label: 'Above ₹1 Lac /mo', value: 'above-1l' },
  { label: 'Under ₹30,000 /mo', value: 'under-30k' },
  { label: '₹30,000 – ₹60,000 /mo', value: '30k-60k' },
  { label: '₹60,000 – ₹1.5 Lac /mo', value: '60k-1.5l' },
  { label: 'Above ₹1.5 Lac /mo', value: 'above-1.5l' },
];

// Lease is a one-time (lump-sum) amount, so its budgets are totals with no "/mo".
const leaseBudgetOptions = [
  { label: 'Any budget', value: 'any' },
  { label: 'Under ₹5 Lac', value: 'lease-under-5l' },
  { label: '₹5 Lac – ₹10 Lac', value: 'lease-5l-10l' },
  { label: '₹10 Lac – ₹25 Lac', value: 'lease-10l-25l' },
  { label: 'Above ₹25 Lac', value: 'lease-above-25l' },
];

const sortOptions: { label: string; value: SearchSortValue }[] = [
  { label: 'Recommended', value: 'recommended' },
  { label: 'Price: Low to High', value: 'price-asc' },
  { label: 'Price: High to Low', value: 'price-desc' },
  { label: 'Newest First', value: 'newest' },
];

const DEAL_BY_PURPOSE: Record<BuyerListingPurpose, 'BUY' | 'RESALE' | 'RENT' | 'LEASE'> = {
  Buy: 'BUY',
  Resale: 'RESALE',
  Rent: 'RENT',
  Lease: 'LEASE',
};

function parseUrlFilters(sp: { get: (key: string) => string | null }): LocalListingFilters {
  const parsed = parseUrlSearchState(sp);
  return {
    ...initialListingFilters,
    purpose: parsed.purpose,
    state: parsed.state,
    district: parsed.district,
    city: parsed.city,
    locality: parsed.locality,
    pincode: parsed.pincode,
    stateId: parsed.stateId,
    districtId: parsed.districtId,
    cityId: parsed.cityId,
    localityId: parsed.localityId,
    propertyType: parsed.propertyType,
    budget: parsed.budget,
    customMinPrice: parsed.customMinPrice,
    customMaxPrice: parsed.customMaxPrice,
    furnishing: parsed.furnishing,
    badges: parsed.badges,
  };
}

export default function BuyerSearchPage() {
  const mainRef = useRef<HTMLElement>(null);
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const filtersQuery = new URLSearchParams(searchParams.toString());
  const rawBhk = filtersQuery.get('bhk');
  filtersQuery.delete('bhk');
  const filtersQueryKey = filtersQuery.toString();
  const bhk = useMemo(() => parseBuyerBhkQuery(rawBhk), [rawBhk]);

  const initialParsed = useMemo(() => parseUrlSearchState(searchParams), [searchParams]);
  const initialQuery = searchParams.get('q') || '';
  const [localFilters, setFilterValues] = useState<LocalListingFilters>(() =>
    parseUrlFilters(searchParams),
  );
  const filterValues = useMemo<FilterValues>(() => ({ ...localFilters, bhk }), [localFilters, bhk]);

  const [backendProperties, setBackendProperties] = useState<Property[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(initialParsed.page);
  const [isLoadingProperties, setIsLoadingProperties] = useState(true);
  const [isSendingEnquiry, setIsSendingEnquiry] = useState(false);

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [appliedQuery, setAppliedQuery] = useState(initialQuery);
  const [selectedSort, setSelectedSort] = useState<SearchSortValue>(initialParsed.sort);

  const selectedPurpose = filterValues.purpose;
  const selectedBhk =
    filterValues.bhk.length === 1
      ? filterValues.bhk[0]
      : filterValues.bhk.length > 1
        ? 'multi'
        : 'any';

  // Contact Modal State
  const [selectedProperty, setSelectedProperty] = useState<Property | null>(null);
  const [contactSubmitted, setContactSubmitted] = useState(false);
  const [formData, setFormData] = useState({ name: '', phone: '', email: '', message: '' });

  // Autocomplete State
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [suggestions, setSuggestions] = useState<Array<SearchSuggestionItem & { place_id?: string | null; location_level?: string }>>([]);
  const [suggLoading, setSuggLoading] = useState(false);
  const [activeSuggIdx, setActiveSuggIdx] = useState(-1);
  const sessionTokenRef = useRef<string>(createLocationSessionToken());
  const resolvedUrlQueryRef = useRef<string>('');
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [recentSearches, setRecentSearches] = useState<
    Array<{ id: number; title: string; subtitle: string; category?: string; query: string; icon: string }>
  >([]);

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

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setIsSearchFocused(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Sync local state when URL changes
  useEffect(() => {
    const params = new URLSearchParams(filtersQueryKey);
    const parsed = parseUrlSearchState(params);
    const nextQ = params.get('q') || '';
    const nextFilters = parseUrlFilters(params);
    setSearchQuery(nextQ || nextFilters.locality || nextFilters.pincode || nextFilters.city || '');
    setAppliedQuery(nextQ);
    setFilterValues(nextFilters);
    setSelectedSort(parsed.sort);
    setCurrentPage(parsed.page);

    // Direct URL resolution (e.g. /buy?q=Chennai, /buy?q=Tambaram, /buy?q=600045):
    // auto-populate State & District without overwriting manual overrides.
    const trimmedQ = nextQ.trim();
    if (
      trimmedQ &&
      !nextFilters.state &&
      !nextFilters.district &&
      !nextFilters.locality &&
      !nextFilters.pincode &&
      resolvedUrlQueryRef.current !== trimmedQ.toLowerCase()
    ) {
      resolvedUrlQueryRef.current = trimmedQ.toLowerCase();
      const ctrl = new AbortController();
      resolveLocation({ query: trimmedQ, use_google_for_query: true }, ctrl.signal)
        .then((res) => {
          if (ctrl.signal.aborted || !res.state) return;
          const isStateOnly = res.location_level === 'STATE';
          const isDistrictOnly = res.location_level === 'DISTRICT';
          const isPin = res.location_level === 'PINCODE';
          const resolvedFilters: LocalListingFilters = {
            ...nextFilters,
            state: res.state || '',
            district: res.district || '',
            city: !isStateOnly && !isDistrictOnly ? res.city || '' : '',
            locality: !isStateOnly && !isDistrictOnly && !isPin ? res.locality || '' : '',
            pincode: res.pincode || '',
            stateId: res.state_id ?? undefined,
            districtId: res.district_id ?? undefined,
            cityId: res.city_id ?? undefined,
            localityId: res.locality_id ?? undefined,
          };
          const resolvedQ = isStateOnly || isDistrictOnly || isPin || resolvedFilters.locality ? '' : trimmedQ;
          setFilterValues(resolvedFilters);
          setAppliedQuery(resolvedQ);
          setSearchQuery(res.label || trimmedQ);
        })
        .catch(() => undefined);
      return () => ctrl.abort();
    }
  }, [filtersQueryKey]);

  useEffect(() => {
    if (rawBhk === null || rawBhk === bhk.join(',')) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('bhk') !== rawBhk) return;

    setBuyerBhkQuery(url.searchParams, bhk);
    window.history.replaceState(null, '', url);
  }, [rawBhk, bhk]);

  // Live debounced autocomplete
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!isSearchFocused || trimmed.length < 2) {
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
            state: filterValues.state || undefined,
            district: filterValues.district || undefined,
            limit: 6,
          },
          controller.signal,
        ),
        getSearchSuggestions(
          {
            q: trimmed,
            deal: DEAL_BY_PURPOSE[selectedPurpose],
            state: filterValues.state || undefined,
            district: filterValues.district || undefined,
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
              push({
                kind: 'LOCATION',
                label: loc.primary_text,
                subtitle: [formatLocationLevelLabel(loc.location_level), loc.secondary_text]
                  .filter(Boolean)
                  .join(' · '),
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
              if (s.kind === 'LOCATION') {
                const softKey = `LOCATION:${(s.locality || s.city || s.district || s.state || s.label).trim().toLowerCase()}`;
                if ([...seen].some((k) => k === softKey || k.startsWith(`${softKey},`))) continue;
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
  }, [searchQuery, isSearchFocused, selectedPurpose, filterValues.state, filterValues.district]);

  const baseRoute = pathname?.startsWith('/rent')
    ? '/rent'
    : pathname?.startsWith('/resale')
      ? '/resale'
      : '/buy';

  const syncStateToUrl = (
    nextFilters: LocalListingFilters,
    nextBhk: string[],
    nextQuery: string,
    nextSort: SearchSortValue,
    nextPage = 1,
  ) => {
    const params = new URLSearchParams();
    if (nextFilters.purpose === 'Lease') {
      params.set('purpose', 'Lease');
    } else if (baseRoute === '/buy' && nextFilters.purpose !== 'Buy') {
      params.set('purpose', nextFilters.purpose);
    }
    if (nextQuery.trim()) params.set('q', nextQuery.trim());
    if (nextFilters.state.trim()) params.set('state', nextFilters.state.trim());
    if (nextFilters.district.trim()) params.set('district', nextFilters.district.trim());
    if (nextFilters.city?.trim()) params.set('city', nextFilters.city.trim());
    if (nextFilters.locality.trim()) params.set('locality', nextFilters.locality.trim());
    if (nextFilters.pincode?.trim()) params.set('pincode', nextFilters.pincode.trim());
    if (nextFilters.stateId) params.set('state_id', String(nextFilters.stateId));
    if (nextFilters.districtId) params.set('district_id', String(nextFilters.districtId));
    if (nextFilters.cityId) params.set('city_id', String(nextFilters.cityId));
    if (nextFilters.localityId) params.set('locality_id', String(nextFilters.localityId));
    if (nextFilters.propertyType && nextFilters.propertyType !== 'All property types') {
      params.set('type', nextFilters.propertyType);
    }
    if (nextBhk.length > 0) {
      setBuyerBhkQuery(params, nextBhk);
    }
    const bounds = budgetBoundsRupees(
      nextFilters.budget,
      nextFilters.customMinPrice,
      nextFilters.customMaxPrice,
    );
    if (bounds.min !== undefined) params.set('minPrice', String(bounds.min));
    if (bounds.max !== undefined) params.set('maxPrice', String(bounds.max));
    if (nextFilters.furnishing.length === 1) {
      const f = nextFilters.furnishing[0];
      params.set(
        'furnished',
        f === 'Fully Furnished' ? 'furnished' : f === 'Semi-Furnished' ? 'semi_furnished' : 'unfurnished',
      );
    }
    if (nextFilters.badges.length === 1) {
      const b = nextFilters.badges[0];
      params.set(
        'status',
        b === 'Ready to Move'
          ? 'ready_to_move'
          : b === 'Under Construction'
            ? 'under_construction'
            : 'new_launch',
      );
    }
    if (nextSort !== 'recommended') params.set('sort', nextSort);
    if (nextPage > 1) params.set('page', String(nextPage));

    const qs = params.toString();
    router.push(qs ? `/buy?${qs}` : '/buy', { scroll: false });
  };

  // Listings query from shared backend endpoint
  const { bedrooms: backendBedrooms, bedrooms_min: backendBedroomsMin } = getBuyerBhkRequest(bhk);
  const backendSearchParams = useMemo(
    () =>
      buildListingSearchFromUi({
        purpose: selectedPurpose,
        propertyType: filterValues.propertyType,
        state: filterValues.state,
        district: filterValues.district,
        city: filterValues.city,
        locality: filterValues.locality,
        pincode: filterValues.pincode,
        stateId: filterValues.stateId,
        districtId: filterValues.districtId,
        cityId: filterValues.cityId,
        localityId: filterValues.localityId,
        query: appliedQuery,
        bedrooms: backendBedrooms,
        bedroomsMin: backendBedroomsMin,
        budget: filterValues.budget,
        customMinPrice: filterValues.customMinPrice,
        customMaxPrice: filterValues.customMaxPrice,
        badges: filterValues.badges,
        furnishing: filterValues.furnishing,
        sort: selectedSort,
      }),
    [
      selectedPurpose,
      filterValues.propertyType,
      filterValues.state,
      filterValues.district,
      filterValues.city,
      filterValues.locality,
      filterValues.pincode,
      filterValues.stateId,
      filterValues.districtId,
      filterValues.cityId,
      filterValues.localityId,
      appliedQuery,
      backendBedrooms,
      backendBedroomsMin,
      filterValues.budget,
      filterValues.customMinPrice,
      filterValues.customMaxPrice,
      filterValues.badges,
      filterValues.furnishing,
      selectedSort,
    ],
  );

  useEffect(() => {
    const controller = new AbortController();
    setIsLoadingProperties(true);
    searchListings(backendSearchParams, currentPage, SEARCH_PAGE_SIZE, controller.signal)
      .then((page) => {
        if (controller.signal.aborted) return;
        setBackendProperties(page.items.map(cardToProperty));
        setTotalCount(typeof page.total === 'number' ? page.total : page.items.length);
        setIsLoadingProperties(false);
      })
      .catch((e) => {
        if (controller.signal.aborted) return;
        setBackendProperties([]);
        setTotalCount(0);
        setIsLoadingProperties(false);
        toast.error(errorMessage(e, 'Could not load properties. Please try again.'));
      });
    return () => controller.abort();
  }, [backendSearchParams, currentPage]);

  const recordRecent = (trimmed: string) => {
    if (!trimmed) return;
    setRecentSearches((prev) => {
      const deduped = prev.filter((item) => item.query.toLowerCase() !== trimmed.toLowerCase());
      const locLabel = filterValues.district || filterValues.state || 'India';
      const next = [
        {
          id: Date.now(),
          title: trimmed,
          subtitle: `${selectedPurpose} · ${locLabel}`,
          query: trimmed,
          icon: 'map-pin',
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

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSearchFocused && activeSuggIdx >= 0 && suggestions[activeSuggIdx]) {
      await handleSelectSuggestion(suggestions[activeSuggIdx]);
      return;
    }
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      const nextFilters: LocalListingFilters = {
        ...localFilters,
        locality: '',
        city: '',
        pincode: '',
        localityId: undefined,
        cityId: undefined,
      };
      setFilterValues(nextFilters);
      setAppliedQuery('');
      setIsSearchFocused(false);
      setCurrentPage(1);
      syncStateToUrl(nextFilters, bhk, '', selectedSort, 1);
      return;
    }
    const pin = extractIndianPincode(trimmed);
    recordRecent(trimmed);
    setIsSearchFocused(false);
    setCurrentPage(1);
    try {
      const res = await resolveLocation({
        query: trimmed,
        pincode: pin || undefined,
        use_google_for_query: true,
      });
      if (res.state || res.district || res.pincode || res.locality) {
        const isStateOnly = res.location_level === 'STATE';
        const isDistrictOnly = res.location_level === 'DISTRICT';
        const isPinOnly = res.location_level === 'PINCODE';
        const nextFilters: LocalListingFilters = {
          ...localFilters,
          state: res.state || localFilters.state,
          district: res.district || '',
          city: !isStateOnly && !isDistrictOnly ? res.city || '' : '',
          locality: !isStateOnly && !isDistrictOnly && !isPinOnly ? res.locality || '' : '',
          pincode: res.pincode || pin || '',
          stateId: res.state_id ?? undefined,
          districtId: res.district_id ?? undefined,
          cityId: res.city_id ?? undefined,
          localityId: res.locality_id ?? undefined,
        };
        const nextQ = isStateOnly || isDistrictOnly || isPinOnly || nextFilters.locality ? '' : trimmed;
        setFilterValues(nextFilters);
        setAppliedQuery(nextQ);
        setSearchQuery(res.label || trimmed);
        syncStateToUrl(nextFilters, bhk, nextQ, selectedSort, 1);
        return;
      }
    } catch {
      // Fallback to free-text search when resolution endpoint is unreachable
    }
    setAppliedQuery(trimmed);
    syncStateToUrl(localFilters, bhk, trimmed, selectedSort, 1);
  };

  const handleSelectSuggestion = async (
    item: SearchSuggestionItem & { place_id?: string | null; location_level?: string },
  ) => {
    setIsSearchFocused(false);
    if (item.kind === 'LISTING' && item.listing_id) {
      router.push(`/properties/${item.listing_id}`);
      return;
    }
    if (item.kind === 'PROPERTY_TYPE') {
      const nextType = normalizePropertyTypeUi(item.property_type || item.label);
      const nextFilters = { ...localFilters, propertyType: nextType };
      setFilterValues(nextFilters);
      setSearchQuery('');
      setAppliedQuery('');
      setCurrentPage(1);
      syncStateToUrl(nextFilters, bhk, '', selectedSort, 1);
      return;
    }
    if (item.kind === 'LOCATION') {
      try {
        const res = await resolveLocation({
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
        const isStateOnly = res.location_level === 'STATE';
        const isDistrictOnly = res.location_level === 'DISTRICT';
        const isPinOnly = res.location_level === 'PINCODE';
        const nextFilters: LocalListingFilters = {
          ...localFilters,
          state: res.state || '',
          district: res.district || '',
          city: !isStateOnly && !isDistrictOnly ? res.city || '' : '',
          locality: !isStateOnly && !isDistrictOnly && !isPinOnly ? res.locality || '' : '',
          pincode: res.pincode || '',
          stateId: res.state_id ?? undefined,
          districtId: res.district_id ?? undefined,
          cityId: res.city_id ?? undefined,
          localityId: res.locality_id ?? undefined,
        };
        const nextQ = isStateOnly || isDistrictOnly || isPinOnly || nextFilters.locality ? '' : res.label || item.label;
        setFilterValues(nextFilters);
        setSearchQuery(res.label || item.label);
        setAppliedQuery(nextQ);
        setCurrentPage(1);
        syncStateToUrl(nextFilters, bhk, nextQ, selectedSort, 1);
      } catch {
        const nextFilters: LocalListingFilters = {
          ...localFilters,
          state: item.state || localFilters.state,
          district: item.district || '',
          city: item.city || '',
          locality: item.locality || '',
          pincode: item.pincode || '',
        };
        const nextQ = item.locality || item.city || item.pincode ? '' : item.query;
        setFilterValues(nextFilters);
        setSearchQuery(item.label);
        setAppliedQuery(nextQ);
        setCurrentPage(1);
        syncStateToUrl(nextFilters, bhk, nextQ, selectedSort, 1);
      }
      return;
    }
    const nextType = item.property_type
      ? normalizePropertyTypeUi(item.property_type)
      : localFilters.propertyType;
    const nextFilters = { ...localFilters, propertyType: nextType };
    setFilterValues(nextFilters);
    setSearchQuery(item.query);
    setAppliedQuery(item.query);
    recordRecent(item.query);
    setCurrentPage(1);
    syncStateToUrl(nextFilters, bhk, item.query, selectedSort, 1);
  };

  const updatePurpose = (purpose: BuyerListingPurpose) => {
    const nextFilters: LocalListingFilters = {
      ...localFilters,
      purpose,
      budget: 'any',
      customMinPrice: undefined,
      customMaxPrice: undefined,
    };
    setFilterValues(nextFilters);
    setCurrentPage(1);
    syncStateToUrl(nextFilters, bhk, appliedQuery, selectedSort, 1);
  };

  const updateStateFilter = (state: string) => {
    const nextFilters: LocalListingFilters = {
      ...localFilters,
      state,
      district: '',
      city: '',
      locality: '',
      pincode: '',
      stateId: undefined,
      districtId: undefined,
      cityId: undefined,
      localityId: undefined,
    };
    setFilterValues(nextFilters);
    setAppliedQuery('');
    setCurrentPage(1);
    syncStateToUrl(nextFilters, bhk, '', selectedSort, 1);
  };

  const updateDistrictFilter = (district: string) => {
    const nextFilters: LocalListingFilters = {
      ...localFilters,
      district,
      city: '',
      locality: '',
      pincode: '',
      districtId: undefined,
      cityId: undefined,
      localityId: undefined,
    };
    setFilterValues(nextFilters);
    setAppliedQuery('');
    setCurrentPage(1);
    syncStateToUrl(nextFilters, bhk, '', selectedSort, 1);
  };

  const updateType = (propertyType: string) => {
    const nextFilters = { ...localFilters, propertyType };
    setFilterValues(nextFilters);
    setCurrentPage(1);
    syncStateToUrl(nextFilters, bhk, appliedQuery, selectedSort, 1);
  };

  const updateBhkQuery = (selections: string[]) => {
    setCurrentPage(1);
    syncStateToUrl(localFilters, selections, appliedQuery, selectedSort, 1);
  };

  const updateBhk = (value: string) => updateBhkQuery(value === 'any' ? [] : [value]);

  const updateBudget = (budget: string) => {
    const nextFilters: LocalListingFilters = {
      ...localFilters,
      budget,
      customMinPrice: undefined,
      customMaxPrice: undefined,
    };
    setFilterValues(nextFilters);
    setCurrentPage(1);
    syncStateToUrl(nextFilters, bhk, appliedQuery, selectedSort, 1);
  };

  const updateSort = (nextSort: SearchSortValue) => {
    setSelectedSort(nextSort);
    setCurrentPage(1);
    syncStateToUrl(localFilters, bhk, appliedQuery, nextSort, 1);
  };

  const handlePageChange = (nextPage: number) => {
    setCurrentPage(nextPage);
    syncStateToUrl(localFilters, bhk, appliedQuery, selectedSort, nextPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleReset = () => {
    setSearchQuery('');
    setAppliedQuery('');
    setSelectedSort('recommended');
    setCurrentPage(1);
    const nextFilters: LocalListingFilters = {
      ...initialListingFilters,
      purpose: filterValues.purpose,
    };
    setFilterValues(nextFilters);
    syncStateToUrl(nextFilters, [], '', 'recommended', 1);
  };

  const removeSingleFilter = (type: string, value?: string) => {
    if (type === 'bhk') {
      updateBhkQuery(bhk.filter((selection) => selection !== value));
      return;
    }
    let nextFilters = { ...localFilters };
    switch (type) {
      case 'state':
        nextFilters = { ...nextFilters, state: '', district: '', city: '', locality: '' };
        break;
      case 'district':
        nextFilters = { ...nextFilters, district: '' };
        break;
      case 'locality':
      case 'city':
        nextFilters = { ...nextFilters, locality: '', city: '' };
        break;
      case 'propertyType':
        nextFilters = { ...nextFilters, propertyType: 'All property types' };
        break;
      case 'budget':
        nextFilters = { ...nextFilters, budget: 'any', customMinPrice: undefined, customMaxPrice: undefined };
        break;
      case 'furnishing':
        nextFilters = { ...nextFilters, furnishing: nextFilters.furnishing.filter((f) => f !== value) };
        break;
      case 'facing':
        nextFilters = { ...nextFilters, facing: nextFilters.facing.filter((fc) => fc !== value) };
        break;
      case 'badge':
        nextFilters = { ...nextFilters, badges: nextFilters.badges.filter((b) => b !== value) };
        break;
      case 'amenity':
        nextFilters = { ...nextFilters, amenities: nextFilters.amenities.filter((a) => a !== value) };
        break;
      case 'verified':
        nextFilters = { ...nextFilters, verifiedOnly: false };
        break;
      default:
        break;
    }
    setFilterValues(nextFilters);
    setCurrentPage(1);
    syncStateToUrl(nextFilters, bhk, appliedQuery, selectedSort, 1);
  };

  const activeFiltersCount = useMemo(() => countActiveFilters(filterValues), [filterValues]);

  const activeBudgetOptions =
    filterValues.purpose === 'Lease'
      ? leaseBudgetOptions
      : filterValues.purpose === 'Rent'
        ? rentBudgetOptions
        : filterValues.purpose === 'Resale'
          ? resaleBudgetOptions
          : buyBudgetOptions;

  const filteredProperties = useMemo(() => {
    // Location filters (state, district, city, locality, aliases, sub_locality, pincode,
    // canonical IDs) are enforced authoritatively by MySQL in GET /buyer/listings.
    // Avoid re-filtering location fields client-side with legacy Chennai substring rules.
    const list = filterPropertiesWithValues(backendProperties, {
      ...filterValues,
      state: '',
      district: '',
      city: '',
      locality: '',
    });
    return selectedSort === 'newest' ? [...list].sort((a, b) => b.id - a.id) : list;
  }, [backendProperties, filterValues, selectedSort]);

  const totalPages = Math.max(1, Math.ceil(totalCount / SEARCH_PAGE_SIZE));

  const locationSummary =
    [filterValues.locality, filterValues.city, filterValues.district, filterValues.state, filterValues.pincode]
      .filter((v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx)
      .join(', ') || 'All India';

  const handleContact = (property: Property) => {
    setSelectedProperty(property);
    setContactSubmitted(false);
    setFormData({
      name: '',
      phone: '',
      email: '',
      message: `Hi, I am interested in ${property.name} (${property.bhk || ''} in ${property.propertyType || ''}). Please share availability and current pricing.`,
    });
  };

  const handleEnquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProperty || isSendingEnquiry) return;
    setIsSendingEnquiry(true);
    const ok = await submitEnquiry(selectedProperty, formData.message);
    setIsSendingEnquiry(false);
    if (!ok) return;
    setContactSubmitted(true);
    setTimeout(() => {
      setSelectedProperty(null);
      setContactSubmitted(false);
    }, 2200);
  };

  const heroTitles: Record<BuyerListingPurpose, { eyebrow: string; title: string; subtitle: string }> = {
    Buy: {
      eyebrow: 'PROPERTIES ACROSS INDIA',
      title: 'Find a place to call your own across India',
      subtitle: 'Explore verified apartments, independent homes, villas, plots, and commercial spaces nationwide.',
    },
    Resale: {
      eyebrow: 'FEATURED RESALE PROPERTIES',
      title: 'Discover resale homes worth owning across India',
      subtitle: 'Browse ready-to-move resale homes with clear Owner or Mediator classification.',
    },
    Rent: {
      eyebrow: 'RENTAL HOMES ACROSS INDIA',
      title: 'Find your ideal rental home anywhere in India',
      subtitle: 'Furnished & semi-furnished residences in connected neighbourhoods across Indian cities.',
    },
    Lease: {
      eyebrow: 'COMMERCIAL & LEASE SPACES',
      title: 'Executive spaces & commercial leases across India',
      subtitle: 'Grade-A office suites, shops, showrooms, and commercial spaces for business growth.',
    },
  };

  const currentHero = heroTitles[selectedPurpose] || heroTitles.Buy;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Header />

      <main ref={mainRef} data-local-scroll-reveal className="flex-1">
        <ScrollReveal scope={mainRef} />
        {/* Blue Search Hero Section */}
        <section className={`relative bg-[#087ed9] text-white pt-6 pb-10 ${isSearchFocused ? 'z-[45]' : ''}`}>
          <div className="container-site">
            <nav className="text-white/80 text-xs flex items-center gap-2 font-medium mb-3">
              <Link href="/" className="hover:text-white transition">
                Home
              </Link>
              <span>/</span>
              <span className="text-white/90">{locationSummary}</span>
              <span>/</span>
              <span className="text-white font-semibold">
                {selectedPurpose} Properties
              </span>
            </nav>

            <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 mb-5">
              {BUYER_LISTING_PURPOSES.map((purpose) => {
                const isActive = selectedPurpose === purpose;
                return (
                  <button
                    key={purpose}
                    type="button"
                    onClick={() => updatePurpose(purpose)}
                    className={`px-4 sm:px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer active:scale-95 ${
                      isActive
                        ? 'bg-white text-slate-900 shadow-md font-bold'
                        : 'bg-white/20 text-white hover:bg-white/30 backdrop-blur-xs font-medium'
                    }`}
                  >
                    {purpose}
                  </button>
                );
              })}
            </div>

            <p className="text-[11px] font-bold tracking-[0.2em] text-sky-200 uppercase">
              {currentHero.eyebrow}
            </p>
            <h1 className="text-3xl md:text-4xl font-extrabold text-white mt-1.5 tracking-tight">
              {currentHero.title}
            </h1>
            <p className="text-sm md:text-base text-white/90 mt-1.5 max-w-2xl">
              {currentHero.subtitle}
            </p>

            {/* Search Bar with Live Autocomplete */}
            <form
              onSubmit={handleSearchSubmit}
              className="mt-6 flex flex-col sm:flex-row gap-2.5 max-w-4xl relative z-40"
            >
              <div ref={searchContainerRef} className="flex-1 relative">
                <div className="relative flex items-center bg-white rounded-xl shadow-xs border border-sky-300/40">
                  <Search
                    size={18}
                    className="text-slate-400 absolute left-4 pointer-events-none"
                  />
                  <label className="sr-only" htmlFor="listing-search">Search properties across India</label>
                  <input
                    id="listing-search"
                    ref={searchInputRef}
                    type="text"
                    autoComplete="off"
                    value={searchQuery}
                    onFocus={() => setIsSearchFocused(true)}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setIsSearchFocused(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowDown' && suggestions.length > 0) {
                        e.preventDefault();
                        setIsSearchFocused(true);
                        setActiveSuggIdx((i) => Math.min(suggestions.length - 1, i + 1));
                      } else if (e.key === 'ArrowUp' && suggestions.length > 0) {
                        e.preventDefault();
                        setActiveSuggIdx((i) => Math.max(-1, i - 1));
                      } else if (e.key === 'Escape') {
                        setIsSearchFocused(false);
                        setActiveSuggIdx(-1);
                      }
                    }}
                    placeholder={`Search 3 BHK Villa, Chennai, Tamil Nadu, Swimming Pool, PIN...`}
                    className="w-full pl-11 pr-10 py-3 rounded-xl text-sm text-slate-800 placeholder:text-slate-400 focus:outline-hidden"
                  />

                  {(searchQuery || filterValues.locality || filterValues.pincode) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setAppliedQuery('');
                        setSuggestions([]);
                        const nextFilters: LocalListingFilters = {
                          ...localFilters,
                          locality: '',
                          city: '',
                          pincode: '',
                          localityId: undefined,
                          cityId: undefined,
                        };
                        setFilterValues(nextFilters);
                        setCurrentPage(1);
                        syncStateToUrl(nextFilters, bhk, '', selectedSort, 1);
                        searchInputRef.current?.focus();
                      }}
                      className="absolute right-3 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                      aria-label="Clear search input"
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>

                {isSearchFocused && (
                  <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-2xl shadow-2xl border border-slate-100 p-4 sm:p-5 z-50 text-slate-800 animate-in fade-in slide-in-from-top-2 duration-150">
                    <div className="mb-4">
                      <p className="text-xs font-semibold text-slate-400 mb-2">
                        I&apos;m looking for
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        {STANDARD_PROPERTY_TYPES.map((category) => {
                          const isSelected = filterValues.propertyType === category;
                          return (
                            <button
                              key={category}
                              type="button"
                              onClick={() =>
                                updateType(isSelected ? 'All property types' : category)
                              }
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                                isSelected
                                  ? 'bg-sky-50 text-[#087ed9] border border-sky-200 shadow-xs'
                                  : 'bg-slate-100/80 text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              <span>{category}</span>
                              {isSelected && <X size={12} className="text-[#087ed9]" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {searchQuery.trim().length >= 2 ? (
                      <div>
                        <div className="flex items-center justify-between mb-2 pb-1 border-b border-slate-100">
                          <p className="text-xs font-semibold text-slate-400">
                            Live Suggestions
                          </p>
                          {suggLoading && <Loader2 size={14} className="animate-spin text-[#087ed9]" />}
                        </div>

                        {suggestions.length > 0 ? (
                          <div role="listbox" className="space-y-1 max-h-64 overflow-y-auto pr-1">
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
                                    active
                                      ? 'bg-sky-50 border border-sky-100'
                                      : 'hover:bg-slate-50'
                                  }`}
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    {item.cover_image_url ? (
                                      <img
                                        src={item.cover_image_url}
                                        alt=""
                                        className="w-10 h-10 rounded-lg object-cover shrink-0 border border-slate-200"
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
                                      <p className="text-xs sm:text-sm font-bold text-slate-800 truncate">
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
                                    <span className="text-xs font-bold text-[#087ed9] bg-sky-50 px-2 py-0.5 rounded-md shrink-0 ml-3">
                                      {leaseSafePriceDisplay(item.price_display, filterValues.purpose)}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        ) : !suggLoading ? (
                          <p className="text-xs text-slate-400 py-4 text-center">
                            No instant suggestions. Press Search to search &ldquo;{searchQuery.trim()}&rdquo;.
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
                                  setSearchQuery(item.query);
                                  setIsSearchFocused(false);
                                  setCurrentPage(1);
                                  syncStateToUrl(localFilters, bhk, item.query, selectedSort, 1);
                                }}
                                className="flex items-center justify-between p-2.5 rounded-xl cursor-pointer transition hover:bg-slate-50"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <span className="w-8 h-8 rounded-lg bg-sky-50 text-[#087ed9] flex items-center justify-center shrink-0">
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
                                  aria-label="Remove recent item"
                                >
                                  <X size={13} />
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-400 py-3 text-center">
                            No recent searches
                          </p>
                        )}
                      </div>
                    )}

                    <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                      <span>Use ↑ ↓ keys or click to select · Enter to search</span>
                      <span className="hidden sm:inline">ESC to close</span>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="submit"
                className="bg-white hover:bg-slate-50 text-[#087ed9] font-bold text-xs sm:text-sm px-6 py-3 rounded-xl flex items-center justify-center gap-2 shrink-0 transition shadow-xs cursor-pointer active:scale-95"
              >
                <Search size={16} strokeWidth={2.5} />
                <span>Search</span>
              </button>

              <button
                type="button"
                onClick={handleReset}
                title="Reset all filters"
                className="bg-white/15 hover:bg-white/25 text-white font-medium text-xs sm:text-sm px-4 py-3 rounded-xl flex items-center justify-center gap-1.5 shrink-0 transition backdrop-blur-xs cursor-pointer active:scale-95"
              >
                <RotateCcw size={14} />
                <span>Reset</span>
              </button>
            </form>
          </div>
        </section>

        {/* Filter Toolbar Bar */}
        <section className="bg-white border-b border-slate-200 sticky top-[72px] z-40 shadow-xs">
          <div className="container-site py-3">
            <div
              role="group"
              aria-label="Property filters"
              data-property-filters
              className="flex flex-wrap items-center gap-2 sm:gap-2.5 xl:justify-between xl:gap-3 [&_select]:max-w-full"
            >
              <div className="contents xl:flex xl:max-w-full xl:flex-wrap xl:items-center xl:gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsFilterModalOpen(true)}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer border shadow-2xs active:scale-95 ${
                    activeFiltersCount > 0
                      ? 'bg-sky-50 text-[#087ed9] border-sky-300 ring-2 ring-sky-100'
                      : 'bg-white text-slate-800 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <SlidersHorizontal size={14} className={activeFiltersCount > 0 ? 'text-[#087ed9]' : 'text-slate-600'} />
                  <span>All Filters</span>
                  {activeFiltersCount > 0 && (
                    <span className="w-5 h-5 rounded-full bg-[#087ed9] text-white flex items-center justify-center text-[10px] font-extrabold ml-0.5">
                      {activeFiltersCount}
                    </span>
                  )}
                </button>

                <span className="hidden h-5 w-px bg-slate-200 xl:inline-block" />

                {/* Purpose Dropdown */}
                <div className="relative min-w-0 max-w-full">
                  <select
                    value={filterValues.purpose}
                    onChange={(e) => updatePurpose(e.target.value as BuyerListingPurpose)}
                    aria-label="Filter by purpose"
                    className="appearance-none bg-sky-50 border border-sky-200 text-[#087ed9] font-bold rounded-lg pl-3 pr-7 py-2 text-xs cursor-pointer"
                  >
                    {BUYER_LISTING_PURPOSES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={13}
                    className="text-[#087ed9] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                </div>

                {/* State & District Autocomplete Filters */}
                <StateDistrictFilter
                  compact
                  state={filterValues.state}
                  district={filterValues.district}
                  onChangeState={updateStateFilter}
                  onChangeDistrict={updateDistrictFilter}
                />

                {/* Property Type Dropdown (Standardized 7 types) */}
                <div className="relative min-w-0 max-w-full">
                  <select
                    value={filterValues.propertyType}
                    onChange={(e) => updateType(e.target.value)}
                    aria-label="Filter by property type"
                    className="appearance-none bg-white border border-slate-200 rounded-lg pl-3 pr-7 py-2 text-xs font-medium text-slate-700 hover:border-slate-300 cursor-pointer"
                  >
                    {SEARCH_PROPERTY_TYPE_OPTIONS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={13}
                    className="text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                </div>

                {/* BHK Dropdown */}
                <div className="relative min-w-0 max-w-full">
                  <select
                    value={selectedBhk}
                    onChange={(e) => updateBhk(e.target.value)}
                    aria-label="Filter by BHK"
                    className="appearance-none bg-white border border-slate-200 rounded-lg pl-3 pr-7 py-2 text-xs font-medium text-slate-700 hover:border-slate-300 cursor-pointer"
                  >
                    <option value="any">Any BHK</option>
                    <option value="1">1 BHK</option>
                    <option value="2">2 BHK</option>
                    <option value="3">3 BHK</option>
                    <option value="4">4 BHK</option>
                    <option value="4+">4+ BHK</option>
                    <option value="5">5+ BHK</option>
                    {filterValues.bhk.length > 1 && (
                      <option value="multi" disabled>
                        {filterValues.bhk.length} BHKs selected
                      </option>
                    )}
                  </select>
                  <ChevronDown
                    size={13}
                    className="text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                </div>

                {/* Budget Dropdown */}
                <div className="relative min-w-0 max-w-full">
                  <select
                    value={filterValues.budget}
                    onChange={(e) => updateBudget(e.target.value)}
                    aria-label="Filter by budget"
                    className="appearance-none bg-white border border-slate-200 rounded-lg pl-3 pr-7 py-2 text-xs font-medium text-slate-700 hover:border-slate-300 cursor-pointer"
                  >
                    {activeBudgetOptions.map((b) => (
                      <option key={b.value} value={b.value}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={13}
                    className="text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                </div>
              </div>

              {/* Right Sort Dropdown */}
              <div className="relative min-w-0 max-w-full sm:ml-auto">
                <select
                  value={selectedSort}
                  onChange={(e) => updateSort(e.target.value as SearchSortValue)}
                  aria-label="Sort properties"
                  className="appearance-none bg-white border border-slate-200 rounded-lg pl-3 pr-7 py-2 text-xs font-medium text-slate-700 hover:border-slate-300 cursor-pointer"
                >
                  {sortOptions.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={13}
                  className="text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                />
              </div>
            </div>

            {/* Active Filter Chips Bar */}
            {(activeFiltersCount > 0 || searchQuery.trim().length > 0) && (
              <div className="pt-3 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-slate-400 text-[11px] font-semibold mr-1">Active:</span>

                {searchQuery.trim() && (
                  <span className="inline-flex max-w-full items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 text-[#087ed9] border border-sky-200 font-medium">
                    <span className="min-w-0 [overflow-wrap:anywhere]">&ldquo;{searchQuery.trim()}&rdquo;</span>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setCurrentPage(1);
                        syncStateToUrl(localFilters, bhk, '', selectedSort, 1);
                      }}
                      className="hover:text-red-500 cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                  </span>
                )}

                {filterValues.state && (
                  <span className="inline-flex max-w-full items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 text-[#087ed9] border border-sky-200 font-medium">
                    <span>State: {filterValues.state}</span>
                    <button type="button" onClick={() => removeSingleFilter('state')} className="hover:text-red-500 cursor-pointer">
                      <X size={12} />
                    </button>
                  </span>
                )}

                {filterValues.district && (
                  <span className="inline-flex max-w-full items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 text-[#087ed9] border border-sky-200 font-medium">
                    <span>District: {filterValues.district}</span>
                    <button type="button" onClick={() => removeSingleFilter('district')} className="hover:text-red-500 cursor-pointer">
                      <X size={12} />
                    </button>
                  </span>
                )}

                {filterValues.locality && (
                  <span className="inline-flex max-w-full items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 text-[#087ed9] border border-sky-200 font-medium">
                    <span className="min-w-0 [overflow-wrap:anywhere]">{filterValues.locality}</span>
                    <button type="button" onClick={() => removeSingleFilter('locality')} className="hover:text-red-500 cursor-pointer">
                      <X size={12} />
                    </button>
                  </span>
                )}

                {filterValues.propertyType !== 'All property types' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 text-[#087ed9] border border-sky-200 font-medium">
                    <span>{filterValues.propertyType}</span>
                    <button type="button" onClick={() => removeSingleFilter('propertyType')} className="hover:text-red-500 cursor-pointer">
                      <X size={12} />
                    </button>
                  </span>
                )}

                {filterValues.bhk.map((b) => (
                  <span key={b} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 text-[#087ed9] border border-sky-200 font-medium">
                    <span>{b === '5' ? '5+ BHK' : `${b} BHK`}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${b === '5' ? '5+' : b} BHK filter`}
                      onClick={() => removeSingleFilter('bhk', b)}
                      className="hover:text-red-500 cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}

                {(filterValues.budget !== 'any' || filterValues.customMinPrice || filterValues.customMaxPrice) && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 text-[#087ed9] border border-sky-200 font-medium">
                    <span>
                      {activeBudgetOptions.find((b) => b.value === filterValues.budget)?.label ||
                        (filterValues.customMinPrice && filterValues.customMaxPrice
                          ? `₹${filterValues.customMinPrice.toLocaleString('en-IN')} – ₹${filterValues.customMaxPrice.toLocaleString('en-IN')}`
                          : filterValues.customMinPrice
                            ? `Above ₹${filterValues.customMinPrice.toLocaleString('en-IN')}`
                            : filterValues.customMaxPrice
                              ? `Under ₹${filterValues.customMaxPrice.toLocaleString('en-IN')}`
                              : filterValues.budget)}
                    </span>
                    <button type="button" onClick={() => removeSingleFilter('budget')} className="hover:text-red-500 cursor-pointer">
                      <X size={12} />
                    </button>
                  </span>
                )}

                {filterValues.furnishing.map((f) => (
                  <span key={f} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 text-[#087ed9] border border-sky-200 font-medium">
                    <span>{f}</span>
                    <button type="button" onClick={() => removeSingleFilter('furnishing', f)} className="hover:text-red-500 cursor-pointer">
                      <X size={12} />
                    </button>
                  </span>
                ))}

                {filterValues.facing.map((fc) => (
                  <span key={fc} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 text-[#087ed9] border border-sky-200 font-medium">
                    <span>{fc} Facing</span>
                    <button type="button" onClick={() => removeSingleFilter('facing', fc)} className="hover:text-red-500 cursor-pointer">
                      <X size={12} />
                    </button>
                  </span>
                ))}

                {filterValues.badges.map((b) => (
                  <span key={b} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 text-[#087ed9] border border-sky-200 font-medium">
                    <span>{b}</span>
                    <button type="button" onClick={() => removeSingleFilter('badge', b)} className="hover:text-red-500 cursor-pointer">
                      <X size={12} />
                    </button>
                  </span>
                ))}

                {filterValues.amenities.map((a) => (
                  <span key={a} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 text-[#087ed9] border border-sky-200 font-medium">
                    <span className="capitalize">{a}</span>
                    <button type="button" onClick={() => removeSingleFilter('amenity', a)} className="hover:text-red-500 cursor-pointer">
                      <X size={12} />
                    </button>
                  </span>
                ))}

                {filterValues.verifiedOnly && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
                    <span>Verified Only</span>
                    <button type="button" onClick={() => removeSingleFilter('verified')} className="hover:text-red-500 cursor-pointer">
                      <X size={12} />
                    </button>
                  </span>
                )}

                <button
                  type="button"
                  onClick={handleReset}
                  className="text-xs font-semibold text-[#087ed9] hover:underline ml-1 cursor-pointer"
                >
                  Clear all
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Results Section */}
        <section className="container-site py-8">
          <div className="mb-6 flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <h2 className="min-w-0 text-base sm:text-lg font-bold text-slate-900 [overflow-wrap:anywhere]">
              {totalCount > 0 ? totalCount : filteredProperties.length} {selectedPurpose} properties in {locationSummary}
            </h2>
            <p className="text-xs text-slate-400">
              Verified property listings across India on Restamp
            </p>
          </div>

          {isLoadingProperties ? (
            <div className="py-16 flex items-center justify-center">
              <Loader2 className="w-7 h-7 animate-spin text-[#087ed9]" />
            </div>
          ) : filteredProperties.length > 0 ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredProperties.map((property) => (
                  <div key={property.id} className="h-full">
                    <PropertyCard property={property} />
                  </div>
                ))}
              </div>

              {totalPages > 1 && (
                <div className="mt-10 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => handlePageChange(currentPage - 1)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ChevronLeft size={14} />
                    Previous
                  </button>
                  <span className="text-xs font-semibold text-slate-600 px-3">
                    Page {currentPage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => handlePageChange(currentPage + 1)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    Next
                    <ChevronRight size={14} />
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center max-w-lg mx-auto my-12 shadow-xs">
              <Search size={40} className="text-slate-300 mx-auto mb-3" />
              <h3 className="text-lg font-bold text-slate-900">No properties found</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
                Try loosening your filters or searching another state, district, or property type.
              </p>
              <button
                onClick={handleReset}
                className="mt-5 inline-flex items-center gap-1.5 bg-[#087ed9] hover:bg-sky-600 text-white text-xs font-semibold px-4 h-11 rounded-lg transition cursor-pointer"
              >
                <RotateCcw size={14} />
                <span>Reset all filters</span>
              </button>
            </div>
          )}
        </section>
      </main>

      {/* Contact Enquiry Modal */}
      {selectedProperty && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 sm:p-7 relative shadow-2xl border border-slate-100">
            <button
              onClick={() => setSelectedProperty(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 p-1 rounded-full hover:bg-slate-100 transition cursor-pointer"
              aria-label="Close modal"
            >
              <X size={20} />
            </button>

            {contactSubmitted ? (
              <div className="py-8 text-center">
                <CheckCircle2 size={48} className="text-emerald-500 mx-auto mb-3" />
                <h3 className="text-xl font-bold text-slate-900">Enquiry Received!</h3>
                <p className="text-sm text-slate-500 mt-2">
                  The owner for <strong className="text-slate-800">{selectedProperty.name}</strong> will contact you shortly.
                </p>
              </div>
            ) : (
              <div>
                <p className="eyebrow text-[#087ed9]">CONNECT WITH OWNER</p>
                <h3 className="text-xl font-bold text-slate-900 mt-1">
                  Enquire about {selectedProperty.name}
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  {selectedProperty.bhk} · {selectedProperty.address || selectedProperty.propertyType} · {selectedProperty.price}
                </p>

                <form onSubmit={handleEnquirySubmit} className="mt-5 space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Arun Kumar"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-hidden focus:border-[#087ed9]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Phone Number *
                      </label>
                      <input
                        type="tel"
                        required
                        placeholder="+91 98765 43210"
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-hidden focus:border-[#087ed9]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Email Address
                      </label>
                      <input
                        type="email"
                        placeholder="arun@example.com"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-hidden focus:border-[#087ed9]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Message
                    </label>
                    <textarea
                      rows={3}
                      value={formData.message}
                      onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                      className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-hidden focus:border-[#087ed9] resize-none"
                    />
                  </div>

                  <div className="pt-2 flex items-center justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedProperty(null)}
                      className="px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center px-5 h-11 text-xs font-semibold text-white bg-[#087ed9] hover:bg-sky-600 rounded-lg transition shadow-sm cursor-pointer"
                    >
                      Send Enquiry
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Full Filters Popup Modal */}
      <FullFiltersModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        filters={filterValues}
        onApply={({ bhk: selections, ...newFilters }) => {
          setFilterValues(newFilters);
          setCurrentPage(1);
          syncStateToUrl(newFilters, selections, searchQuery, selectedSort, 1);
        }}
        onReset={() => {
          const resetFilters: LocalListingFilters = {
            ...initialListingFilters,
            purpose: filterValues.purpose,
          };
          setFilterValues(resetFilters);
          setCurrentPage(1);
          syncStateToUrl(resetFilters, [], searchQuery, selectedSort, 1);
        }}
        allProperties={backendProperties}
      />

      <Footer />
    </div>
  );
}
