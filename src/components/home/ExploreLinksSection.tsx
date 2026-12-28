'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Building2,
  ChevronRight,
  IndianRupee,
  Landmark,
  Loader2,
  MapPin,
} from 'lucide-react';
import Link from 'next/link';
import {
  fetchLocationHierarchy,
  resolveLocation,
  type HierarchyCity,
  type HierarchyLocality,
  type HierarchyState,
} from '@/lib/api/locationSearch';

const q = (base: string, params: Record<string, string>) =>
  `${base}?${new URLSearchParams(params).toString()}`;

const POPULAR_CITIES = [
  'Chennai',
  'Bengaluru',
  'Mumbai',
  'Hyderabad',
  'Coimbatore',
  'Pune',
  'Delhi',
  'Kolkata',
  'Kochi',
  'Jaipur',
] as const;

const POPULAR_STATES = [
  'Tamil Nadu',
  'Karnataka',
  'Maharashtra',
  'Telangana',
  'Kerala',
  'Delhi',
] as const;

type NavLink = { label: string; href: string };

type CategoryKey = 'buy-rent' | 'popular' | 'size-budget' | 'hierarchy';

const categories: {
  key: CategoryKey;
  title: string;
  icon: typeof MapPin;
  tint: string;
  desc: string;
  links?: NavLink[];
}[] = [
  {
    key: 'buy-rent',
    title: 'Buy & Rent Across India',
    icon: Building2,
    tint: 'bg-[#087ed9] text-white',
    desc: 'Homes, plots & offices to buy or rent',
    links: [
      { label: 'All properties across India', href: '/buy' },
      { label: 'Property for Sale', href: q('/buy', { purpose: 'Buy' }) },
      { label: 'Ready to Move Property for Sale', href: q('/buy', { q: 'Ready to move' }) },
      { label: 'Flats & Apartments for Sale', href: q('/buy', { type: 'Apartment' }) },
      { label: 'Home / Villa for Sale', href: q('/buy', { type: 'Home / Villa' }) },
      { label: 'Builder Floor for Sale', href: q('/buy', { type: 'Builder Floor' }) },
      { label: 'Studio Apartment', href: q('/buy', { type: 'Studio Apartment' }) },
      { label: 'Residential Plots for Sale', href: q('/buy', { type: 'Plot' }) },
      { label: 'Land for Sale', href: q('/buy', { type: 'Land' }) },
      { label: 'Property for Rent', href: '/rent' },
      { label: 'Independent Houses for Rent', href: q('/rent', { type: 'Home / Villa' }) },
      { label: 'Commercial Spaces', href: q('/buy', { type: 'Commercial' }) },
    ],
  },
  {
    key: 'popular',
    title: 'Popular Cities & States',
    icon: MapPin,
    tint: 'bg-[#087ed9] text-white',
    desc: 'Search properties across Indian hubs',
  },
  {
    key: 'size-budget',
    title: 'Size & Budget',
    icon: IndianRupee,
    tint: 'bg-[#087ed9] text-white',
    desc: 'Filter by BHK and price range',
    links: [
      { label: 'Property under ₹50 Lakh', href: q('/buy', { q: 'under 50 lakh' }) },
      { label: 'Property ₹50 Lakh – ₹1 Crore', href: q('/buy', { q: '50 lakh to 1 crore' }) },
      { label: 'Property above ₹1 Crore', href: q('/buy', { q: 'above 1 crore' }) },
      { label: '1 BHK Flats', href: q('/buy', { q: '1 BHK' }) },
      { label: '2 BHK Flats', href: q('/buy', { q: '2 BHK' }) },
      { label: '3 BHK Flats', href: q('/buy', { q: '3 BHK' }) },
      { label: '4 BHK Flats', href: q('/buy', { q: '4 BHK' }) },
      { label: '3 BHK Houses & Villas', href: q('/buy', { q: '3 BHK', type: 'Villas' }) },
      { label: '1 BHK Flats for Rent', href: q('/rent', { q: '1 BHK' }) },
      { label: '2 BHK Flats for Rent', href: q('/rent', { q: '2 BHK' }) },
      { label: 'Rent under ₹15,000', href: q('/rent', { q: 'under 15000' }) },
      { label: 'Rent above ₹30,000', href: q('/rent', { q: 'above 30000' }) },
    ],
  },
  {
    key: 'hierarchy',
    title: 'Cities & Projects',
    icon: Landmark,
    tint: 'bg-[#087ed9] text-white',
    desc: 'State → City → Localities & Projects',
  },
];

function buildCityHref(city: HierarchyCity): string {
  const params = new URLSearchParams();
  if (city.state) params.set('state', city.state);
  if (city.district) params.set('district', city.district);
  if (city.city) params.set('city', city.city);
  if (city.state_id) params.set('state_id', String(city.state_id));
  if (city.district_id) params.set('district_id', String(city.district_id));
  if (city.city_id) params.set('city_id', String(city.city_id));
  return `/buy?${params.toString()}`;
}

function buildLocalityHref(loc: HierarchyLocality): string {
  const params = new URLSearchParams();
  if (loc.state) params.set('state', loc.state);
  if (loc.district) params.set('district', loc.district);
  if (loc.city) params.set('city', loc.city);
  if (loc.locality) params.set('locality', loc.locality);
  if (loc.pincode) params.set('pincode', loc.pincode);
  if (loc.state_id) params.set('state_id', String(loc.state_id));
  if (loc.district_id) params.set('district_id', String(loc.district_id));
  if (loc.city_id) params.set('city_id', String(loc.city_id));
  if (loc.locality_id) params.set('locality_id', String(loc.locality_id));
  return `/buy?${params.toString()}`;
}

export default function ExploreLinksSection() {
  const router = useRouter();
  const [active, setActive] = useState(0);
  const [resolvingCity, setResolvingCity] = useState<string | null>(null);
  const [hierarchy, setHierarchy] = useState<HierarchyState[]>([]);
  const [hierarchyLoading, setHierarchyLoading] = useState(false);
  const [hierarchyLoaded, setHierarchyLoaded] = useState(false);
  const [selectedStateName, setSelectedStateName] = useState<string>('');
  const [selectedCityName, setSelectedCityName] = useState<string>('');

  const col = categories[active];

  useEffect(() => {
    if (col.key !== 'hierarchy' || hierarchyLoaded) return;
    const ctrl = new AbortController();
    setHierarchyLoading(true);
    fetchLocationHierarchy(ctrl.signal)
      .then((res) => {
        if (ctrl.signal.aborted) return;
        const states = Array.isArray(res?.states) ? res.states : [];
        setHierarchy(states);
        if (states.length > 0) {
          setSelectedStateName(states[0].state);
          setSelectedCityName(states[0].cities[0]?.city || '');
        }
        setHierarchyLoaded(true);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setHierarchyLoaded(true);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setHierarchyLoading(false);
      });
    return () => ctrl.abort();
  }, [col.key, hierarchyLoaded]);

  const handleCityClick = async (cityName: string, e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    if (resolvingCity) return;
    setResolvingCity(cityName);
    try {
      const res = await resolveLocation({ query: cityName, use_google_for_query: true });
      const params = new URLSearchParams();
      if (res.state) params.set('state', res.state);
      if (res.district) params.set('district', res.district);
      if (res.city) params.set('city', res.city);
      if (res.state_id) params.set('state_id', String(res.state_id));
      if (res.district_id) params.set('district_id', String(res.district_id));
      if (res.city_id) params.set('city_id', String(res.city_id));
      if (!res.state && !res.district && !res.city) params.set('q', cityName);
      router.push(`/buy?${params.toString()}`);
    } catch {
      router.push(q('/buy', { q: cityName }));
    } finally {
      setResolvingCity(null);
    }
  };

  const handleLocalityClick = async (
    loc: HierarchyLocality,
    e: React.MouseEvent<HTMLAnchorElement>,
  ) => {
    if (loc.state && loc.district) return; // Already resolved from DB hierarchy
    e.preventDefault();
    try {
      const res = await resolveLocation({
        query: loc.locality,
        city: loc.city,
        state: loc.state,
        pincode: loc.pincode || undefined,
      });
      const params = new URLSearchParams();
      if (res.state || loc.state) params.set('state', res.state || loc.state);
      if (res.district || loc.district) params.set('district', res.district || loc.district || '');
      if (res.city || loc.city) params.set('city', res.city || loc.city);
      if (res.locality || loc.locality) params.set('locality', res.locality || loc.locality);
      if (res.pincode || loc.pincode) params.set('pincode', res.pincode || loc.pincode || '');
      if (res.state_id) params.set('state_id', String(res.state_id));
      if (res.district_id) params.set('district_id', String(res.district_id));
      if (res.city_id) params.set('city_id', String(res.city_id));
      if (res.locality_id) params.set('locality_id', String(res.locality_id));
      router.push(`/buy?${params.toString()}`);
    } catch {
      router.push(buildLocalityHref(loc));
    }
  };

  const activeState =
    hierarchy.find((s) => s.state === selectedStateName) || hierarchy[0] || null;
  const activeCity =
    activeState?.cities.find((c) => c.city === selectedCityName) ||
    activeState?.cities[0] ||
    null;

  return (
    <section className="container-site pb-20">
      <div className="mb-8 max-w-2xl">
        <p className="eyebrow">Browse by category</p>
        <h2 className="section-title mt-2">Explore real estate on Restamp</h2>
      </div>

      <div className="overflow-hidden rounded-[24px] border border-slate-100 bg-white shadow-[0_4px_24px_rgba(0,0,0,0.04)] lg:grid lg:grid-cols-[300px_1fr]">
        {/* Sidebar */}
        <div
          role="tablist"
          aria-orientation="vertical"
          className="flex gap-2 overflow-x-auto border-b border-slate-100 bg-slate-50/70 p-3 [scrollbar-width:none] lg:flex-col lg:overflow-visible lg:border-b-0 lg:border-r lg:p-4"
        >
          {categories.map((c, i) => {
            const Icon = c.icon;
            const on = i === active;
            return (
              <button
                key={c.title}
                role="tab"
                aria-selected={on}
                onClick={() => setActive(i)}
                className={`group flex shrink-0 items-center gap-3 rounded-2xl px-3 py-3 text-left transition lg:w-full ${
                  on ? 'bg-white shadow-sm ring-1 ring-slate-200' : 'hover:bg-white/70'
                }`}
              >
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-sm shadow-[#087ed9]/25 ${c.tint}`}
                >
                  <Icon size={18} />
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={`block whitespace-nowrap text-sm font-bold ${on ? 'text-slate-900' : 'text-slate-600'}`}
                  >
                    {c.title}
                  </span>
                  <span className="hidden text-xs text-slate-500 lg:block">{c.desc}</span>
                </span>
                <ChevronRight
                  size={16}
                  className={`hidden shrink-0 transition lg:block ${on ? 'text-[#087ed9]' : 'text-slate-300 group-hover:translate-x-0.5'}`}
                />
              </button>
            );
          })}
        </div>

        {/* Panel content */}
        <div role="tabpanel" className="p-5 sm:p-8">
          <h3 className="mb-5 text-lg font-bold tracking-tight text-slate-900">{col.title}</h3>

          {col.key === 'popular' ? (
            <div className="space-y-7">
              <div data-testid="popular-cities-section">
                <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">
                  Popular Cities
                </h4>
                <ul className="grid grid-cols-1 gap-x-8 sm:grid-cols-2 xl:grid-cols-3">
                  {POPULAR_CITIES.map((city) => (
                    <li key={city}>
                      <Link
                        href={q('/buy', { q: city })}
                        onClick={(e) => void handleCityClick(city, e)}
                        className="group flex items-center justify-between gap-3 border-b border-dashed border-slate-100 py-3 text-sm text-slate-600 transition hover:text-[#087ed9]"
                      >
                        <span className="truncate">Property in {city}</span>
                        {resolvingCity === city ? (
                          <Loader2 size={14} className="shrink-0 animate-spin text-[#087ed9]" />
                        ) : (
                          <ArrowRight
                            size={14}
                            className="shrink-0 -translate-x-1 text-[#087ed9] opacity-0 transition group-hover:translate-x-0 group-hover:opacity-100"
                          />
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>

              <div data-testid="popular-states-section">
                <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">
                  Popular States
                </h4>
                <ul className="grid grid-cols-1 gap-x-8 sm:grid-cols-2 xl:grid-cols-3">
                  {POPULAR_STATES.map((state) => (
                    <li key={state}>
                      <Link
                        href={q('/buy', { state })}
                        className="group flex items-center justify-between gap-3 border-b border-dashed border-slate-100 py-3 text-sm text-slate-600 transition hover:text-[#087ed9]"
                      >
                        <span className="truncate">Property in {state}</span>
                        <ArrowRight
                          size={14}
                          className="shrink-0 -translate-x-1 text-[#087ed9] opacity-0 transition group-hover:translate-x-0 group-hover:opacity-100"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : col.key === 'hierarchy' ? (
            hierarchyLoading ? (
              <div className="flex items-center gap-2 py-8 text-sm text-slate-500">
                <Loader2 size={16} className="animate-spin text-[#087ed9]" />
                <span>Loading states, cities, localities &amp; projects…</span>
              </div>
            ) : hierarchy.length === 0 ? (
              <p className="py-6 text-sm text-slate-500">
                No verified location hierarchy records are available yet. Use the search box above to explore any location in India.
              </p>
            ) : (
              <div className="space-y-6" data-testid="location-hierarchy-section">
                {/* 1. State Selector */}
                <div>
                  <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-400">
                    States
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {hierarchy.map((st) => {
                      const on = activeState?.state === st.state;
                      return (
                        <button
                          key={st.state}
                          type="button"
                          onClick={() => {
                            setSelectedStateName(st.state);
                            setSelectedCityName(st.cities[0]?.city || '');
                          }}
                          className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                            on
                              ? 'border-[#087ed9] bg-[#087ed9] text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-[#087ed9] hover:text-[#087ed9]'
                          }`}
                        >
                          {st.state}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Cities inside selected State */}
                {activeState && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        Cities in {activeState.state}
                      </h4>
                      <Link
                        href={q('/buy', { state: activeState.state })}
                        className="text-xs font-semibold text-[#087ed9] hover:underline"
                      >
                        View all in {activeState.state} →
                      </Link>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {activeState.cities.map((c) => {
                        const on = activeCity?.city === c.city;
                        return (
                          <button
                            key={`${activeState.state}-${c.city}`}
                            type="button"
                            onClick={() => setSelectedCityName(c.city)}
                            className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                              on
                                ? 'border-sky-300 bg-sky-50 text-[#087ed9]'
                                : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300'
                            }`}
                          >
                            {c.city}
                          </button>
                        );
                      })}
                    </div>

                    {/* 3. Localities & Projects strictly separated under selected City */}
                    {activeCity && (
                      <div className="grid grid-cols-1 gap-6 border-t border-slate-100 pt-5 md:grid-cols-2">
                        <div data-testid="hierarchy-localities-section">
                          <div className="mb-2.5 flex items-center justify-between gap-2">
                            <h5 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                              Localities in {activeCity.city}
                            </h5>
                            <Link
                              href={buildCityHref(activeCity)}
                              className="text-[11px] font-semibold text-[#087ed9] hover:underline"
                            >
                              All {activeCity.city}
                            </Link>
                          </div>
                          {activeCity.localities.length > 0 ? (
                            <ul className="space-y-0.5">
                              {activeCity.localities.map((loc) => (
                                <li key={`${activeCity.city}-${loc.locality}-${loc.pincode || ''}`}>
                                  <Link
                                    href={buildLocalityHref(loc)}
                                    onClick={(e) => void handleLocalityClick(loc, e)}
                                    className="group flex items-center justify-between gap-2 border-b border-dashed border-slate-100 py-2.5 text-sm text-slate-600 transition hover:text-[#087ed9]"
                                  >
                                    <span className="truncate">{loc.locality}</span>
                                    <span className="flex shrink-0 items-center gap-1 text-[11px] text-slate-400">
                                      {loc.district && <span>{loc.district}</span>}
                                      <ArrowRight
                                        size={13}
                                        className="text-[#087ed9] opacity-0 transition group-hover:opacity-100"
                                      />
                                    </span>
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="py-2 text-xs text-slate-400">
                              No localities recorded under {activeCity.city} yet.
                            </p>
                          )}
                        </div>

                        <div data-testid="hierarchy-projects-section">
                          <h5 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-400">
                            Projects in {activeCity.city}
                          </h5>
                          {activeCity.projects.length > 0 ? (
                            <ul className="space-y-0.5">
                              {activeCity.projects.map((proj) => (
                                <li key={proj.listing_id}>
                                  <Link
                                    href={`/properties/${proj.listing_id}`}
                                    className="group flex items-center justify-between gap-2 border-b border-dashed border-slate-100 py-2.5 text-sm text-slate-600 transition hover:text-[#087ed9]"
                                  >
                                    <span className="min-w-0 truncate">
                                      <span className="block truncate font-medium text-slate-700 group-hover:text-[#087ed9]">
                                        {proj.title}
                                      </span>
                                      {proj.locality && (
                                        <span className="block truncate text-[11px] text-slate-400">
                                          {proj.locality}
                                        </span>
                                      )}
                                    </span>
                                    <ArrowRight
                                      size={13}
                                      className="shrink-0 text-[#087ed9] opacity-0 transition group-hover:opacity-100"
                                    />
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="py-2 text-xs text-slate-400">
                              No active projects listed in {activeCity.city} yet.
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          ) : (
            <ul className="grid grid-cols-1 gap-x-8 sm:grid-cols-2 xl:grid-cols-3">
              {(col.links || []).map((l) => (
                <li key={l.label}>
                  <Link
                    href={l.href}
                    className="group flex items-center justify-between gap-3 border-b border-dashed border-slate-100 py-3 text-sm text-slate-600 transition hover:text-[#087ed9]"
                  >
                    <span className="truncate">{l.label}</span>
                    <ArrowRight
                      size={14}
                      className="shrink-0 -translate-x-1 text-[#087ed9] opacity-0 transition group-hover:translate-x-0 group-hover:opacity-100"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
