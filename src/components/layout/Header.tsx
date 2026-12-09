"use client";

import { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { formatPhoneDisplay, getProfile, type Profile } from '@/lib/profile';
import { logoutSession, roleLabel } from '@/lib/api/auth';
import { errorMessage } from '@/lib/api/client';
import { type BackendRole, useSession } from '@/lib/api/session';
import { switchWorkspaceRole } from '@/lib/roleSwitch';
import { NotificationBell } from '@/components/common/notification-bell';
import { useWishlist } from '@/lib/wishlist';
import {
  Menu,
  X,
  ChevronDown,
  ChevronRight,
  CircleUserRound,
  Heart,
  Building2,
  Home,
  ShieldCheck,
  Sparkles,
  MapPin,
  Tag,
  Key,
  ExternalLink,
  LogOut,
  User,
  Activity,
  Layers,
  ArrowRight,
  Check,
  LayoutDashboard,
  MessageSquare,
  PlusCircle,
} from 'lucide-react';

/* 1. Large Buy Mega Menu Data */
const buyMegaData = {
  types: [
    { label: 'Flats & Apartments', sub: '1, 2, 3 BHK high-rise & gated flats', href: '/buy?type=Apartments' },
    { label: 'Independent House / Villa', sub: 'Luxury villas & private residences', href: '/buy?type=Villa' },
    { label: 'Residential Plots', sub: 'CMDA / DTCP approved layout plots', href: '/buy?type=Plots' },
    { label: 'Commercial Properties', sub: 'Retail showrooms & office spaces', href: '/buy?type=Commercial' },
    { label: 'Land & Acreage', sub: 'Agricultural & investment land parcels', href: '/buy?type=Land' },
  ],
  budgets: [
    { label: 'Under ₹30 Lac', sub: 'Budget & starter homes', href: '/buy?maxPrice=3000000' },
    { label: '₹30 Lac – ₹50 Lac', sub: 'Affordable family homes', href: '/buy?minPrice=3000000&maxPrice=5000000' },
    { label: '₹50 Lac – ₹1.5 Cr', sub: 'Mid-segment residences', href: '/buy?minPrice=5000000&maxPrice=15000000' },
    { label: 'Luxury Above ₹1.5 Cr', sub: 'Penthouses & sea-facing villas', href: '/buy?minPrice=15000000' },
  ],
  statuses: [
    { label: 'Ready to Move', href: '/buy?status=Ready' },
    { label: 'Under Construction', href: '/buy?status=Ongoing' },
    { label: 'New Launch', href: '/buy?status=New' },
  ],
  localities: [
    { name: 'Anna Nagar', tag: 'Upscale avenues & metro', href: '/buy?locality=Anna Nagar' },
    { name: 'Adyar & Besant Nagar', tag: 'South Chennai coastal elegance', href: '/buy?locality=Adyar' },
    { name: 'OMR (IT Corridor)', tag: 'Tech parks & integrated townships', href: '/buy?locality=OMR' },
    { name: 'Velachery', tag: 'Prime hub & shopping malls', href: '/buy?locality=Velachery' },
    { name: 'ECR Beach Road', tag: 'Luxury villas & sea breeze', href: '/buy?locality=ECR' },
    { name: 'Porur & T. Nagar', tag: 'Central trade & family hubs', href: '/buy?locality=Porur' },
  ],
};

/* 2. Large Rent Mega Menu Data */
const rentMegaData = {
  bedrooms: [
    { label: '1 BHK Flats & Compacts', sub: 'Ideal for singles & bachelors', href: '/rent?bhk=1' },
    { label: '2 BHK Family Apartments', sub: 'Most popular rental format', href: '/rent?bhk=2' },
    { label: '3 BHK Spacious Residences', sub: 'Clubhouse & modern amenities', href: '/rent?bhk=3' },
    { label: '4+ BHK Penthouses & Villas', sub: 'Luxury private homes for rent', href: '/rent?bhk=4+' },
  ],
  categories: [
    { label: 'Flats & Apartments', sub: 'High-rise & gated community flats', href: '/rent?type=Apartments' },
    { label: 'Independent Houses & Villas', sub: 'Private garden, parking & terrace', href: '/rent?type=House' },
    { label: 'Fully Furnished Homes', sub: 'Move in ready with appliances', href: '/rent?furnished=FURNISHED' },
    { label: 'Semi-Furnished Apartments', sub: 'Wardrobes & modular kitchen', href: '/rent?furnished=SEMI_FURNISHED' },
    { label: 'Commercial Offices & Shops', sub: 'Retail spaces, clinics & offices', href: '/rent?type=Commercial' },
  ],
  budgets: [
    { label: 'Under ₹25k', href: '/rent?maxPrice=25000' },
    { label: '₹25k – ₹50k', href: '/rent?minPrice=25000&maxPrice=50000' },
    { label: '₹50k – ₹1L', href: '/rent?minPrice=50000&maxPrice=100000' },
    { label: 'Above ₹1L', href: '/rent?minPrice=100000' },
  ],
  hotspots: [
    { name: 'OMR Tech Corridor', tag: 'Navalur, Sholinganallur, Thoraipakkam', href: '/rent?locality=OMR' },
    { name: 'Velachery & Guindy', tag: 'Metro hub & easy airport access', href: '/rent?locality=Velachery' },
    { name: 'Anna Nagar & Kilpauk', tag: 'Prime educational & residential hub', href: '/rent?locality=Anna Nagar' },
    { name: 'Adyar & Thiruvanmiyur', tag: 'Walk to beach & South Chennai', href: '/rent?locality=Adyar' },
    { name: 'Alwarpet & Nungambakkam', tag: 'Central Chennai high-end living', href: '/rent?locality=Alwarpet' },
  ],
};

/* 2b. Resale Mega Menu Data */
const resaleMegaData = {
  bedrooms: [
    { label: '1 BHK Resale Flats', sub: 'Affordable ready-to-move homes', href: '/resale?bhk=1' },
    { label: '2 BHK Resale Apartments', sub: 'Most popular resale format', href: '/resale?bhk=2' },
    { label: '3 BHK Resale Homes', sub: 'Spacious homes in settled areas', href: '/resale?bhk=3' },
    { label: '4+ BHK Resale Villas', sub: 'Premium pre-owned residences', href: '/resale?bhk=4+' },
  ],
  categories: [
    { label: 'Resale Apartments', sub: 'Established communities', href: '/resale?type=Apartments' },
    { label: 'Independent Houses', sub: 'Own land, parking & terrace', href: '/resale?type=House' },
    { label: 'Resale Villas', sub: 'Private gated villas', href: '/resale?type=Villa' },
    { label: 'Plots & Land', sub: 'Approved resale plots', href: '/resale?type=Plots' },
    { label: 'Commercial Resale', sub: 'Shops & offices', href: '/resale?type=Commercial' },
  ],
  budgets: [
    { label: 'Under ₹50 Lac', href: '/resale?maxPrice=5000000' },
    { label: '₹50L – ₹1 Cr', href: '/resale?minPrice=5000000&maxPrice=10000000' },
    { label: '₹1 Cr – ₹2 Cr', href: '/resale?minPrice=10000000&maxPrice=20000000' },
    { label: 'Above ₹2 Cr', href: '/resale?minPrice=20000000' },
  ],
  hotspots: [
    { name: 'OMR Tech Corridor', tag: 'Navalur, Sholinganallur, Thoraipakkam', href: '/resale?locality=OMR' },
    { name: 'Velachery & Guindy', tag: 'Metro hub & easy airport access', href: '/resale?locality=Velachery' },
    { name: 'Anna Nagar & Kilpauk', tag: 'Prime educational & residential hub', href: '/resale?locality=Anna Nagar' },
    { name: 'Adyar & Thiruvanmiyur', tag: 'Walk to beach & South Chennai', href: '/resale?locality=Adyar' },
    { name: 'Tambaram & Chromepet', tag: 'Value homes with rail connectivity', href: '/resale?locality=Tambaram' },
  ],
};

/* 3. Large New Projects Mega Menu Data */
const projectsMegaData = {
  stages: [
    { label: 'Newly Launched Projects', sub: 'Pre-launch pricing & early offers', href: '/projects?status=New' },
    { label: 'Under Construction', sub: 'Flexible construction-linked milestones', href: '/projects?status=Ongoing' },
    { label: 'Ready to Move In Projects', sub: 'Zero GST, instant possession', href: '/projects?status=Ready' },
  ],
  collections: [
    { label: 'RERA Approved Communities', sub: '100% verified legal clear titles', href: '/projects?filter=rera' },
    { label: 'Gated Integrated Townships', sub: 'Schools, retail & lifestyle club inside', href: '/projects?filter=gated' },
    { label: 'Luxury Beachfront Villas', sub: 'Private infinity pools & ocean view', href: '/projects?locality=ECR' },
    { label: 'High-Rise Panoramic Towers', sub: 'Skyline views & designer penthouses', href: '/projects?type=Apartment' },
  ],
  corridors: [
    { name: 'OMR Phase 2 (Siruseri)', tag: 'Highest rental yield & IT boom', href: '/projects?locality=OMR' },
    { name: 'ECR Coastline & Kovalam', tag: 'Scenic beach retreats & villas', href: '/projects?locality=ECR' },
    { name: 'GST Road & Tambaram', tag: 'Transit hub & SEZ commercial belt', href: '/projects?locality=Tambaram' },
    { name: 'Porur & West Metro Extension', tag: 'Rapidly appreciating family corridor', href: '/projects?locality=Porur' },
  ],
};

/* 4. Large For Property Owners Mega Menu Data */

/* 5. Large For Dealers Mega Menu Data */

/** Owner workspace links shown instead of Buyer navigation while the active role is OWNER. */
const OWNER_HEADER_LINKS = [
  { label: 'Dashboard', href: '/owner/dashboard' },
  { label: 'My Properties', href: '/owner/dashboard/properties' },
  { label: 'Add Property', href: '/owner/dashboard/add-property' },
  { label: 'Leads', href: '/owner/dashboard/leads' },
  { label: 'Plan & Payments', href: '/owner/dashboard/payments' },
  { label: 'Profile', href: '/profile' },
];

export default function Header() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const [userDropdown, setUserDropdown] = useState(false);
  const pathname = usePathname();
  const wishlistCount = useWishlist().length;
  const [profile, setProfile] = useState<Profile | null>(null);

  const headerRef = useRef<HTMLElement>(null);
  const userDropdownRef = useRef<HTMLDivElement>(null);
  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const handleDropdownEnter = (name: string) => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
    setActiveDropdown(name);
  };

  const handleDropdownLeave = () => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    hoverTimeoutRef.current = setTimeout(() => {
      setActiveDropdown(null);
    }, 220);
  };

  const { session } = useSession();
  const [roleSwitchBusy, setRoleSwitchBusy] = useState(false);
  const [roleSwitchError, setRoleSwitchError] = useState('');

  // Sync profile from storage & listen to updates
  useEffect(() => {
    const sync = () => setProfile(getProfile());
    sync();
    window.addEventListener('profile-change', sync);
    return () => window.removeEventListener('profile-change', sync);
  }, []);

  // Close menus on page route changes
  useEffect(() => {
    setOpen(false);
    setActiveDropdown(null);
    setUserDropdown(false);
  }, [pathname]);

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  // Click outside to dismiss dropdowns
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setActiveDropdown(null);
        setUserDropdown(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveDropdown(null);
        setUserDropdown(false);
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const closeMenu = () => {
    setOpen(false);
    setActiveDropdown(null);
  };

  const logout = async () => {
    await logoutSession();
    setProfile(null);
    setUserDropdown(false);
    router.push('/');
  };

  const handleHeaderRoleSwitch = async (targetRole: BackendRole) => {
    if (roleSwitchBusy) return;
    setRoleSwitchBusy(true);
    setRoleSwitchError('');
    try {
      const { destination } = await switchWorkspaceRole(targetRole, availableRoles, activeBackendRole);
      setUserDropdown(false);
      setOpen(false);
      router.push(destination);
    } catch (e) {
      setRoleSwitchError(errorMessage(e, e instanceof Error ? e.message : 'Could not switch workspace right now.'));
    } finally {
      setRoleSwitchBusy(false);
    }
  };

  const availableRoles = session?.availableRoles || [];
  const activeBackendRole: BackendRole =
    session?.role || (profile?.role === 'owner' ? 'OWNER' : profile?.role === 'dealer' ? 'BROKER' : 'BUYER');
  const isOwnerSession = !!profile && activeBackendRole === 'OWNER';
  const hideOwnerTopNav = isOwnerSession && (pathname === '/profile' || pathname.startsWith('/profile/'));
  const displayContact = profile?.email || formatPhoneDisplay(profile?.mobile) || 'Signed in';


  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-50 bg-white border-b border-slate-100 shadow-2xs"
    >
      <div className="relative flex h-18 w-full items-center justify-between gap-3 px-4 sm:px-6 lg:gap-5 lg:px-10 2xl:px-14">
        {/* Brand Logo */}
        <Link
          href={isOwnerSession ? '/owner/dashboard' : '/'}
          className="flex items-center gap-2 text-[#087ed9] font-extrabold text-xl tracking-tight shrink-0"
        >
          <Image src="/restamp-logo.svg" alt="Restamp" width={149} height={40} className="h-10 w-auto" priority />
        </Link>

        {/* Desktop Navigation Links */}
        <nav className="hidden md:flex items-center gap-1 lg:gap-2.5 text-sm font-medium">
          {/* Owner: Owner workspace links only (hidden on /profile where the left sidebar already lists them). */}
          {isOwnerSession ? (
            !hideOwnerTopNav &&
            OWNER_HEADER_LINKS.map((l) => {
              const active = l.href === '/owner/dashboard' ? pathname === l.href : pathname.startsWith(l.href);
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  data-testid="owner-header-link"
                  className={`flex items-center py-2 px-3 rounded-xl transition ${
                    active ? 'text-[#087ed9] font-bold bg-sky-50' : 'text-slate-700 hover:text-[#087ed9] hover:bg-slate-50'
                  }`}
                >
                  {l.label}
                </Link>
              );
            })
          ) : (
          <>
          {/* 1. BUY TAB */}
          <div
            className="relative py-4"
            onMouseEnter={() => handleDropdownEnter('Buy')}
            onMouseLeave={handleDropdownLeave}
          >
            <Link
              href="/buy"
              onClick={() => setActiveDropdown(null)}
              className={`flex items-center gap-1.5 py-2 px-3 rounded-xl transition cursor-pointer ${
                pathname.startsWith('/buy') || activeDropdown === 'Buy'
                  ? 'text-[#087ed9] font-bold bg-sky-50'
                  : 'text-slate-700 hover:text-[#087ed9] hover:bg-slate-50'
              }`}
            >
              <span>Buy</span>
              <ChevronDown
                size={14}
                className={`transition-transform duration-200 ${
                  activeDropdown === 'Buy' ? 'rotate-180 text-[#087ed9]' : 'text-slate-400'
                }`}
              />
            </Link>
          </div>

          {/* 2. RENT TAB */}
          <div
            className="relative py-4"
            onMouseEnter={() => handleDropdownEnter('Rent')}
            onMouseLeave={handleDropdownLeave}
          >
            <Link
              href="/rent"
              onClick={() => setActiveDropdown(null)}
              className={`flex items-center gap-1.5 py-2 px-3 rounded-xl transition cursor-pointer ${
                pathname.startsWith('/rent') || activeDropdown === 'Rent'
                  ? 'text-[#087ed9] font-bold bg-sky-50'
                  : 'text-slate-700 hover:text-[#087ed9] hover:bg-slate-50'
              }`}
            >
              <span>Rent</span>
              <ChevronDown
                size={14}
                className={`transition-transform duration-200 ${
                  activeDropdown === 'Rent' ? 'rotate-180 text-[#087ed9]' : 'text-slate-400'
                }`}
              />
            </Link>
          </div>

          {/* 2b. RESALE TAB */}
          <div
            className="relative py-4"
            onMouseEnter={() => handleDropdownEnter('Resale')}
            onMouseLeave={handleDropdownLeave}
          >
            <Link
              href="/resale"
              onClick={() => setActiveDropdown(null)}
              className={`flex items-center gap-1.5 py-2 px-3 rounded-xl transition cursor-pointer ${
                pathname.startsWith('/resale') || activeDropdown === 'Resale'
                  ? 'text-[#087ed9] font-bold bg-sky-50'
                  : 'text-slate-700 hover:text-[#087ed9] hover:bg-slate-50'
              }`}
            >
              <span>Resale</span>
              <ChevronDown
                size={14}
                className={`transition-transform duration-200 ${
                  activeDropdown === 'Resale' ? 'rotate-180 text-[#087ed9]' : 'text-slate-400'
                }`}
              />
            </Link>
          </div>

          </>
          )}
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-2 sm:gap-3 text-slate-700">
          {isOwnerSession && (
            <Link
              href="/sell"
              data-testid="header-list-property-btn"
              className="hidden sm:flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:border-slate-300 hover:shadow-xs transition"
            >
              List Your Property
            </Link>
          )}

          {/* Wishlist (Buyer navigation: hidden for Owners) */}
          {!isOwnerSession && (
          <Link
            aria-label="Saved homes"
            href="/saved"
            className="relative p-2.5 hover:bg-slate-100 rounded-xl transition text-slate-600 hover:text-rose-600 flex items-center justify-center"
          >
            <Heart size={20} />
            {wishlistCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                {wishlistCount}
              </span>
            )}
          </Link>
          )}

          {profile && <NotificationBell profile={profile} />}

          {/* Profile Trigger */}
          <div ref={userDropdownRef} className="relative">
            {profile ? (
              <button
                type="button"
                onClick={() => setUserDropdown(!userDropdown)}
                className="flex items-center gap-1.5 p-1 rounded-full hover:ring-2 hover:ring-sky-200 transition cursor-pointer"
                aria-label="User Account"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#087ed9] text-xs font-bold text-white shadow-xs">
                  {(profile.name || 'U').charAt(0).toUpperCase()}
                </span>
              </button>
            ) : (
              <Link
                href="/login"
                aria-label="Login"
                className="p-2.5 hover:bg-slate-100 rounded-xl transition text-slate-600 hover:text-slate-900 flex items-center justify-center"
              >
                <User size={20} />
              </Link>
            )}

            {/* User Dropdown */}
            {userDropdown && profile && (
              <div className="absolute right-0 top-full mt-2 w-64 rounded-2xl border border-slate-100 bg-white p-2 shadow-xl z-50 animate-fadeIn">
                <div className="p-3 border-b border-slate-100">
                  <p className="text-xs font-bold text-slate-900 truncate">{profile.name || 'User Profile'}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">{displayContact}</p>
                  <span className="mt-2 inline-block rounded-full bg-sky-50 px-2.5 py-0.5 text-[10px] font-semibold text-[#087ed9]">
                    {roleLabel(activeBackendRole)}
                  </span>
                </div>

                {availableRoles.length > 1 && (
                  <div className="px-2 py-2 border-b border-slate-100">
                    <p className="px-1 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Switch Workspace
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {availableRoles.map((r) => {
                        const active = r === activeBackendRole;
                        return (
                          <button
                            key={r}
                            type="button"
                            data-testid={`header-switch-role-${r}`}
                            disabled={roleSwitchBusy || active}
                            onClick={() => handleHeaderRoleSwitch(r)}
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer disabled:cursor-default ${
                              active
                                ? 'bg-[#087ed9] text-white'
                                : 'bg-slate-100 text-slate-700 hover:bg-sky-50 hover:text-[#087ed9]'
                            }`}
                          >
                            {roleLabel(r)}
                          </button>
                        );
                      })}
                    </div>
                    {roleSwitchError && (
                      <p className="px-1 pt-1.5 text-[11px] font-medium text-rose-600">{roleSwitchError}</p>
                    )}
                  </div>
                )}

                <div className="py-1" data-testid="user-dropdown-links">
                  <Link
                    href="/profile"
                    onClick={() => setUserDropdown(false)}
                    className="flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#087ed9] rounded-xl transition"
                  >
                    <User size={15} className="text-slate-400" />
                    My Profile
                  </Link>
                  {activeBackendRole === 'OWNER' ? (
                    <>
                      <Link
                        href="/owner/dashboard"
                        onClick={() => setUserDropdown(false)}
                        className="flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#087ed9] rounded-xl transition"
                      >
                        <LayoutDashboard size={15} className="text-[#087ed9]" />
                        Owner Dashboard
                      </Link>
                      <Link
                        href="/owner/dashboard/add-property"
                        onClick={() => setUserDropdown(false)}
                        className="flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#087ed9] rounded-xl transition"
                      >
                        <PlusCircle size={15} className="text-slate-400" />
                        Add Property
                      </Link>
                      <Link
                        href="/owner/dashboard/properties"
                        onClick={() => setUserDropdown(false)}
                        className="flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#087ed9] rounded-xl transition"
                      >
                        <Building2 size={15} className="text-slate-400" />
                        My Properties
                      </Link>
                      <Link
                        href="/owner/dashboard/leads"
                        onClick={() => setUserDropdown(false)}
                        className="flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#087ed9] rounded-xl transition"
                      >
                        <MessageSquare size={15} className="text-slate-400" />
                        Leads
                      </Link>
                    </>
                  ) : (
                    <>
                      {activeBackendRole === 'BROKER' && (
                        <Link
                          href="/dealer/dashboard"
                          onClick={() => setUserDropdown(false)}
                          className="flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#087ed9] rounded-xl transition"
                        >
                          <ShieldCheck size={15} className="text-[#087ed9]" />
                          Dealer Console
                        </Link>
                      )}
                      {!isOwnerSession && (
                      <Link
                        href="/saved"
                        onClick={() => setUserDropdown(false)}
                        className="flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#087ed9] rounded-xl transition"
                      >
                        <Heart size={15} className="text-slate-400" />
                        Saved Homes
                      </Link>
                      )}
{!isOwnerSession && (
                      <Link
                        href="/activity"
                        onClick={() => setUserDropdown(false)}
                        className="flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#087ed9] rounded-xl transition"
                      >
                        <Activity size={15} className="text-slate-400" />
                        My Activity
                      </Link>
                      )}
                    </>
                  )}
                </div>

                <div className="pt-1 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={logout}
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl transition cursor-pointer"
                  >
                    <LogOut size={15} />
                    Sign Out
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Hamburger Menu Toggle Button */}
          <button
            type="button"
            className="p-2 hover:bg-slate-100 rounded-xl transition text-slate-700 cursor-pointer flex items-center justify-center"
            aria-label={open ? 'Close navigation' : 'Open navigation'}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>

        {/* =========================================================================
            LARGE FULL-CONTAINER MEGA DROPDOWN (Positioned relative to container-site)
           ========================================================================= */}
        {activeDropdown && (
          <div
            className="absolute top-full left-0 right-0 mx-auto max-w-[1180px] px-6 pt-2 z-50 animate-fadeIn"
            onMouseEnter={() => {
              if (hoverTimeoutRef.current) {
                clearTimeout(hoverTimeoutRef.current);
                hoverTimeoutRef.current = null;
              }
            }}
            onMouseLeave={handleDropdownLeave}
          >
            <div className="rounded-[28px] border border-slate-100/90 bg-white p-7 sm:p-8 shadow-[0_25px_70px_rgba(0,0,0,0.18)]">
              {/* ----------------- 1. BUY LARGE DROPDOWN ----------------- */}
              {activeDropdown === 'Buy' && (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
                  {/* Col 1: Property Types (3 cols) */}
                  <div className="md:col-span-3">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-4">
                      Property Types
                    </p>
                    <div className="space-y-3">
                      {buyMegaData.types.map((item) => (
                        <Link
                          key={item.label}
                          href={item.href}
                          onClick={() => setActiveDropdown(null)}
                          className="group block"
                        >
                          <p className="text-xs font-bold text-slate-800 group-hover:text-[#087ed9] transition">
                            {item.label}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                            {item.sub}
                          </p>
                        </Link>
                      ))}
                    </div>

                    <div className="mt-5 pt-4 border-t border-slate-100">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                        Status & Availability
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {buyMegaData.statuses.map((st) => (
                          <Link
                            key={st.label}
                            href={st.href}
                            onClick={() => setActiveDropdown(null)}
                            className="rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#087ed9] hover:bg-sky-50 hover:text-[#087ed9] transition"
                          >
                            {st.label}
                          </Link>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Col 2: By Budget & Bedrooms (3 cols) */}
                  <div className="md:col-span-3">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-4">
                      By Budget
                    </p>
                    <div className="space-y-3">
                      {buyMegaData.budgets.map((item) => (
                        <Link
                          key={item.label}
                          href={item.href}
                          onClick={() => setActiveDropdown(null)}
                          className="group block"
                        >
                          <p className="text-xs font-bold text-slate-800 group-hover:text-[#087ed9] transition">
                            {item.label}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                            {item.sub}
                          </p>
                        </Link>
                      ))}
                    </div>

                    <div className="mt-5 pt-4 border-t border-slate-100">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                        Quick BHK Filter
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {['1 BHK', '2 BHK', '3 BHK', '4+ BHK'].map((bhk, i) => (
                          <Link
                            key={bhk}
                            href={`/buy?bhk=${i === 3 ? '4+' : i + 1}`}
                            onClick={() => setActiveDropdown(null)}
                            className="rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#087ed9] hover:bg-sky-50 hover:text-[#087ed9] transition"
                          >
                            {bhk}
                          </Link>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Col 3: Top Localities (3 cols) */}
                  <div className="md:col-span-3 rounded-2xl bg-slate-50/70 p-5 border border-slate-100">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-3.5">
                      Top Chennai Localities
                    </p>
                    <div className="space-y-3">
                      {buyMegaData.localities.map((item) => (
                        <Link
                          key={item.name}
                          href={item.href}
                          onClick={() => setActiveDropdown(null)}
                          className="group block"
                        >
                          <p className="text-xs font-bold text-slate-800 group-hover:text-[#087ed9] transition">
                            {item.name}
                          </p>
                          <p className="text-[10px] text-slate-400 mt-0.5 line-clamp-1">
                            {item.tag}
                          </p>
                        </Link>
                      ))}
                    </div>
                  </div>

                  {/* Col 4: Featured Promo Card (3 cols) */}
                  <div className="bg-gradient-to-br from-sky-50 to-white border border-sky-100 text-slate-900 md:col-span-3 rounded-2xl p-6 flex flex-col justify-between shadow-md relative overflow-hidden">
                    <div className="relative z-10">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#087ed9]/30 border border-[#38bdf8]/40 px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide text-[#38bdf8] uppercase">
                        Zero Brokerage Assurance
                      </span>
                      <h4 className="text-base font-extrabold text-slate-900 mt-3 leading-tight">
                        Direct From Verified Owners
                      </h4>
                      <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                        Skip middleman commissions completely. Connect with genuine home sellers in Chennai directly.
                      </p>
                    </div>

                    <div className="relative z-10 pt-5 space-y-2.5">
                      <Link
                        href="/buy"
                        onClick={() => setActiveDropdown(null)}
                        className="flex items-center justify-center gap-1.5 w-full rounded-xl bg-[#087ed9] h-11 text-xs font-bold text-white hover:bg-[#0070c9] shadow-sm transition"
                      >
                        Explore All Buy Homes <ArrowRight size={13} />
                      </Link>
                      {isOwnerSession && (
                        <Link
                          href="/sell"
                          onClick={() => setActiveDropdown(null)}
                          className="block text-center text-[11px] font-medium text-slate-500 hover:text-[#087ed9] transition"
                        >
                          Selling your property? List Your Property →
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* ----------------- 2. RENT LARGE DROPDOWN ----------------- */}
              {activeDropdown === 'Rent' && (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
                  {/* Col 1: Bedrooms (3 cols) */}
                  <div className="md:col-span-3">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-4">
                      By Configuration
                    </p>
                    <div className="space-y-3">
                      {rentMegaData.bedrooms.map((item) => (
                        <Link
                          key={item.label}
                          href={item.href}
                          onClick={() => setActiveDropdown(null)}
                          className="group block"
                        >
                          <p className="text-xs font-bold text-slate-800 group-hover:text-[#087ed9] transition">
                            {item.label}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                            {item.sub}
                          </p>
                        </Link>
                      ))}
                    </div>

                    <div className="mt-5 pt-4 border-t border-slate-100">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                        Monthly Rent Budget
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {rentMegaData.budgets.map((b) => (
                          <Link
                            key={b.label}
                            href={b.href}
                            onClick={() => setActiveDropdown(null)}
                            className="rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#087ed9] hover:bg-sky-50 hover:text-[#087ed9] transition"
                          >
                            {b.label}
                          </Link>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Col 2: Categories (3 cols) */}
                  <div className="md:col-span-3">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-4">
                      Property Category
                    </p>
                    <div className="space-y-3">
                      {rentMegaData.categories.map((item) => (
                        <Link
                          key={item.label}
                          href={item.href}
                          onClick={() => setActiveDropdown(null)}
                          className="group block"
                        >
                          <p className="text-xs font-bold text-slate-800 group-hover:text-[#087ed9] transition">
                            {item.label}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                            {item.sub}
                          </p>
                        </Link>
                      ))}
                    </div>
                  </div>

                  {/* Col 3: Rental Hotspots (3 cols) */}
                  <div className="md:col-span-3 rounded-2xl bg-slate-50/70 p-5 border border-slate-100">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-3.5">
                      Top Rental Hotspots
                    </p>
                    <div className="space-y-3">
                      {rentMegaData.hotspots.map((item) => (
                        <Link
                          key={item.name}
                          href={item.href}
                          onClick={() => setActiveDropdown(null)}
                          className="group block"
                        >
                          <p className="text-xs font-bold text-slate-800 group-hover:text-[#087ed9] transition">
                            {item.name}
                          </p>
                          <p className="text-[10px] text-slate-400 mt-0.5 line-clamp-1">
                            {item.tag}
                          </p>
                        </Link>
                      ))}
                    </div>
                  </div>

                  {/* Col 4: Featured Promo Card (3 cols) */}
                  <div className="md:col-span-3 rounded-2xl bg-gradient-to-br from-sky-50 via-white to-blue-50/70 border border-sky-100 p-6 flex flex-col justify-between shadow-xs">
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#087ed9] px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide text-white uppercase">
                        Direct Landlords
                      </span>
                      <h4 className="text-base font-extrabold text-slate-900 mt-3 leading-tight">
                        Zero Commission Rentals
                      </h4>
                      <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                        Rent genuine homes directly from landlords. Encrypted phone number privacy protection included.
                      </p>
                    </div>

                    <div className="pt-5 space-y-2.5">
                      <Link
                        href="/rent"
                        onClick={() => setActiveDropdown(null)}
                        className="flex items-center justify-center gap-1.5 w-full rounded-xl bg-[#087ed9] h-11 text-xs font-bold text-white hover:bg-[#0070c9] shadow-sm transition"
                      >
                        Browse Rentals <ArrowRight size={13} />
                      </Link>
                      {isOwnerSession && (
                        <Link
                          href="/sell?purpose=Rent"
                          onClick={() => setActiveDropdown(null)}
                          className="block text-center text-[11px] font-medium text-slate-500 hover:text-[#087ed9] transition"
                        >
                          Owner? List Your Property →
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* ----------------- 2b. RESALE LARGE DROPDOWN ----------------- */}
              {activeDropdown === 'Resale' && (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
                  {/* Col 1: Bedrooms (3 cols) */}
                  <div className="md:col-span-3">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-4">
                      By Configuration
                    </p>
                    <div className="space-y-3">
                      {resaleMegaData.bedrooms.map((item) => (
                        <Link
                          key={item.label}
                          href={item.href}
                          onClick={() => setActiveDropdown(null)}
                          className="group block"
                        >
                          <p className="text-xs font-bold text-slate-800 group-hover:text-[#087ed9] transition">
                            {item.label}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                            {item.sub}
                          </p>
                        </Link>
                      ))}
                    </div>

                    <div className="mt-5 pt-4 border-t border-slate-100">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                        Resale Budget
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {resaleMegaData.budgets.map((b) => (
                          <Link
                            key={b.label}
                            href={b.href}
                            onClick={() => setActiveDropdown(null)}
                            className="rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#087ed9] hover:bg-sky-50 hover:text-[#087ed9] transition"
                          >
                            {b.label}
                          </Link>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Col 2: Categories (3 cols) */}
                  <div className="md:col-span-3">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-4">
                      Property Category
                    </p>
                    <div className="space-y-3">
                      {resaleMegaData.categories.map((item) => (
                        <Link
                          key={item.label}
                          href={item.href}
                          onClick={() => setActiveDropdown(null)}
                          className="group block"
                        >
                          <p className="text-xs font-bold text-slate-800 group-hover:text-[#087ed9] transition">
                            {item.label}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                            {item.sub}
                          </p>
                        </Link>
                      ))}
                    </div>
                  </div>

                  {/* Col 3: Resale Localities (3 cols) */}
                  <div className="md:col-span-3 rounded-2xl bg-slate-50/70 p-5 border border-slate-100">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-3.5">
                      Top Resale Localities
                    </p>
                    <div className="space-y-3">
                      {resaleMegaData.hotspots.map((item) => (
                        <Link
                          key={item.name}
                          href={item.href}
                          onClick={() => setActiveDropdown(null)}
                          className="group block"
                        >
                          <p className="text-xs font-bold text-slate-800 group-hover:text-[#087ed9] transition">
                            {item.name}
                          </p>
                          <p className="text-[10px] text-slate-400 mt-0.5 line-clamp-1">
                            {item.tag}
                          </p>
                        </Link>
                      ))}
                    </div>
                  </div>

                  {/* Col 4: Featured Promo Card (3 cols) */}
                  <div className="md:col-span-3 rounded-2xl bg-gradient-to-br from-sky-50 via-white to-blue-50/70 border border-sky-100 p-6 flex flex-col justify-between shadow-xs">
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#087ed9] px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide text-white uppercase">
                        Verified Sellers
                      </span>
                      <h4 className="text-base font-extrabold text-slate-900 mt-3 leading-tight">
                        Ready-to-Move Resale Homes
                      </h4>
                      <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                        Buy pre-owned homes directly from verified owners, with clear prices and no hidden brokerage.
                      </p>
                    </div>

                    <div className="pt-5 space-y-2.5">
                      <Link
                        href="/resale"
                        onClick={() => setActiveDropdown(null)}
                        className="flex items-center justify-center gap-1.5 w-full rounded-xl bg-[#087ed9] h-11 text-xs font-bold text-white hover:bg-[#0070c9] shadow-sm transition"
                      >
                        Browse Resale Homes <ArrowRight size={13} />
                      </Link>
                      {isOwnerSession && (
                        <Link
                          href="/sell?purpose=Sell"
                          onClick={() => setActiveDropdown(null)}
                          className="block text-center text-[11px] font-medium text-slate-500 hover:text-[#087ed9] transition"
                        >
                          Owner? Sell your home free →
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* ----------------- 3. NEW PROJECTS LARGE DROPDOWN ----------------- */}
              {activeDropdown === 'Projects' && (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
                  {/* Col 1: Stages (3 cols) */}
                  <div className="md:col-span-3">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-4">
                      Construction Stage
                    </p>
                    <div className="space-y-3">
                      {projectsMegaData.stages.map((item) => (
                        <Link
                          key={item.label}
                          href={item.href}
                          onClick={() => setActiveDropdown(null)}
                          className="group block"
                        >
                          <p className="text-xs font-bold text-slate-800 group-hover:text-[#087ed9] transition">
                            {item.label}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                            {item.sub}
                          </p>
                        </Link>
                      ))}
                    </div>
                  </div>

                  {/* Col 2: Collections (3 cols) */}
                  <div className="md:col-span-3">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-4">
                      Themed Collections
                    </p>
                    <div className="space-y-3">
                      {projectsMegaData.collections.map((item) => (
                        <Link
                          key={item.label}
                          href={item.href}
                          onClick={() => setActiveDropdown(null)}
                          className="group block"
                        >
                          <p className="text-xs font-bold text-slate-800 group-hover:text-[#087ed9] transition">
                            {item.label}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                            {item.sub}
                          </p>
                        </Link>
                      ))}
                    </div>
                  </div>

                  {/* Col 3: Corridors (3 cols) */}
                  <div className="md:col-span-3 rounded-2xl bg-slate-50/70 p-5 border border-slate-100">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-3.5">
                      Chennai Growth Corridors
                    </p>
                    <div className="space-y-3">
                      {projectsMegaData.corridors.map((item) => (
                        <Link
                          key={item.name}
                          href={item.href}
                          onClick={() => setActiveDropdown(null)}
                          className="group block"
                        >
                          <p className="text-xs font-bold text-slate-800 group-hover:text-[#087ed9] transition">
                            {item.name}
                          </p>
                          <p className="text-[10px] text-slate-400 mt-0.5 line-clamp-1">
                            {item.tag}
                          </p>
                        </Link>
                      ))}
                    </div>
                  </div>

                  {/* Col 4: Featured Promo Card (3 cols) */}
                  <div className="bg-gradient-to-br from-sky-50 to-white border border-sky-100 text-slate-900 md:col-span-3 rounded-2xl p-6 flex flex-col justify-between shadow-md">
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#087ed9]/30 border border-[#38bdf8]/40 px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide text-[#38bdf8] uppercase">
                        VIP Concierge
                      </span>
                      <h4 className="text-base font-extrabold text-slate-900 mt-3 leading-tight">
                        Free Site Visit &amp; Advisory
                      </h4>
                      <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                        Complimentary cab visits, floor plans, RERA clearance verification &amp; negotiated builder pricing.
                      </p>
                    </div>

                    <div className="pt-5 space-y-2.5">
                      <Link
                        href="/projects"
                        onClick={() => setActiveDropdown(null)}
                        className="flex items-center justify-center gap-1.5 w-full rounded-xl bg-[#087ed9] h-11 text-xs font-bold text-white hover:bg-[#0070c9] shadow-sm transition"
                      >
                        Explore All Projects <ArrowRight size={13} />
                      </Link>
                    </div>
                  </div>
                </div>
              )}

            </div>
          </div>
        )}
      </div>

      {/* Slide-Over Drawer Menu (Mobile & Quick Nav) */}
      {open && (
        <div className="fixed inset-0 z-50">
          <div
            className="absolute inset-0 bg-slate-950/40 backdrop-blur-xs transition-opacity"
            onClick={closeMenu}
          />

          <aside className="absolute right-0 top-0 h-full w-[88%] max-w-sm bg-white shadow-2xl flex flex-col overflow-y-auto animate-slideInRight">
            {/* Drawer Header: highlighted Login when signed out, profile when signed in */}
            <div className="bg-slate-50 px-4 py-4 border-b border-slate-100">
              {profile ? (
                <Link
                  href="/profile"
                  onClick={closeMenu}
                  className="flex items-center gap-3 text-slate-800 hover:text-[#087ed9] transition"
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-50 text-[#087ed9] border border-sky-100 font-bold text-sm">
                    {(profile.name || 'U').charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900 truncate">{profile.name || displayContact}</p>
                    <p className="text-[10px] text-slate-400 truncate">
                      {roleLabel(activeBackendRole)}
                      {availableRoles.length > 1 ? ' · Tap Profile to switch' : ''}
                    </p>
                  </div>
                </Link>
              ) : (
                <Link
                  href="/login"
                  onClick={closeMenu}
                  className="flex items-center gap-3 rounded-xl bg-[#087ed9] px-4 py-3 text-white shadow-sm hover:bg-[#0070c9] transition"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20">
                    <CircleUserRound size={22} />
                  </span>
                  <span className="flex-1">
                    <span className="block text-sm font-bold">Login / Register</span>
                    <span className="block text-[11px] text-white/80">Buyer · Owner · Dealer</span>
                  </span>
                  <ChevronRight size={18} />
                </Link>
              )}
            </div>

            {/* Quick Action: Post Property (Owner-only) */}
            {isOwnerSession && (
              <div className="p-4 border-b border-slate-100">
                <Link
                  href="/sell"
                  data-testid="drawer-list-property-btn"
                  onClick={closeMenu}
                  className="flex items-center justify-between rounded-xl bg-[#087ed9] px-4 h-11 text-xs font-bold text-white shadow-sm hover:bg-[#0070c9] transition"
                >
                  <span className="flex items-center gap-2">
                    <Home size={16} />
                    List Your Property
                  </span>
                </Link>
              </div>
            )}

            {/* Menu links */}
            <div className="flex-1 px-3 py-2">
              {isOwnerSession &&
                OWNER_HEADER_LINKS.map((l) => (
                  <Link
                    key={l.href}
                    href={l.href}
                    onClick={closeMenu}
                    data-testid="owner-drawer-link"
                    className="mt-1 flex items-center justify-between rounded-xl border border-slate-100 px-3.5 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50 hover:text-[#087ed9] transition"
                  >
                    <span>{l.label}</span>
                    <ChevronRight size={16} className="text-slate-400" />
                  </Link>
                ))}
              <Link
                href="/about-us"
                onClick={closeMenu}
                className="mt-1 flex items-center justify-between rounded-xl border border-slate-100 px-3.5 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50 hover:text-[#087ed9] transition"
              >
                <span>About Us</span>
                <ChevronRight size={16} className="text-slate-400" />
              </Link>
              <Link
                href="/contact"
                onClick={closeMenu}
                className="mt-1 flex items-center justify-between rounded-xl border border-slate-100 px-3.5 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50 hover:text-[#087ed9] transition"
              >
                <span>Contact Us</span>
                <ChevronRight size={16} className="text-slate-400" />
              </Link>
            </div>

            {/* Drawer Footer */}
            <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between text-xs text-slate-500">
              {isOwnerSession ? (
                <span />
              ) : (
                <Link href="/saved" onClick={closeMenu} className="flex items-center gap-1.5 hover:text-[#087ed9]">
                  <Heart size={14} /> Saved ({wishlistCount})
                </Link>
              )}
              {profile ? (
                <button type="button" onClick={logout} className="flex items-center gap-1.5 text-rose-600 hover:underline cursor-pointer">
                  <LogOut size={14} /> Sign out
                </button>
              ) : (
                <Link href="/login" onClick={closeMenu} className="text-[#087ed9] font-bold hover:underline">
                  Sign in →
                </Link>
              )}
            </div>
          </aside>
        </div>
      )}
    </header>
  );
}