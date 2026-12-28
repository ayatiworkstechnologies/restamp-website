"use client";

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { parseBuyerListingPurpose } from '@/lib/buyerListingPurpose';
import {
  blockIfOwnerMode,
  blockIfOwnProperty,
  isBuyerModeRequiredError,
  isOwnPropertyBlockedError,
  promptOwnPropertyBlocked,
  promptSwitchToBuyer,
} from '@/lib/buyerActionGuard';
import {
  Search,
  MapPin,
  Heart,
  Phone,
  Bed,
  Bath,
  Layers,
  Armchair,
  Sun,
  Building,
  Award,
  Maximize2,
  Compass,
  Waves,
  Dumbbell,
  Car,
  ShieldCheck,
  Smile,
  Trees,
  Users,
  Zap,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  X,
  CheckCircle2,
  HelpCircle,
  MessageSquare,
  CalendarCheck,
} from 'lucide-react';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import PropertyCard from '@/components/property/PropertyCard';
import DualToneIcon, { DualToneIconName } from '@/components/ui/DualToneIcon';
import DealerEnquirySection from '@/components/property/DealerEnquirySection';
import VisitDateTimePicker from '@/components/common/VisitDateTimePicker';
import { MediatorDisclosureBanner, PostedAsBadge } from '@/components/property/PostedAsBadge';
import { contactPartyTitle, contactRoleLabel } from '@/lib/propertyClassification';
import { Property } from '@/data/properties';
import { toggleWishlist, useWishlist } from '@/lib/wishlist';
import { useOwnerContact } from '@/lib/useOwnerContact';
import { submitEnquiry } from '@/lib/buyerEnquiry';
import { toast } from '@/lib/notify';
import { getListing, scheduleVisit } from '@/lib/api/buyer';
import { errorMessage } from '@/lib/api/client';
import { getSession, loginHref } from '@/lib/api/session';
import { isBackendProperty } from '@/lib/api/mappers';

interface PropertyDetailsViewProps {
  property: Property;
  /** Similar backend listings (GET /buyer/listings/{id}/similar). */
  similar?: Property[];
}

// Questions are sent to the owner as a real enquiry; there are no canned answers.
const QUESTION_SENT = 'Your question has been sent to the owner. Their reply will reach you on your enquiry.';

export default function PropertyDetailsView({ property, similar = [] }: PropertyDetailsViewProps) {
  const router = useRouter();
  const purpose = parseBuyerListingPurpose(property.purpose);
  const categoryHref = purpose === 'Buy' ? '/buy' : `/buy?${new URLSearchParams({ purpose })}`;
  const [activeTab, setActiveTab] = useState('overview');
  const [ownListing, setOwnListing] = useState(Boolean(property.ownListing));
  useEffect(() => {
    setOwnListing(Boolean(property.ownListing));
  }, [property.id, property.ownListing]);
  useEffect(() => {
    if (!isBackendProperty(property) || !getSession()) return;
    let cancelled = false;
    getListing(property.id)
      .then((detail) => {
        if (!cancelled) setOwnListing(Boolean(detail.own_listing));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [property.id, property.source]);
  const effectiveProperty: Property = ownListing === Boolean(property.ownListing)
    ? property
    : { ...property, ownListing };
  // "View Number" reveals the owner's real phone via the backend.
  const contact = useOwnerContact(effectiveProperty);
  const [hideNumber, setHideNumber] = useState(false);
  const shownNumber = !hideNumber ? contact.phone : null;
  const isLiked = useWishlist().includes(property.id);
  const [sending, setSending] = useState(false);
  const [showMoreDesc, setShowMoreDesc] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const galleryDialogRef = useRef<HTMLDialogElement>(null);
  const galleryTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = galleryDialogRef.current;
    if (!lightboxOpen || !dialog) return;
    const trigger = galleryTriggerRef.current;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.showModal();

    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
      trigger?.focus({ preventScroll: true });
    };
  }, [lightboxOpen]);

  const openPhoto = (index: number, trigger: HTMLButtonElement) => {
    galleryTriggerRef.current = trigger;
    setLightboxIndex(index);
    setLightboxOpen(true);
  };
  const [specsModalOpen, setSpecsModalOpen] = useState(false);

  // Search in blue strip
  const [searchCategory, setSearchCategory] = useState('Buy');
  const [searchQuery, setSearchQuery] = useState('');

  // Contact Modal
  const [contactOpen, setContactOpen] = useState(false);
  const [contactSubmitted, setContactSubmitted] = useState(false);
  const [formData, setFormData] = useState({ name: '', phone: '', email: '', message: '' });

  // Site Visit Modal
  const [visitOpen, setVisitOpen] = useState(false);
  const [visitDateTime, setVisitDateTime] = useState('');
  const [visitNote, setVisitNote] = useState('');
  const [visitBusy, setVisitBusy] = useState(false);
  const [visitError, setVisitError] = useState('');
  const [visitSubmitted, setVisitSubmitted] = useState(false);

  // Q&A
  const [userQuestion, setUserQuestion] = useState('');
  const [answeredQuestion, setAnsweredQuestion] = useState<{ q: string; a: string } | null>(null);

  // Nearby carousel
  const nearbyScrollRef = useRef<HTMLDivElement>(null);
  const similarScrollRef = useRef<HTMLDivElement>(null);

  const scrollNearby = (dir: 'left' | 'right') => {
    if (nearbyScrollRef.current) {
      nearbyScrollRef.current.scrollBy({
        left: dir === 'left' ? -260 : 260,
        behavior: 'smooth',
      });
    }
  };

  const scrollSimilar = (dir: 'left' | 'right') => {
    if (similarScrollRef.current) {
      similarScrollRef.current.scrollBy({
        left: dir === 'left' ? -340 : 340,
        behavior: 'smooth',
      });
    }
  };

  // Only the listing's own photos; no stock images.
  const galleryImages = property.gallery && property.gallery.length > 0
    ? property.gallery
    : property.image ? [property.image] : [];
  // Side tiles (photos 2–4) that actually have a photo; empty slots are not shown.
  const sidePhotoSlots = [1, 2, 3].filter((slot) => Boolean(galleryImages[slot]));

  // Sections without backend data are hidden rather than filled with samples.
  const amenities = property.amenities || [];
  const nearby = property.nearby || [];

  const similarProperties = similar.filter((p) => p.id !== property.id).slice(0, 3);

  const specBadges = [
    { label: property.beds, icon: 'bed' as const },
    { label: property.baths, icon: 'bath' as const },
    { label: property.floors, icon: 'layers' as const },
    { label: property.furnishing, icon: 'sofa' as const },
    { label: property.balconies, icon: 'balcony' as const },
  ].filter((item): item is { label: string; icon: typeof item.icon } => !!item.label);

  const detailCards = [
    { label: 'Property type', value: property.propertyType || property.propertyCategory, iconName: 'building' as DualToneIconName },
    { label: 'Super built-up', value: property.superBuiltUp || property.sqft, iconName: 'maximize' as DualToneIconName },
    { label: 'Furnishing', value: property.furnishing, iconName: 'sofa' as DualToneIconName },
    { label: 'Facing direction', value: property.facing, iconName: 'compass' as DualToneIconName },
    { label: 'Floor level', value: property.floorLevel, iconName: 'layers' as DualToneIconName },
  ].filter((c): c is { label: string; value: string; iconName: DualToneIconName } => !!c.value);

  const specRows = [
    { label: 'Bedrooms', value: property.beds, icon: 'bed' as DualToneIconName },
    { label: 'Bathrooms', value: property.baths, icon: 'bath' as DualToneIconName },
    { label: 'Total Floors', value: property.floors, icon: 'layers' as DualToneIconName },
    { label: 'Furnishing', value: property.furnishing, icon: 'sofa' as DualToneIconName },
    { label: 'Balconies', value: property.balconies, icon: 'balcony' as DualToneIconName },
    { label: 'Super Built-up', value: property.superBuiltUp || property.sqft, icon: 'building' as DualToneIconName },
    { label: 'Facing Direction', value: property.facing, icon: 'compass' as DualToneIconName },
  ].filter((r): r is { label: string; value: string; icon: DualToneIconName } => !!r.value);

  const sectionTabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'highlights', label: 'Highlights' },
    { id: 'details', label: 'Property Details' },
    ...(amenities.length ? [{ id: 'amenities', label: 'Amenities' }] : []),
    ...(nearby.length ? [{ id: 'location', label: 'Location' }] : []),
    { id: 'dealer', label: contactPartyTitle(property.postedAs) },
  ];

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams({ purpose: searchCategory });
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    router.push(`/buy?${params.toString()}`);
  };

  const handleAskQuestion = async (q: string) => {
    if (sending) return;
    if (blockIfOwnProperty(effectiveProperty, 'enquire')) return;
    if (blockIfOwnerMode('contact')) return;
    setSending(true);
    const ok = await submitEnquiry(effectiveProperty, q);
    setSending(false);
    if (ok) setAnsweredQuestion({ q, a: QUESTION_SENT });
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending) return;
    if (blockIfOwnProperty(effectiveProperty, 'enquire')) return;
    if (blockIfOwnerMode('contact')) return;
    setSending(true);
    const ok = await submitEnquiry(effectiveProperty, formData.message);
    setSending(false);
    if (!ok) return;
    setContactSubmitted(true);
    setTimeout(() => {
      setContactOpen(false);
      setContactSubmitted(false);
    }, 2200);
  };

  const openContactModal = () => {
    if (blockIfOwnProperty(effectiveProperty, 'enquire')) return;
    if (blockIfOwnerMode('contact')) return;
    setContactOpen(true);
    setContactSubmitted(false);
    setFormData({
      name: '',
      phone: '',
      email: '',
      message: `Hi, I am interested in ${property.name} (${property.bhk || ''} in ${property.locality || ''}). Please share more details and arrange a site visit.`,
    });
  };

  const openVisitModal = () => {
    const active = getSession();
    if (!active) {
      window.location.assign(loginHref(window.location.pathname + window.location.search));
      return;
    }
    if (blockIfOwnProperty(effectiveProperty, 'visit')) return;
    if (blockIfOwnerMode('contact', active)) return;
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    tomorrow.setHours(11, 0, 0, 0);
    const localIso = new Date(tomorrow.getTime() - tomorrow.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
    setVisitDateTime(localIso);
    setVisitNote('');
    setVisitError('');
    setVisitSubmitted(false);
    setVisitOpen(true);
  };

  const handleVisitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (visitBusy) return;
    if (blockIfOwnProperty(effectiveProperty, 'visit')) return;
    if (blockIfOwnerMode('contact')) return;
    if (!isBackendProperty(property)) {
      setVisitError('Site visits are unavailable for this property.');
      return;
    }
    const dt = new Date(visitDateTime);
    if (!visitDateTime || Number.isNaN(dt.getTime()) || dt.getTime() <= Date.now()) {
      setVisitError('Please choose a future date and time.');
      return;
    }
    setVisitBusy(true);
    setVisitError('');
    try {
      await scheduleVisit(property.id, dt.toISOString(), visitNote);
      setVisitSubmitted(true);
      toast.success('Site visit requested');
    } catch (err) {
      if (isOwnPropertyBlockedError(err)) {
        setVisitOpen(false);
        promptOwnPropertyBlocked('visit');
        return;
      }
      if (isBuyerModeRequiredError(err)) {
        setVisitOpen(false);
        promptSwitchToBuyer('contact');
        return;
      }
      setVisitError(errorMessage(err, 'Could not schedule this site visit.'));
    } finally {
      setVisitBusy(false);
    }
  };

  const isClickingTabRef = useRef(false);

  // Scroll spy: Update active tab as user scrolls and sections meet the top
  useEffect(() => {
    const sectionIds = sectionTabs.map((t) => t.id);

    const handleScroll = () => {
      if (isClickingTabRef.current) return;

      // When near bottom of the document, activate the last tab ('dealer')
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 70) {
        setActiveTab('dealer');
        return;
      }

      for (let i = sectionIds.length - 1; i >= 0; i--) {
        const el = document.getElementById(sectionIds[i]);
        if (el) {
          const rect = el.getBoundingClientRect();
          // Header (72px) + Nav (~48px) = 120px; section meets top at ~130px
          if (rect.top <= 135) {
            setActiveTab(sectionIds[i]);
            break;
          }
        }
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amenities.length, nearby.length]);

  // Ensure active tab stays visible in horizontally scrollable nav bar
  useEffect(() => {
    const tabEl = document.getElementById(`tab-${activeTab}`);
    if (tabEl) {
      tabEl.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    }
  }, [activeTab]);

  const scrollToSection = (id: string) => {
    setActiveTab(id);
    isClickingTabRef.current = true;
    const element = document.getElementById(id);
    if (element) {
      // 72px Header + 48px sticky nav + 5px breathing buffer = 125px
      const yOffset = -125;
      const y = element.getBoundingClientRect().top + window.pageYOffset + yOffset;
      window.scrollTo({ top: y, behavior: 'smooth' });
      setTimeout(() => {
        isClickingTabRef.current = false;
      }, 700);
    }
  };

  const renderAmenityIcon = (iconName: string) => {
    switch (iconName) {
      case 'pool':
        return <DualToneIcon name="pool" size={22} />;
      case 'gym':
        return <DualToneIcon name="gym" size={22} />;
      case 'parking':
        return <DualToneIcon name="car" size={22} />;
      case 'shield':
        return <DualToneIcon name="shield" size={22} />;
      case 'playground':
        return <DualToneIcon name="award" size={22} />;
      case 'garden':
        return <DualToneIcon name="trees" size={22} />;
      case 'clubhouse':
        return <DualToneIcon name="users" size={22} />;
      case 'power':
        return <DualToneIcon name="zap" size={22} />;
      default:
        return <DualToneIcon name="building" size={22} />;
    }
  };

  return (
    <div className="min-h-screen bg-white flex flex-col">
      <Header />

      <main className="flex-1 pb-16">
        {/* Blue Search Top Banner */}
        <section className="bg-[#087ed9] text-white pt-5 pb-7">
          <div className="container-site">
            {/* Breadcrumb */}
            <nav aria-label="Breadcrumb" className="text-white/80 text-xs flex items-center gap-1.5 font-medium mb-3">
              <Link href="/" className="hover:text-white transition">
                Home
              </Link>
              <span>/</span>
              <Link href={categoryHref} className="hover:text-white transition">
                {purpose} Properties
              </Link>
              <span>/</span>
              <span aria-current="page" className="text-white font-semibold truncate max-w-xs">
                {property.name}
              </span>
            </nav>

            {/* Embedded Search Bar */}
            <form onSubmit={handleSearchSubmit} className="max-w-3xl">
              <div className="flex flex-col sm:flex-row items-center gap-2">
                <div className="w-full flex-1 flex items-center bg-white rounded-xl shadow-xs overflow-hidden border border-sky-300/40">
                  <div className="relative shrink-0 border-r border-slate-200">
                    <select
                      value={searchCategory}
                      onChange={(e) => setSearchCategory(e.target.value)}
                      aria-label="Search category"
                      className="appearance-none bg-transparent pl-3 pr-7 py-2.5 text-xs font-bold text-slate-700 outline-none cursor-pointer"
                    >
                      <option value="Buy">Buy</option>
                      <option value="Rent">Rent</option>
                      <option value="Resale">Resale</option>
                      <option value="Lease">Lease</option>
                    </select>
                    <ChevronDown
                      size={13}
                      className="text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none"
                    />
                  </div>
                  <div className="flex-1 flex items-center px-3">
                    <MapPin size={16} className="text-slate-400 shrink-0 mr-2" />
                    <label className="sr-only" htmlFor="detail-search">Search by city, locality or property name</label>
                  <input
                    id="detail-search"
                    autoComplete="off"
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search city, locality or property name"
                      className="w-full py-2.5 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full sm:w-auto bg-white hover:bg-slate-50 text-[#087ed9] font-bold text-xs sm:text-sm px-6 py-3 rounded-xl flex items-center justify-center gap-1.5 shrink-0 transition shadow-xs cursor-pointer"
                >
                  <Search size={15} strokeWidth={2.5} />
                  <span>Search</span>
                </button>
              </div>
            </form>
          </div>
        </section>

        {/* Sticky Secondary Tab Navigation */}
        <nav className="bg-white/95 backdrop-blur-md border-b border-slate-200 sticky top-[72px] z-40 shadow-xs">
          <div className="container-site flex items-center gap-6 sm:gap-9 text-xs sm:text-sm font-semibold overflow-x-auto [&::-webkit-scrollbar]:hidden">
            {sectionTabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  id={`tab-${tab.id}`}
                  onClick={() => scrollToSection(tab.id)}
                  className={`py-3.5 transition whitespace-nowrap border-b-2 cursor-pointer ${
                    isActive
                      ? 'border-[#087ed9] text-[#087ed9]'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </nav>

        <div className="container-site pt-6" id="overview">
          {/* Collage adapts to the photo count: 1 photo fills the row, 2–4 photos
              show the hero plus only the side tiles that have a photo. */}
          <div className="flex flex-col md:flex-row gap-3 sm:gap-3.5 w-full h-auto md:h-[430px] lg:h-[460px]">
            {/* Left Big Hero Image */}
            <div className={`w-full ${sidePhotoSlots.length > 0 ? 'md:w-[67%] lg:w-[68%]' : ''} h-[260px] sm:h-[340px] md:h-full rounded-2xl overflow-hidden relative shadow-xs bg-slate-100 min-h-0 shrink-0`}>
              {galleryImages[0] ? (
                <button
                  type="button"
                  aria-label={`Open photo 1 of ${galleryImages.length}`}
                  onClick={(event) => openPhoto(0, event.currentTarget)}
                  className="group block h-full w-full cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white"
                >
                  <img src={galleryImages[0]} alt={property.name} className="w-full h-full object-cover group-hover:scale-103 transition duration-500" />
                </button>
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-slate-400">No photo</div>
              )}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  void toggleWishlist(effectiveProperty);
                }}
                aria-label="Save property"
                aria-disabled={contact.ownerMode}
                className={`absolute top-4 right-4 p-2 rounded-full bg-white/90 shadow-md hover:scale-110 active:scale-95 transition ${contact.ownerMode ? 'opacity-45' : ''}`}
              >
                <Heart
                  size={19}
                  strokeWidth={2}
                  className={isLiked ? 'text-red-500 fill-red-500' : 'text-slate-700'}
                />
              </button>
            </div>

            {/* Right Stack of up to 3 Smaller Images (only slots that have a photo) */}
            {sidePhotoSlots.length > 0 && (
            <div className="w-full md:w-[33%] lg:w-[32%] flex flex-row md:flex-col gap-3 sm:gap-3.5 h-24 sm:h-28 md:h-full min-h-0 shrink-0 md:shrink md:flex-1">
              {sidePhotoSlots.map((slot) => {
                const img = galleryImages[slot];
                const more = slot === 3 ? galleryImages.length - 4 : 0;
                const tile = 'flex-1 min-w-0 min-h-0 w-full h-full rounded-xl sm:rounded-2xl overflow-hidden relative shadow-xs';
                return img ? (
                  <button
                    key={slot}
                    type="button"
                    aria-label={`Open photo ${slot + 1} of ${galleryImages.length}`}
                    onClick={(event) => openPhoto(slot, event.currentTarget)}
                    className={`${tile} group cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white ${more > 0 ? 'bg-slate-900' : 'bg-slate-100'}`}
                  >
                    <img src={img} alt={`${property.name} photo ${slot + 1}`} className={`w-full h-full object-cover group-hover:scale-105 transition duration-500 ${more > 0 ? 'opacity-60' : ''}`} />
                    {more > 0 && (
                      <span className="absolute inset-0 flex items-center justify-center text-white text-xs sm:text-sm font-bold tracking-wide">
                        + {more} View All
                      </span>
                    )}
                  </button>
                ) : null;
              })}
            </div>
            )}
          </div>

          {/* Price, Title & Quick Actions Row */}
          <div className="mt-8 pb-7 border-b border-slate-200">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              {/* Left: Price & Title */}
              <div className="flex flex-col sm:flex-row sm:items-baseline gap-4 sm:gap-7">
                <div>
                  <h2 className="text-3xl font-extrabold text-slate-900 leading-none">
                    {property.price}
                  </h2>
                  {property.pricePerSqft && (
                    <p className="text-xs text-slate-400 font-medium mt-1">
                      {property.pricePerSqft}
                    </p>
                  )}
                </div>

                <div className="sm:border-l sm:border-slate-200 sm:pl-7 space-y-1.5">
                  {property.postedAs && (
                    <div>
                      <PostedAsBadge postedAs={property.postedAs} size="sm" />
                    </div>
                  )}
                  <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                    {property.name}
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-500 flex items-center gap-1.5">
                    <MapPin size={14} className="text-slate-400 shrink-0" />
                    <span>in {property.address || property.area}</span>
                  </p>
                  <MediatorDisclosureBanner postedAs={property.postedAs} className="mt-2 max-w-2xl" />
                </div>
              </div>

              {/* Right: Action Buttons */}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={openVisitModal}
                  className="px-4 py-2.5 border border-slate-200 bg-white text-slate-700 hover:border-[#087ed9] hover:text-[#087ed9] font-semibold text-xs sm:text-sm rounded-[100px] transition text-center cursor-pointer shadow-2xs inline-flex items-center gap-1.5"
                >
                  <CalendarCheck size={15} />
                  <span>Schedule Visit</span>
                </button>
                <button
                  type="button"
                  onClick={openContactModal}
                  className="px-5 py-2.5 border border-[#087ed9] text-[#087ed9] hover:bg-sky-50 font-semibold text-xs sm:text-sm rounded-[100px] transition text-center cursor-pointer shadow-2xs"
                >
                  Send Enquiry
                </button>
                {contact.phone ? (
                  <a
                    data-testid="details-call-owner"
                    href={`tel:${contact.phone.replace(/\s+/g, '')}`}
                    onClick={(e) => {
                      if (!contact.initiateCall()) e.preventDefault();
                    }}
                    className="px-6 h-11 bg-[#087ed9] hover:bg-sky-600 text-white font-semibold text-xs sm:text-sm rounded-[100px] transition text-center shadow-xs cursor-pointer flex items-center gap-1.5"
                  >
                    <Phone size={14} />
                    <span>{contact.phone}</span>
                  </a>
                ) : contact.areaNotPurchased ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 border border-amber-200">
                      Area Not Purchased
                    </span>
                    <Link
                      href={contact.purchaseAreaHref}
                      data-testid="details-purchase-area"
                      className="px-6 h-11 bg-[#087ed9] hover:bg-sky-600 text-white font-semibold text-xs sm:text-sm rounded-[100px] transition text-center shadow-xs cursor-pointer flex items-center gap-1.5"
                    >
                      <span>Purchase This Area</span>
                    </Link>
                  </div>
                ) : (
                  <button
                    type="button"
                    data-testid="details-view-number"
                    disabled={contact.loading}
                    onClick={() => void contact.reveal()}
                    className="px-6 h-11 bg-[#087ed9] hover:bg-sky-600 text-white font-semibold text-xs sm:text-sm rounded-[100px] transition text-center shadow-xs cursor-pointer flex items-center gap-1.5 disabled:opacity-60"
                  >
                    <span>{contact.loading ? 'Loading...' : 'View Number'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Specs Badges Row with Accurate Dual-Tone Icons for each feature */}
            <div className="flex items-center gap-3 sm:gap-4 mt-6 pt-4 overflow-x-auto no-scrollbar pb-1 text-xs sm:text-[13px] text-slate-600 font-medium whitespace-nowrap">
              {specBadges.map((item, idx) => (
                <div key={idx} className="flex items-center gap-3 sm:gap-4 shrink-0">
                  <div className="flex items-center gap-1.5 shrink-0">
                    <DualToneIcon name={item.icon} size={17} />
                    <span>{item.label}</span>
                  </div>
                  <span className="h-3.5 w-[1px] bg-slate-200/90 shrink-0" />
                </div>
              ))}
              {specRows.length > 0 && (
              <button
                onClick={() => setSpecsModalOpen(true)}
                className="text-[#087ed9] hover:underline font-semibold text-xs sm:text-[13px] shrink-0 cursor-pointer ml-1"
              >
                View All
              </button>
              )}
            </div>
          </div>

          {/* Section: About Property */}
          <section className="py-9 border-b border-slate-200" id="highlights">
            <p className="eyebrow text-slate-400">ABOUT PROPERTY</p>
            <h3 className="section-title text-xl sm:text-2xl mt-1 text-slate-900">
              Discover new beginnings
            </h3>
            <p className="text-xs font-bold text-slate-800 mt-2 uppercase tracking-wide">
              ADDRESS: {property.address || `${property.locality}, ${property.city}`}
            </p>

            <div className="mt-3 text-xs sm:text-sm text-slate-600 leading-relaxed max-w-4xl">
              <p>
                {property.description || property.descriptionLong}
              </p>
              {property.descriptionLong && property.description && property.descriptionLong !== property.description && (
                <>
                  {showMoreDesc && <p className="mt-3">{property.descriptionLong}</p>}
                  <button
                    onClick={() => setShowMoreDesc(!showMoreDesc)}
                    className="text-[#087ed9] font-bold text-xs mt-2 hover:underline cursor-pointer block"
                  >
                    {showMoreDesc ? 'Less <<' : 'More >>'}
                  </button>
                </>
              )}
            </div>
          </section>

          {/* Section: Property Details */}
          <section className="py-9 border-b border-slate-200" id="details">
            <p className="eyebrow text-slate-400">PROPERTY DETAILS</p>
            <h3 className="section-title text-xl sm:text-2xl mt-1 text-slate-900">
              Discover new beginnings
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5 sm:gap-4 mt-6">
              {detailCards.map(({ label, value, iconName }) => (
                <div
                  key={label}
                  className="bg-white border border-[#e5eef7] rounded-2xl p-5 flex flex-col justify-between shadow-xs hover:border-[#087ed9]/40 hover:shadow-md transition-all duration-200"
                >
                  <span className="w-12 h-12 rounded-xl bg-[#edf6fd] flex items-center justify-center mb-6 shrink-0">
                    <DualToneIcon name={iconName} size={24} />
                  </span>
                  <div>
                    <p className="text-xs text-slate-400 font-medium">{label}</p>
                    <p className="text-sm sm:text-base font-bold text-slate-900 mt-1 truncate">
                      {value}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Section: Amenities (only when the listing has amenity data) */}
          {amenities.length > 0 && (
          <section className="py-9 border-b border-slate-200" id="amenities">
            <p className="eyebrow text-slate-400">AMENITIES</p>
            <h3 className="section-title text-xl sm:text-2xl mt-1 text-slate-900">
              Discover new beginnings
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 mt-6">
              {amenities.map((item) => (
                <div
                  key={item.title}
                  className="border border-slate-200 rounded-xl p-4.5 bg-white flex items-start gap-3.5 hover:shadow-2xs transition"
                >
                  <span className="p-2.5 rounded-lg bg-sky-50 shrink-0">
                    {renderAmenityIcon(item.icon)}
                  </span>
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">{item.title}</h4>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <p className="text-[11px] text-slate-400 mt-4">
              Illustrative amenities only. Availability varies by property.
            </p>
          </section>
          )}

          {/* Section: Places Nearby (only when the listing has nearby-place data) */}
          {nearby.length > 0 && (
          <section className="py-9 border-b border-slate-200" id="location">
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="eyebrow text-slate-400">PLACES NEARBY</p>
                <h3 className="section-title text-xl sm:text-2xl mt-1 text-slate-900">
                  {[property.locality, property.city].filter(Boolean).join(', ')}
                </h3>
              </div>

              {/* Navigation Arrows */}
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => scrollNearby('left')}
                  aria-label="Previous places"
                  className="p-1.5 text-[#087ed9] hover:bg-sky-50 rounded-full transition cursor-pointer"
                >
                  <ArrowLeft size={18} strokeWidth={2.2} />
                </button>
                <button
                  onClick={() => scrollNearby('right')}
                  aria-label="Next places"
                  className="p-1.5 text-[#087ed9] hover:bg-sky-50 rounded-full transition cursor-pointer"
                >
                  <ArrowRight size={18} strokeWidth={2.2} />
                </button>
              </div>
            </div>

            <div
              ref={nearbyScrollRef}
              className="flex gap-4 overflow-x-auto pb-3 snap-x snap-mandatory scroll-smooth [&::-webkit-scrollbar]:hidden"
            >
              {nearby.map((place) => (
                <div
                  key={place.name}
                  className="w-[260px] sm:w-[280px] shrink-0 border border-slate-200 rounded-xl p-3 bg-white flex items-center gap-3.5 snap-start shadow-2xs hover:border-sky-300 transition"
                >
                  <img
                    src={place.img}
                    alt={place.name}
                    className="w-14 h-14 rounded-lg object-cover shrink-0 bg-slate-100"
                  />
                  <div className="min-w-0">
                    <h4 className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                      {place.name}
                    </h4>
                    <p className="text-xs text-slate-400 mt-0.5 truncate">
                      {place.distance}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <p className="text-[11px] text-slate-400 mt-3">
              Illustrative amenities only. Availability varies by property.
            </p>
          </section>
          )}

          {/* Section: Dealer & Enquiry */}
          <DealerEnquirySection property={property} />

          {/* Section: Q&A / FAQ Box */}
          <section className="py-10">
            <div className="bg-[#e7f6ff] border border-sky-100 rounded-2xl p-6 sm:p-9 shadow-2xs">
              <h3 className="text-xl sm:text-2xl font-bold text-slate-900">
                Got questions about this property
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                Choose a suggested question or ask your own.
              </p>

              {/* Suggested Questions Pills */}
              <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 mt-5">
                {[
                  'Is the price negotiable?',
                  'Are home loans approved?',
                  'Can I schedule a visit today?',
                  'What is the maintenance fee?',
                ].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void handleAskQuestion(q)}
                    className={`px-4 py-2 rounded-full text-xs font-semibold transition cursor-pointer ${
                      answeredQuestion?.q === q
                        ? 'bg-[#087ed9] text-white shadow-xs'
                        : 'bg-white text-slate-800 hover:bg-sky-50 border border-sky-200'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>

              {/* Question Input Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (userQuestion.trim()) {
                    const q = userQuestion.trim();
                    void handleAskQuestion(q).then(() => setUserQuestion(''));
                  }
                }}
                className="mt-5 flex flex-col sm:flex-row gap-2.5 max-w-3xl"
              >
                <input
                  type="text"
                  value={userQuestion}
                  onChange={(e) => setUserQuestion(e.target.value)}
                  placeholder="Type your question here..."
                  className="flex-1 bg-white border border-sky-200 rounded-xl px-4 py-3 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#087ed9]"
                />
                <button
                  type="submit"
                  className="bg-[#087ed9] hover:bg-sky-600 text-white font-semibold text-xs sm:text-sm px-6 h-11 rounded-xl transition shadow-xs cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
                >
                  <Search size={15} />
                  <span>Search</span>
                </button>
              </form>

              {/* Instant Answer Feedback Box */}
              {answeredQuestion && (
                <div className="mt-5 p-4 rounded-xl bg-white border border-sky-200 shadow-2xs animate-in fade-in duration-200">
                  <div className="flex items-start gap-2.5">
                    <MessageSquare size={17} className="text-[#087ed9] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-bold text-slate-900">
                        {answeredQuestion.q}
                      </p>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        {answeredQuestion.a}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Section: Similar Properties (backend similar listings; hidden when there are none) */}
          {similarProperties.length > 0 && (
          <section className="pt-4 pb-10">
            <div className="flex items-center justify-between mb-6">
              <div>
                <p className="eyebrow text-slate-400">SIMILAR PROPERTIES</p>
                <h3 className="section-title text-xl sm:text-2xl mt-1 text-slate-900">
                  Discover new beginnings
                </h3>
              </div>

              {/* Navigation Arrows */}
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => scrollSimilar('left')}
                  aria-label="Previous properties"
                  className="p-1.5 text-[#087ed9] hover:bg-sky-50 rounded-full transition cursor-pointer"
                >
                  <ArrowLeft size={18} strokeWidth={2.2} />
                </button>
                <button
                  onClick={() => scrollSimilar('right')}
                  aria-label="Next properties"
                  className="p-1.5 text-[#087ed9] hover:bg-sky-50 rounded-full transition cursor-pointer"
                >
                  <ArrowRight size={18} strokeWidth={2.2} />
                </button>
              </div>
            </div>

            <div
              ref={similarScrollRef}
              className="grid grid-cols-1 md:grid-cols-3 gap-6"
            >
              {similarProperties.map((p) => (
                <div key={p.id} className="h-full">
                  <PropertyCard
                    property={p}
                    showExplore={true}
                  />
                </div>
              ))}
            </div>
          </section>
          )}
        </div>
      </main>

      {/* Lightbox Photo Gallery Modal */}
      {lightboxOpen && galleryImages.length > 0 && (
        <dialog
          ref={galleryDialogRef}
          aria-label="Property photo gallery"
          onCancel={(event) => {
            event.preventDefault();
            setLightboxOpen(false);
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Tab') return;
            const controls = event.currentTarget.querySelectorAll('button');
            const first = controls[0];
            const last = controls[controls.length - 1];
            if (event.shiftKey && document.activeElement === first) {
              event.preventDefault();
              last?.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault();
              first?.focus();
            }
          }}
          className="fixed inset-0 m-0 hidden h-full max-h-none w-full max-w-none flex-col items-center justify-center bg-black/90 p-4 backdrop:bg-transparent open:flex [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-offset-2 [&_button:focus-visible]:outline-white"
        >
          <button
            type="button"
            autoFocus
            onClick={() => setLightboxOpen(false)}
            aria-label="Close photo gallery"
            className="absolute top-5 right-5 text-white/80 hover:text-white p-2"
          >
            <X size={26} />
          </button>
          <div className="max-w-4xl max-h-[80vh] w-full flex items-center justify-center relative">
            <img
              src={galleryImages[lightboxIndex]}
              alt={`Gallery photo ${lightboxIndex + 1}`}
              className="max-h-[75vh] w-auto max-w-full rounded-xl object-contain shadow-2xl"
            />
            {/* Arrows */}
            <button type="button" aria-label="Previous photo"
              onClick={() =>
                setLightboxIndex(
                  (lightboxIndex - 1 + galleryImages.length) % galleryImages.length
                )
              }
              className="absolute left-2 p-3 bg-black/60 hover:bg-black text-white rounded-full transition"
            >
              <ArrowLeft size={20} />
            </button>
            <button type="button" aria-label="Next photo"
              onClick={() =>
                setLightboxIndex((lightboxIndex + 1) % galleryImages.length)
              }
              className="absolute right-2 p-3 bg-black/60 hover:bg-black text-white rounded-full transition"
            >
              <ArrowRight size={20} />
            </button>
          </div>
          <div className="mt-4 flex max-w-full flex-wrap items-center justify-center gap-2">
            {galleryImages.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Show photo ${i + 1}`}
                aria-current={lightboxIndex === i ? 'true' : undefined}
                onClick={() => setLightboxIndex(i)}
                className={`w-2.5 h-2.5 rounded-full transition ${
                  lightboxIndex === i ? 'bg-white' : 'bg-white/40'
                }`}
              />
            ))}
          </div>
        </dialog>
      )}

      {/* Contact Enquiry Modal */}
      {contactOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 sm:p-7 relative shadow-2xl border border-slate-100">
            <button
              onClick={() => setContactOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 p-1 rounded-full hover:bg-slate-100 transition"
              aria-label="Close modal"
            >
              <X size={20} />
            </button>

            {contactSubmitted ? (
              <div className="py-8 text-center">
                <CheckCircle2 size={48} className="text-emerald-500 mx-auto mb-3" />
                <h3 className="text-xl font-bold text-slate-900">Enquiry Received!</h3>
                <p className="text-sm text-slate-500 mt-2">
                  The {contactRoleLabel(property.postedAs).toLowerCase()} for <strong className="text-slate-800">{property.name}</strong> will contact you shortly.
                </p>
              </div>
            ) : (
              <div>
                <p className="eyebrow text-[#087ed9]">CONNECT WITH {contactRoleLabel(property.postedAs).toUpperCase()}</p>
                <h3 className="text-xl font-bold text-slate-900 mt-1">
                  Enquire about {property.name}
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  {property.bhk} · {property.address || property.propertyType} · {property.price}
                </p>

                <form onSubmit={handleContactSubmit} className="mt-5 space-y-3.5">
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
                        placeholder="you@example.com"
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
                      onClick={() => setContactOpen(false)}
                      className="px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={sending}
                      className="inline-flex items-center justify-center px-5 h-11 text-xs font-semibold text-white bg-[#087ed9] hover:bg-sky-600 rounded-lg transition shadow-sm cursor-pointer disabled:opacity-60"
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

      {/* Site Visit Modal */}
      {visitOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Schedule a site visit"
            className={`no-scrollbar bg-white rounded-2xl w-full max-h-[calc(100dvh-2rem)] overflow-y-auto p-5 sm:p-6 shadow-2xl relative border border-slate-100 ${visitSubmitted ? 'max-w-md' : 'max-w-md sm:max-w-[640px]'}`}
          >
            <button
              type="button"
              onClick={() => setVisitOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 p-1 rounded-full hover:bg-slate-100 transition cursor-pointer"
              aria-label="Close site visit dialog"
            >
              <X size={18} />
            </button>

            {visitSubmitted ? (
              <div className="py-6 text-center">
                <div className="w-12 h-12 rounded-full bg-green-100 text-green-600 flex items-center justify-center mx-auto mb-3">
                  <CheckCircle2 size={28} />
                </div>
                <h3 className="font-bold text-lg text-slate-900">Site Visit Requested!</h3>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  Your visit request has been sent to the property owner for confirmation.
                </p>
                <div className="mt-5 flex justify-center gap-3">
                  <Link
                    href="/activity?tab=visits"
                    className="inline-flex items-center px-4 h-10 rounded-lg bg-[#087ed9] text-white text-xs font-semibold hover:bg-sky-600 transition"
                  >
                    View in My Activity
                  </Link>
                  <button
                    type="button"
                    onClick={() => setVisitOpen(false)}
                    className="px-4 h-10 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <h3 className="font-bold text-lg text-slate-900">Schedule a Site Visit</h3>
                <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{property.name}</p>

                <form onSubmit={handleVisitSubmit} className="mt-5 space-y-4">
                  <VisitDateTimePicker
                    value={visitDateTime}
                    onChange={(v) => {
                      setVisitDateTime(v);
                      setVisitError('');
                    }}
                  />

                  <div>
                    <label htmlFor="visit-note" className="block text-xs font-semibold text-slate-700 mb-1">
                      Note for Owner <span className="font-normal text-slate-400">(optional)</span>
                    </label>
                    <textarea
                      id="visit-note"
                      rows={2}
                      maxLength={500}
                      placeholder="Any timing preference or questions for the visit..."
                      value={visitNote}
                      onChange={(e) => setVisitNote(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-hidden focus:border-[#087ed9] resize-none"
                    />
                  </div>

                  {visitError && <p role="alert" className="text-xs font-medium text-red-600">{visitError}</p>}

                  <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4">
                    <p aria-live="polite" data-testid="visit-summary" className="w-full text-sm font-semibold text-slate-900 sm:mr-auto sm:w-auto">
                      {new Date(visitDateTime).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}
                    </p>
                    <button
                      type="button"
                      onClick={() => setVisitOpen(false)}
                      className="px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={visitBusy}
                      className="inline-flex items-center justify-center px-5 h-10 text-xs font-semibold text-white bg-[#087ed9] hover:bg-sky-600 rounded-lg transition shadow-sm cursor-pointer disabled:opacity-60"
                    >
                      {visitBusy ? 'Requesting…' : 'Request Visit'}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Specs Detail Modal */}
      {specsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl relative border border-slate-100">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-lg text-slate-900">
                  Property Features & Overview
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{property.name}</p>
              </div>
              <button
                onClick={() => setSpecsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-full transition cursor-pointer"
                aria-label="Close dialog"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3.5 py-5 text-xs sm:text-sm">
              {specRows.map((row) => (
                <div key={row.label} className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50">
                  <DualToneIcon name={row.icon} size={20} />
                  <div>
                    <p className="text-[11px] text-slate-400">{row.label}</p>
                    <p className="font-bold text-slate-800">{row.value}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                onClick={() => setSpecsModalOpen(false)}
                className="inline-flex items-center justify-center px-5 h-11 bg-[#087ed9] text-white text-xs font-semibold rounded-lg hover:bg-sky-600 transition cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
