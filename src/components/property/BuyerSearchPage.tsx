"use client";

import { useState, useMemo, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import {
  Search,
  RotateCcw,
  SlidersHorizontal,
  ChevronDown,
  X,
  CheckCircle2,
  Home,
  Building2,
  MapPin,
  Briefcase,
} from 'lucide-react';
import { searchListings, type ListingSearch } from '@/lib/api/buyer';
import { errorMessage } from '@/lib/api/client';
import { cardToProperty } from '@/lib/api/mappers';
import { getBuyerBhkRequest, parseBuyerBhkQuery, setBuyerBhkQuery } from '@/lib/buyerListingBhk';
import { BUYER_LISTING_PURPOSES, parseBuyerListingPurpose, type BuyerListingPurpose } from '@/lib/buyerListingPurpose';
import { submitEnquiry } from '@/lib/buyerEnquiry';
import { toast } from '@/lib/notify';
import { ScrollReveal } from '@/components/common/ScrollReveal';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import PropertyCard from '@/components/property/PropertyCard';
import FullFiltersModal, {
  initialFilterValues,
  countActiveFilters,
  filterPropertiesWithValues,
  useChennaiLocalityOptions,
} from '@/components/property/FullFiltersModal';
import type { Property } from '@/data/properties';

const DEAL_BY_PURPOSE: Record<string, ListingSearch['deal']> = { Buy: 'BUY', Resale: 'RESALE', Rent: 'RENT', Lease: 'LEASE' };
const { bhk: _initialBhk, ...initialListingFilters } = initialFilterValues;
type LocalListingFilters = typeof initialListingFilters;

const propertyTypes = [
  'All property types',
  'Home',
  'Apartments',
  'Villas',
  'Plots',
  'Land',
  'Commercial',
];

const BACKEND_TYPE_BY_UI: Record<string, ListingSearch['property_type']> = {
  Home: 'HOME_VILLA',
  Apartments: 'APARTMENT',
  Villas: 'VILLA',
  Plots: 'PLOT',
  Land: 'AGRICULTURAL_LAND',
  Commercial: 'COMMERCIAL',
};

const BACKEND_STATUS_BY_BADGE: Record<string, ListingSearch['construction_status']> = {
  'Ready to Move': 'READY_TO_MOVE',
  'Under Construction': 'UNDER_CONSTRUCTION',
  'New Launch': 'NEW_LAUNCH',
};

const BACKEND_FURNISHING_BY_UI: Record<string, ListingSearch['furnishing']> = {
  'Fully Furnished': 'FURNISHED',
  'Semi-Furnished': 'SEMI_FURNISHED',
  Unfurnished: 'UNFURNISHED',
};

function normalizeTypeParam(raw: string | null): string {
  const v = (raw || '').trim().toLowerCase();
  if (!v || v === 'all property types') return 'All property types';
  if (v === 'apartment' || v === 'apartments') return 'Apartments';
  if (v === 'villa' || v === 'villas') return 'Villas';
  if (v === 'house' || v === 'home' || v === 'home_villa' || v === 'all residential') return 'Home';
  if (v === 'plot' || v === 'plots') return 'Plots';
  if (v === 'land' || v === 'agricultural_land') return 'Land';
  if (v === 'commercial') return 'Commercial';
  return 'All property types';
}

function normalizeStatusParam(raw: string | null): string[] {
  const v = (raw || '').trim().toLowerCase();
  if (!v) return [];
  if (v === 'ready' || v === 'ready_to_move' || v === 'ready to move') return ['Ready to Move'];
  if (v === 'ongoing' || v === 'under_construction' || v === 'under construction') return ['Under Construction'];
  if (v === 'new' || v === 'new_launch' || v === 'new launch') return ['New Launch'];
  return [];
}

function normalizeFurnishingParam(raw: string | null): string[] {
  const v = (raw || '').trim().toLowerCase();
  if (!v) return [];
  if (v === 'furnished' || v === 'full' || v === 'fully furnished') return ['Fully Furnished'];
  if (v === 'semi_furnished' || v === 'semi-furnished' || v === 'semi') return ['Semi-Furnished'];
  if (v === 'unfurnished') return ['Unfurnished'];
  return [];
}

function matchBudgetPreset(purpose: BuyerListingPurpose, minPrice?: number, maxPrice?: number): string {
  if (minPrice === undefined && maxPrice === undefined) return 'any';
  if (purpose === 'Lease') {
    // Lease amounts are one-time totals, not monthly rent.
    if (minPrice === undefined && maxPrice === 500000) return 'lease-under-5l';
    if (minPrice === 500000 && maxPrice === 1000000) return 'lease-5l-10l';
    if (minPrice === 1000000 && maxPrice === 2500000) return 'lease-10l-25l';
    if (minPrice === 2500000 && maxPrice === undefined) return 'lease-above-25l';
  } else if (purpose === 'Rent') {
    if (minPrice === undefined && maxPrice === 25000) return 'under-25k';
    if (minPrice === 25000 && maxPrice === 50000) return '25k-50k';
    if (minPrice === 50000 && maxPrice === 100000) return '50k-1l';
    if (minPrice === 100000 && maxPrice === undefined) return 'above-1l';
    if (minPrice === undefined && maxPrice === 30000) return 'under-30k';
    if (minPrice === 30000 && maxPrice === 60000) return '30k-60k';
    if (minPrice === 60000 && maxPrice === 150000) return '60k-1.5l';
    if (minPrice === 150000 && maxPrice === undefined) return 'above-1.5l';
  } else {
    if (minPrice === undefined && maxPrice === 3000000) return 'under-30l';
    if (minPrice === 3000000 && maxPrice === 5000000) return '30l-50l';
    if (minPrice === 5000000 && maxPrice === 15000000) return '50l-1.5cr';
    if (minPrice === 15000000 && maxPrice === undefined) return 'above-1.5cr';
    if (minPrice === undefined && maxPrice === 5000000) return 'under-50l';
    if (minPrice === 5000000 && maxPrice === 10000000) return '50l-1cr';
    if (minPrice === 10000000 && maxPrice === 20000000) return '1cr-2cr';
    if (minPrice === 20000000 && maxPrice === undefined) return 'above-2cr';
    if (minPrice === undefined && maxPrice === 7500000) return 'under-75l';
    if (minPrice === 7500000 && maxPrice === 12500000) return '75l-1.25cr';
    if (minPrice === 12500000 && maxPrice === 20000000) return '1.25cr-2cr';
    if (minPrice === 20000000 && maxPrice === 50000000) return '2cr-5cr';
    if (minPrice === 50000000 && maxPrice === undefined) return 'above-5cr';
  }
  return 'any';
}

function budgetBoundsRupees(budget: string, customMin?: number, customMax?: number): { min?: number; max?: number } {
  if (customMin !== undefined || customMax !== undefined) {
    return { min: customMin, max: customMax };
  }
  const map: Record<string, { min?: number; max?: number }> = {
    'under-30l': { max: 3000000 },
    '30l-50l': { min: 3000000, max: 5000000 },
    '50l-1.5cr': { min: 5000000, max: 15000000 },
    'above-1.5cr': { min: 15000000 },
    'under-50l': { max: 5000000 },
    '50l-1cr': { min: 5000000, max: 10000000 },
    '1cr-2cr': { min: 10000000, max: 20000000 },
    'above-2cr': { min: 20000000 },
    'under-75l': { max: 7500000 },
    '75l-1.25cr': { min: 7500000, max: 12500000 },
    '1.25cr-2cr': { min: 12500000, max: 20000000 },
    '2cr-5cr': { min: 20000000, max: 50000000 },
    'above-5cr': { min: 50000000 },
    'under-25k': { max: 25000 },
    '25k-50k': { min: 25000, max: 50000 },
    '50k-1l': { min: 50000, max: 100000 },
    'above-1l': { min: 100000 },
    'under-30k': { max: 30000 },
    '30k-60k': { min: 30000, max: 60000 },
    '60k-1.5l': { min: 60000, max: 150000 },
    'above-1.5l': { min: 150000 },
    'lease-under-5l': { max: 500000 },
    'lease-5l-10l': { min: 500000, max: 1000000 },
    'lease-10l-25l': { min: 1000000, max: 2500000 },
    'lease-above-25l': { min: 2500000 },
  };
  return map[budget] || {};
}

function parseUrlFilters(sp: { get: (key: string) => string | null }): LocalListingFilters {
  const purpose = parseBuyerListingPurpose(sp.get('purpose'));
  const rawLoc = sp.get('locality') || sp.get('city') || 'All Chennai';
  const locality = rawLoc && rawLoc !== 'All cities' && rawLoc !== 'Chennai' ? rawLoc : 'All Chennai';
  const rawMin = sp.get('minPrice');
  const rawMax = sp.get('maxPrice');
  const minPrice = rawMin && Number.isFinite(Number(rawMin)) ? Number(rawMin) : undefined;
  const maxPrice = rawMax && Number.isFinite(Number(rawMax)) ? Number(rawMax) : undefined;
  const preset = matchBudgetPreset(purpose, minPrice, maxPrice);

  return {
    ...initialListingFilters,
    purpose,
    city: 'Chennai',
    locality,
    propertyType: normalizeTypeParam(sp.get('type')),
    budget: preset,
    customMinPrice: preset === 'any' ? minPrice : undefined,
    customMaxPrice: preset === 'any' ? maxPrice : undefined,
    furnishing: normalizeFurnishingParam(sp.get('furnished')),
    badges: normalizeStatusParam(sp.get('status')),
  };
}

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

const sortOptions = [
  { label: 'Recommended', value: 'recommended' },
  { label: 'Price: Low to High', value: 'price-asc' },
  { label: 'Price: High to Low', value: 'price-desc' },
  { label: 'Newest First', value: 'newest' },
];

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

  const initialQuery = searchParams.get('q') || '';
  const [localFilters, setFilterValues] = useState(() => parseUrlFilters(searchParams));
  const filterValues = useMemo(() => ({ ...localFilters, bhk }), [localFilters, bhk]);

  // Backend properties state
  const [backendProperties, setBackendProperties] = useState<Property[]>([]);
  const [isLoadingProperties, setIsLoadingProperties] = useState(true);
  const [isSendingEnquiry, setIsSendingEnquiry] = useState(false);

  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [selectedSort, setSelectedSort] = useState('recommended');

  const selectedPurpose = filterValues.purpose;
  const selectedLocality = filterValues.locality || 'All Chennai';
  const localityOptions = useChennaiLocalityOptions(filterValues.locality);
  const selectedType = filterValues.propertyType;
  const selectedBhk = filterValues.bhk.length === 1 ? filterValues.bhk[0] : (filterValues.bhk.length > 1 ? 'multi' : 'any');
  const selectedBudget = filterValues.budget;

  // Contact Modal State
  const [selectedProperty, setSelectedProperty] = useState<Property | null>(null);
  const [contactSubmitted, setContactSubmitted] = useState(false);
  const [formData, setFormData] = useState({ name: '', phone: '', email: '', message: '' });

  // Search Experience Suggestion Dropdown State
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [recentSearches, setRecentSearches] = useState<
    Array<{ id: number; title: string; subtitle: string; category?: string; query: string; icon: string }>
  >([]);

  // Click outside and Escape key listener
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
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

  // A BHK-only history change must keep the filters applied locally.
  useEffect(() => {
    const params = new URLSearchParams(filtersQueryKey);
    setSearchQuery(params.get('q') || '');
    setFilterValues(parseUrlFilters(params));
  }, [filtersQueryKey]);

  useEffect(() => {
    if (rawBhk === null || rawBhk === bhk.join(',')) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('bhk') !== rawBhk) return;

    setBuyerBhkQuery(url.searchParams, bhk);
    window.history.replaceState(null, '', url);
  }, [rawBhk, bhk]);

  // Listings come only from the backend (GET /buyer/listings, public, verified + available only).
  const backendLocality =
    filterValues.locality && filterValues.locality !== 'All Chennai' && filterValues.locality !== 'All localities'
      ? filterValues.locality
      : undefined;
  const backendQuery = searchQuery.trim() || undefined;
  const backendSort: ListingSearch['sort'] =
    selectedSort === 'price-asc' ? 'price_asc' : selectedSort === 'price-desc' ? 'price_desc' : 'relevance';
  const backendPropertyType = BACKEND_TYPE_BY_UI[filterValues.propertyType];
  const backendBounds = budgetBoundsRupees(filterValues.budget, filterValues.customMinPrice, filterValues.customMaxPrice);
  const backendMinPricePaise = backendBounds.min !== undefined ? Math.round(backendBounds.min * 100) : undefined;
  const backendMaxPricePaise = backendBounds.max !== undefined ? Math.round(backendBounds.max * 100) : undefined;
  const { bedrooms: backendBedrooms, bedrooms_min: backendBedroomsMin } = getBuyerBhkRequest(bhk);
  const backendConstructionStatus =
    filterValues.badges.length === 1 ? BACKEND_STATUS_BY_BADGE[filterValues.badges[0]] : undefined;
  const backendFurnishing =
    filterValues.furnishing.length === 1 ? BACKEND_FURNISHING_BY_UI[filterValues.furnishing[0]] : undefined;

  useEffect(() => {
    const controller = new AbortController();
    setIsLoadingProperties(true);
    searchListings(
      {
        deal: DEAL_BY_PURPOSE[selectedPurpose],
        property_type: backendPropertyType,
        locality: backendLocality,
        q: backendQuery,
        bedrooms: backendBedrooms,
        bedrooms_min: backendBedroomsMin,
        min_price_paise: backendMinPricePaise,
        max_price_paise: backendMaxPricePaise,
        construction_status: backendConstructionStatus,
        furnishing: backendFurnishing,
        sort: backendSort,
      },
      1,
      100,
      controller.signal,
    )
      .then((page) => {
        if (controller.signal.aborted) return;
        setBackendProperties(page.items.map(cardToProperty));
        setIsLoadingProperties(false);
      })
      .catch((e) => {
        if (controller.signal.aborted) return;
        setBackendProperties([]);
        setIsLoadingProperties(false);
        toast.error(errorMessage(e, 'Could not load properties. Please try again.'));
      });
    return () => controller.abort();
  }, [
    selectedPurpose,
    backendPropertyType,
    backendLocality,
    backendQuery,
    backendBedrooms,
    backendBedroomsMin,
    backendMinPricePaise,
    backendMaxPricePaise,
    backendConstructionStatus,
    backendFurnishing,
    backendSort,
  ]);

  const baseRoute = pathname?.startsWith('/rent')
    ? '/rent'
    : pathname?.startsWith('/resale')
    ? '/resale'
    : '/buy';

  // Submit search query
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (trimmed) {
      setRecentSearches((prev) => {
        const deduped = prev.filter((item) => item.query.toLowerCase() !== trimmed.toLowerCase());
        return [
          {
            id: Date.now(),
            title: trimmed,
            subtitle: `${selectedPurpose} in ${selectedLocality === 'All Chennai' ? 'Chennai' : selectedLocality}`,
            query: trimmed,
            icon: 'map-pin',
          },
          ...deduped,
        ].slice(0, 5);
      });
    }
    const params = new URLSearchParams(searchParams.toString());
    if (trimmed) {
      params.set('q', trimmed);
    } else {
      params.delete('q');
    }
    const qs = params.toString();
    router.replace(qs ? `${baseRoute}?${qs}` : baseRoute);
  };

  // Filter helper setters
  const updatePurpose = (purpose: BuyerListingPurpose) => {
    setFilterValues((prev) => ({
      ...prev,
      purpose,
      budget: 'any',
      customMinPrice: undefined,
      customMaxPrice: undefined,
    }));
    const params = new URLSearchParams(searchParams.toString());
    params.delete('minPrice');
    params.delete('maxPrice');
    if (purpose === 'Rent') {
      params.delete('purpose');
      const qs = params.toString();
      router.replace(qs ? `/rent?${qs}` : '/rent');
      return;
    }
    if (purpose === 'Resale') {
      params.delete('purpose');
      const qs = params.toString();
      router.replace(qs ? `/resale?${qs}` : '/resale');
      return;
    }
    if (purpose === 'Buy') {
      params.delete('purpose');
      const qs = params.toString();
      router.replace(qs ? `/buy?${qs}` : '/buy');
      return;
    }
    params.set('purpose', purpose);
    router.replace(`/buy?${params.toString()}`);
  };

  const updateLocality = (locality: string) => {
    setFilterValues((prev) => ({ ...prev, locality, city: 'Chennai' }));
  };

  const updateType = (propertyType: string) => {
    setFilterValues((prev) => ({ ...prev, propertyType }));
  };

  const updateBhkQuery = (selections: string[]) => {
    const url = new URL(window.location.href);
    if ((url.searchParams.get('bhk') ?? '') === selections.join(',')) return;

    setBuyerBhkQuery(url.searchParams, selections);
    // Keep the current page and its other filter state while creating a Back entry.
    window.history.pushState(null, '', url);
  };

  const updateBhk = (value: string) => updateBhkQuery(value === 'any' ? [] : [value]);

  const updateBudget = (budget: string) => {
    setFilterValues((prev) => ({
      ...prev,
      budget,
      customMinPrice: undefined,
      customMaxPrice: undefined,
    }));
  };

  // Reset all filters
  const handleReset = () => {
    setSearchQuery('');
    setSelectedSort('recommended');
    setFilterValues({
      ...initialListingFilters,
      purpose: filterValues.purpose,
    });
    if (baseRoute === '/rent' || baseRoute === '/resale' || filterValues.purpose === 'Buy') {
      router.replace(baseRoute);
    } else {
      router.replace(`/buy?purpose=${filterValues.purpose}`);
    }
  };

  const removeSingleFilter = (type: string, value?: string) => {
    if (type === 'bhk') {
      updateBhkQuery(bhk.filter((selection) => selection !== value));
      return;
    }
    setFilterValues((prev) => {
      switch (type) {
        case 'locality':
        case 'city':
          return { ...prev, locality: 'All Chennai', city: 'Chennai' };
        case 'propertyType':
          return { ...prev, propertyType: 'All property types' };
        case 'budget':
          return { ...prev, budget: 'any', customMinPrice: undefined, customMaxPrice: undefined };
        case 'furnishing':
          return { ...prev, furnishing: prev.furnishing.filter((f) => f !== value) };
        case 'facing':
          return { ...prev, facing: prev.facing.filter((fc) => fc !== value) };
        case 'badge':
          return { ...prev, badges: prev.badges.filter((b) => b !== value) };
        case 'amenity':
          return { ...prev, amenities: prev.amenities.filter((a) => a !== value) };
        case 'verified':
          return { ...prev, verifiedOnly: false };
        default:
          return prev;
      }
    });
  };

  const activeFiltersCount = useMemo(() => countActiveFilters(filterValues), [filterValues]);

  // Select Budget Options based on Purpose
  const activeBudgetOptions =
    filterValues.purpose === 'Lease'
      ? leaseBudgetOptions
      : filterValues.purpose === 'Rent'
      ? rentBudgetOptions
      : filterValues.purpose === 'Resale'
      ? resaleBudgetOptions
      : buyBudgetOptions;

  // Filter properties with full filter values + search query + sort
  const filteredProperties = useMemo(() => {
    // Text search and price sort were already applied by the backend.
    const list = filterPropertiesWithValues(backendProperties, filterValues);
    // The backend has no "newest" sort; listing ids increase as listings are created.
    return selectedSort === 'newest' ? [...list].sort((a, b) => b.id - a.id) : list;
  }, [backendProperties, filterValues, selectedSort]);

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
    // POST /buyer/enquiries with the message the buyer wrote; success only after the backend accepts.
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
      eyebrow: 'PROPERTIES IN CHENNAI',
      title: 'Find a place to call your own in Chennai',
      subtitle: 'Explore new launches, beach villas and apartments listed on Restamp across Chennai.',
    },
    Resale: {
      eyebrow: 'FEATURED CHENNAI RESALE PROPERTIES',
      title: 'Discover homes worth owning in Chennai',
      subtitle: 'Browse ready-to-move resale homes listed across Chennai.',
    },
    Rent: {
      eyebrow: 'RENTAL HOMES IN CHENNAI',
      title: 'Find your ideal rental home in Chennai',
      subtitle: 'Furnished & semi-furnished residences in prime, well-connected Chennai neighborhoods.',
    },
    Lease: {
      eyebrow: 'COMMERCIAL & LEASE SPACES IN CHENNAI',
      title: 'Executive spaces & commercial leases in Chennai',
      subtitle: 'Grade-A office suites, tech hubs and commercial spaces across Chennai for business growth.',
    },
  };

  const currentHero = heroTitles[selectedPurpose] || heroTitles.Buy;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Header />

      <main ref={mainRef} data-local-scroll-reveal className="flex-1">
        <ScrollReveal scope={mainRef} />
        {/* Blue Search Hero Section */}
        <section className={`relative bg-[#087ed9] text-white pt-6 pb-10 ${isSearchFocused ? "z-[45]" : ""}`}>
          <div className="container-site">
            {/* Breadcrumb */}
            <nav className="text-white/80 text-xs flex items-center gap-2 font-medium mb-3">
              <Link href="/" className="hover:text-white transition">
                Home
              </Link>
              <span>/</span>
              <span className="text-white/90">Chennai</span>
              <span>/</span>
              <span className="text-white font-semibold">
                {selectedPurpose} Properties
              </span>
            </nav>

            {/* Purpose Tabs: Buy, Resale, Rent, Lease */}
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

            {/* Title & Subtitle */}
            <p className="text-[11px] font-bold tracking-[0.2em] text-sky-200 uppercase">
              {currentHero.eyebrow}
            </p>
            <h1 className="text-3xl md:text-4xl font-extrabold text-white mt-1.5 tracking-tight">
              {currentHero.title}
            </h1>
            <p className="text-sm md:text-base text-white/90 mt-1.5 max-w-2xl">
              {currentHero.subtitle}
            </p>

            {/* Search Bar & Action Buttons with Search Down Suggestion Dropdown */}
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
                  <label className="sr-only" htmlFor="listing-search">Search Chennai properties</label>
                  <input
                    id="listing-search"
                    autoComplete="off"
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onFocus={() => setIsSearchFocused(true)}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setIsSearchFocused(true);
                    }}
                    placeholder={`Search Chennai locality (e.g. Alwarpet, Velachery, ECR, Anna Nagar) or ${selectedPurpose.toLowerCase()} property...`}
                    className="w-full pl-11 pr-10 py-3 rounded-xl text-sm text-slate-800 placeholder:text-slate-400 focus:outline-hidden"
                  />

                  {/* Right Clear Icon */}
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        searchInputRef.current?.focus();
                      }}
                      className="absolute right-3 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                      aria-label="Clear search input"
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>

                {/* Search Down Suggestion Dropdown (matching reference UI) */}
                {isSearchFocused && (
                  <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-2xl shadow-2xl border border-slate-100 p-4 sm:p-5 z-50 text-slate-800 animate-in fade-in slide-in-from-top-2 duration-150">
                    {/* SECTION 1: "I'm looking for" */}
                    <div className="mb-4">
                      <p className="text-xs font-semibold text-slate-400 mb-2">
                        I&apos;m looking for
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        {['Home', 'Apartments', 'Villas', 'Plots', 'Commercial'].map((category) => {
                          const isSelected = selectedType === category;
                          return (
                            <button
                              key={category}
                              type="button"
                              onClick={() => {
                                if (isSelected) {
                                  updateType('All property types');
                                } else {
                                  updateType(category);
                                }
                              }}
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

                    {/* SECTION 2: Dynamic Content */}
                    {searchQuery.trim().length > 0 ? (
                      /* Live Property & Locality Matches */
                      <div>
                        <div className="flex items-center justify-between mb-2 pb-1 border-b border-slate-100">
                          <p className="text-xs font-semibold text-slate-400">
                            Matching Properties
                          </p>
                          <span className="text-[11px] text-slate-400 font-medium">
                            {filteredProperties.length} found
                          </span>
                        </div>

                        {filteredProperties.length > 0 ? (
                          <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                            {filteredProperties.slice(0, 5).map((prop, idx) => (
                              <div
                                key={prop.id}
                                onClick={() => {
                                  router.push(`/properties/${prop.id}`);
                                  setIsSearchFocused(false);
                                }}
                                className={`flex items-center justify-between p-2.5 rounded-xl cursor-pointer transition ${
                                  idx === 0
                                    ? 'bg-slate-50 border border-slate-100 hover:bg-slate-100/80'
                                    : 'hover:bg-slate-50'
                                }`}
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <img
                                    src={prop.image}
                                    alt={prop.name}
                                    className="w-10 h-10 rounded-lg object-cover shrink-0 border border-slate-200"
                                  />
                                  <div className="min-w-0">
                                    <p className="text-xs sm:text-sm font-bold text-slate-800 truncate">
                                      {prop.name}
                                    </p>
                                    <p className="text-[11px] text-slate-400 truncate">
                                      {prop.locality ? `${prop.locality}, Chennai` : prop.city} · {prop.bhk || prop.propertyCategory}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0 ml-3">
                                  <span className="text-xs font-bold text-[#087ed9] bg-sky-50 px-2 py-0.5 rounded-md">
                                    {prop.price}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-400 py-4 text-center">
                            No properties matching &ldquo;{searchQuery}&rdquo;
                          </p>
                        )}
                      </div>
                    ) : (
                      /* Recent Searches Section (exact design from reference screenshot) */
                      <div>
                        <div className="flex items-center justify-between mb-2 pb-1 border-b border-slate-100">
                          <p className="text-xs font-semibold text-slate-400">Recent</p>
                          {recentSearches.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setRecentSearches([])}
                              className="text-xs text-slate-400 hover:text-slate-700 font-medium transition cursor-pointer"
                            >
                              Clear All
                            </button>
                          )}
                        </div>

                        {recentSearches.length > 0 ? (
                          <div className="space-y-1">
                            {recentSearches.map((item, idx) => (
                              <div
                                key={item.id}
                                onClick={() => {
                                  setSearchQuery(item.query);
                                  if (item.category) updateType(item.category);
                                  setIsSearchFocused(false);
                                }}
                                className={`flex items-center justify-between p-2.5 rounded-xl cursor-pointer transition ${
                                  idx === 1
                                    ? 'bg-slate-50 border border-slate-100'
                                    : 'hover:bg-slate-50'
                                }`}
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

                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setRecentSearches(recentSearches.filter((s) => s.id !== item.id));
                                    }}
                                    className="text-slate-300 hover:text-slate-600 p-1 rounded-full transition cursor-pointer"
                                    aria-label="Remove recent item"
                                  >
                                    <X size={13} />
                                  </button>
                                </div>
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

                    {/* Dropdown footer helper info */}
                    <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                      <span>Click to select · Instant filter</span>
                      <span className="hidden sm:inline">ESC to close</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Submit Search Button */}
              <button
                type="submit"
                className="bg-white hover:bg-slate-50 text-[#087ed9] font-bold text-xs sm:text-sm px-6 py-3 rounded-xl flex items-center justify-center gap-2 shrink-0 transition shadow-xs cursor-pointer active:scale-95"
              >
                <Search size={16} strokeWidth={2.5} />
                <span>Search</span>
              </button>

              {/* Reset Button */}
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
            {/* Let the controls share wrap rows below the desktop layout. */}
            <div
              role="group"
              aria-label="Property filters"
              data-property-filters
              className="flex flex-wrap items-center gap-2 sm:gap-2.5 xl:justify-between xl:gap-3 [&_select]:max-w-full"
            >
              {/* Left Filters */}
              <div className="contents xl:flex xl:max-w-full xl:flex-wrap xl:items-center xl:gap-2.5">
                {/* Full Filters Button with Counter */}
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

                {/* Purpose Dropdown Selector */}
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

                {/* Locality Dropdown */}
                <div className="relative min-w-0 max-w-full">
                  <select
                    value={filterValues.locality}
                    onChange={(e) => updateLocality(e.target.value)}
                    aria-label="Filter by Chennai locality"
                    className="appearance-none bg-white border border-slate-200 rounded-lg pl-3 pr-7 py-2 text-xs font-medium text-slate-700 hover:border-slate-300 cursor-pointer"
                  >
                    {localityOptions.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={13}
                    className="text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                </div>

                {/* Property Type Dropdown */}
                <div className="relative min-w-0 max-w-full">
                  <select
                    value={filterValues.propertyType}
                    onChange={(e) => updateType(e.target.value)}
                    aria-label="Filter by property type"
                    className="appearance-none bg-white border border-slate-200 rounded-lg pl-3 pr-7 py-2 text-xs font-medium text-slate-700 hover:border-slate-300 cursor-pointer"
                  >
                    {propertyTypes.map((t) => (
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
                  onChange={(e) => setSelectedSort(e.target.value)}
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
            {activeFiltersCount > 0 && (
              <div className="pt-3 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-slate-400 text-[11px] font-semibold mr-1">Active:</span>

                {filterValues.locality && filterValues.locality !== 'All Chennai' && filterValues.locality !== 'All localities' && (
                  <span className="inline-flex max-w-full items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 text-[#087ed9] border border-sky-200 font-medium">
                    <span className="min-w-0 [overflow-wrap:anywhere]">{filterValues.locality}</span>
                    <button onClick={() => removeSingleFilter('locality')} className="hover:text-red-500 cursor-pointer">
                      <X size={12} />
                    </button>
                  </span>
                )}

                {filterValues.propertyType !== 'All property types' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 text-[#087ed9] border border-sky-200 font-medium">
                    <span>{filterValues.propertyType}</span>
                    <button onClick={() => removeSingleFilter('propertyType')} className="hover:text-red-500 cursor-pointer">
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
                    <button onClick={() => removeSingleFilter('budget')} className="hover:text-red-500 cursor-pointer">
                      <X size={12} />
                    </button>
                  </span>
                )}

                {filterValues.furnishing.map((f) => (
                  <span key={f} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 text-[#087ed9] border border-sky-200 font-medium">
                    <span>{f}</span>
                    <button onClick={() => removeSingleFilter('furnishing', f)} className="hover:text-red-500 cursor-pointer">
                      <X size={12} />
                    </button>
                  </span>
                ))}

                {filterValues.facing.map((fc) => (
                  <span key={fc} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 text-[#087ed9] border border-sky-200 font-medium">
                    <span>{fc} Facing</span>
                    <button onClick={() => removeSingleFilter('facing', fc)} className="hover:text-red-500 cursor-pointer">
                      <X size={12} />
                    </button>
                  </span>
                ))}

                {filterValues.badges.map((b) => (
                  <span key={b} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 text-[#087ed9] border border-sky-200 font-medium">
                    <span>{b}</span>
                    <button onClick={() => removeSingleFilter('badge', b)} className="hover:text-red-500 cursor-pointer">
                      <X size={12} />
                    </button>
                  </span>
                ))}

                {filterValues.amenities.map((a) => (
                  <span key={a} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 text-[#087ed9] border border-sky-200 font-medium">
                    <span className="capitalize">{a}</span>
                    <button onClick={() => removeSingleFilter('amenity', a)} className="hover:text-red-500 cursor-pointer">
                      <X size={12} />
                    </button>
                  </span>
                ))}

                {filterValues.verifiedOnly && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
                    <span>Verified Only</span>
                    <button onClick={() => removeSingleFilter('verified')} className="hover:text-red-500 cursor-pointer">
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
          {/* Header Count & Inventory Disclaimer */}
          <div className="mb-6 flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <h2 className="min-w-0 text-base sm:text-lg font-bold text-slate-900 [overflow-wrap:anywhere]">
              {filteredProperties.length} {selectedPurpose} properties in {filterValues.locality === 'All Chennai' ? 'Chennai' : filterValues.locality}
            </h2>
            <p className="text-xs text-slate-400">
              Chennai property listings on Restamp
            </p>
          </div>

          {/* Properties Grid */}
          {filteredProperties.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredProperties.map((property) => (
                <div key={property.id} className="h-full">
                  <PropertyCard property={property} onContact={handleContact} />
                </div>
              ))}
            </div>
          ) : isLoadingProperties ? null : (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center max-w-lg mx-auto my-12 shadow-xs">
              <Search size={40} className="text-slate-300 mx-auto mb-3" />
              <h3 className="text-lg font-bold text-slate-900">No properties found</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
                Try loosening your filters or search for another locality or property type.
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
                  The developer for <strong className="text-slate-800">{selectedProperty.name}</strong> will contact you shortly.
                </p>
              </div>
            ) : (
              <div>
                <p className="eyebrow text-[#087ed9]">CONNECT WITH DEVELOPER</p>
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
          updateBhkQuery(selections);
        }}
        onReset={() => {
          setFilterValues({ ...initialListingFilters, purpose: filterValues.purpose });
          updateBhkQuery([]);
        }}
        allProperties={backendProperties}
      />

      <Footer />
    </div>
  );
}
