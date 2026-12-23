"use client";

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { formatPhoneDisplay, getProfile, saveProfile, type Profile } from '@/lib/profile';
import {
  applyMeToSession,
  asRole,
  fetchMe,
  logoutSession,
  requestEmailVerificationChange,
  roleLabel,
  verifyEmailVerificationChange,
  type MeOut,
} from '@/lib/api/auth';
import { apiPatch, errorMessage } from '@/lib/api/client';
import { CREDITS_CHANGE_EVENT, getContactCredits } from '@/lib/api/buyer';
import { getMySubscriptions, type MySubscriptions } from '@/lib/api/subscriptions';
import { formatOwnerPostsRemaining, OWNER_PLAN_CHANGE_EVENT } from '@/lib/ownerPlan';
import { getSession, type BackendRole } from '@/lib/api/session';
import DeleteAccountDialog from '@/components/profile/DeleteAccountDialog';
import LocationCaptureModal from '@/components/location/LocationCaptureModal';
import {
  formatShortUserLocation,
  refreshSavedUserLocation,
  removeSavedUserLocation,
  useSavedUserLocation,
} from '@/lib/userLocationStore';
import { resolvePendingPaymentPage, resolveProfileSwitchRoles, RoleSwitchError, switchWorkspaceRole } from '@/lib/roleSwitch';
import { DEALER_ENABLED, DEALER_UNAVAILABLE_MESSAGE } from '@/lib/features';
import { OWNER_ADD_PROPERTY_HREF } from '@/lib/listPropertyNav';
import { Smartphone, Mail, MapPin, User, LogOut, Heart, Building2, Check, Activity, Repeat, Loader2, LayoutDashboard, PlusCircle, MessageSquareText, CreditCard, Trash2, ShieldAlert } from 'lucide-react';

/** Left sidebar links per active workspace role. Owners never see Buyer links; Dealers see Dealer links. */
function quickLinksFor(role: BackendRole) {
  if (role === 'OWNER') {
    return [
      { label: 'Dashboard', href: '/owner/dashboard', icon: LayoutDashboard },
      { label: 'Add Property', href: OWNER_ADD_PROPERTY_HREF, icon: PlusCircle },
      { label: 'My Properties', href: '/owner/dashboard/properties', icon: Building2 },
      { label: 'Leads', href: '/owner/dashboard/leads', icon: MessageSquareText },
    ];
  }
  if (role === 'BROKER') {
    if (!DEALER_ENABLED) return [];
    return [
      { label: 'My Hub', href: '/dealer/dashboard', icon: LayoutDashboard },
      { label: 'My Ads', href: '/dealer/dashboard/properties', icon: Building2 },
      { label: 'Leads', href: '/dealer/dashboard/leads', icon: MessageSquareText },
      { label: 'Plan & Payments', href: '/dealer/dashboard/payments', icon: CreditCard },
    ];
  }
  return [
    { label: 'My Activity', href: '/activity', icon: Activity },
    { label: 'Saved Homes', href: '/saved', icon: Heart },
    { label: 'Plans & Pricing', href: '/plans', icon: CreditCard },
    { label: 'New Projects', href: '/projects', icon: Building2 },
  ];
}

export default function ProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [availableRoles, setAvailableRoles] = useState<BackendRole[]>([]);
  const [currentRole, setCurrentRole] = useState<BackendRole | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [profileCompleted, setProfileCompleted] = useState(true);
  const [pendingRole, setPendingRole] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const savedLocation = useSavedUserLocation();
  const [switchingTo, setSwitchingTo] = useState<BackendRole | null>(null);
  const [roleError, setRoleError] = useState('');
  const [remainingCredits, setRemainingCredits] = useState<number | null>(null);
  const [creditsState, setCreditsState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [mySubs, setMySubs] = useState<MySubscriptions | null>(null);
  const [subsState, setSubsState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [emailVerifyOpen, setEmailVerifyOpen] = useState(false);
  const [verifyEmailInput, setVerifyEmailInput] = useState('');
  const [emailOtpInput, setEmailOtpInput] = useState('');
  const [emailVerifyStage, setEmailVerifyStage] = useState<'input' | 'otp'>('input');
  const [emailVerifyBusy, setEmailVerifyBusy] = useState<'request' | 'verify' | null>(null);
  const [emailVerifyError, setEmailVerifyError] = useState('');
  const [emailVerifyCooldown, setEmailVerifyCooldown] = useState(0);
  const [emailVerifiedNotice, setEmailVerifiedNotice] = useState('');
  const currentRoleRef = useRef<BackendRole | null>(null);
  const availRolesKeyRef = useRef('');
  const subsLoadedForRef = useRef<string | null>(null);
  const creditsLoadedForRef = useRef<string | null>(null);
  currentRoleRef.current = currentRole;
  availRolesKeyRef.current = availableRoles.join(',');

  useEffect(() => {
    if (emailVerifyCooldown <= 0) return;
    const id = setTimeout(() => setEmailVerifyCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(id);
  }, [emailVerifyCooldown]);

  useEffect(() => {
    const session = getSession();
    const stored = getProfile();
    if (!session || !stored) {
      router.replace('/login');
      return;
    }
    setProfile(stored);
    setAvailableRoles(resolveProfileSwitchRoles(null, session.availableRoles));
    setCurrentRole(session.role);
    setEmailVerified(!!session.emailVerified);
    setProfileCompleted(!!session.profileCompleted);

    let cancelled = false;
    fetchMe()
      .then((me) => {
        if (cancelled) return;
        const resolved = resolveProfileSwitchRoles(me, session.availableRoles);
        const nextRole = asRole(me.role);
        const fresh = getProfile();
        if (fresh) {
          setProfile((prev) =>
            prev &&
            prev.name === fresh.name &&
            prev.email === fresh.email &&
            prev.mobile === fresh.mobile &&
            prev.role === fresh.role &&
            prev.city === fresh.city
              ? prev
              : fresh,
          );
        }
        const nextKey = resolved.join(',');
        if (nextKey !== availRolesKeyRef.current) setAvailableRoles(resolved);
        if (nextRole !== currentRoleRef.current) setCurrentRole(nextRole);
        setEmailVerified(!!me.email_verified);
        setProfileCompleted(!!me.profile_completed);
        setPendingRole(me.pending_role ?? null);
        if (!me.saved_location) {
          void refreshSavedUserLocation().catch(() => undefined);
        }
      })
      .catch(() => undefined);
    const onSessionChange = () => {
      const latest = getSession();
      if (!latest) return;
      const nextRoles = resolveProfileSwitchRoles(null, latest.availableRoles);
      const nextKey = nextRoles.join(',');
      if (nextKey !== availRolesKeyRef.current) {
        setAvailableRoles(nextRoles);
      }
      if (latest.role !== currentRoleRef.current) {
        setCurrentRole(latest.role);
      }
    };
    window.addEventListener('restamp-session-change', onSessionChange);
    return () => {
      cancelled = true;
      window.removeEventListener('restamp-session-change', onSessionChange);
    };
  }, [router]);

  const hasEntitledRoles = availableRoles.length > 0;
  const effectiveRole: BackendRole =
    currentRole || (profile?.role === 'owner' ? 'OWNER' : profile?.role === 'dealer' ? 'BROKER' : 'BUYER');
  const isBuyerProfile = !!profile && hasEntitledRoles && effectiveRole === 'BUYER';
  const isOwnerProfile = !!profile && hasEntitledRoles && effectiveRole === 'OWNER';

  useEffect(() => {
    if (!profile || !hasEntitledRoles) return;
    let cancelled = false;
    const roleKey = `${profile.userId ?? 'me'}:${effectiveRole}`;
    const loadRoleSubs = (showLoading: boolean) => {
      if (showLoading) setSubsState('loading');
      getMySubscriptions()
        .then((res) => {
          if (cancelled) return;
          subsLoadedForRef.current = roleKey;
          setMySubs(res);
          setSubsState('ready');
        })
        .catch(() => {
          if (cancelled) return;
          if (subsLoadedForRef.current !== roleKey) {
            setMySubs(null);
            setSubsState('error');
          }
        });
    };
    // Only show "Loading…" when we have no data for this role yet; background
    // refreshes update in place without flickering back to Loading….
    loadRoleSubs(subsLoadedForRef.current !== roleKey);
    const onRefresh = () => loadRoleSubs(false);
    const onVisible = () => {
      if (document.visibilityState === 'visible') loadRoleSubs(false);
    };
    window.addEventListener(OWNER_PLAN_CHANGE_EVENT, onRefresh);
    window.addEventListener(CREDITS_CHANGE_EVENT, onRefresh);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      window.removeEventListener(OWNER_PLAN_CHANGE_EVENT, onRefresh);
      window.removeEventListener(CREDITS_CHANGE_EVENT, onRefresh);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [profile?.userId, hasEntitledRoles, effectiveRole]);

  useEffect(() => {
    if (!isBuyerProfile) {
      creditsLoadedForRef.current = null;
      setRemainingCredits(null);
      setCreditsState('idle');
      return;
    }
    let cancelled = false;
    const userKey = String(profile?.userId ?? 'me');
    const loadCredits = (showLoading: boolean) => {
      if (showLoading) setCreditsState('loading');
      getContactCredits()
        .then((res) => {
          if (cancelled) return;
          const total =
            typeof res.total_credits_remaining === 'number' && Number.isFinite(res.total_credits_remaining)
              ? res.total_credits_remaining
              : (Number.isFinite(res.free_unlocks_remaining) ? res.free_unlocks_remaining : 0) +
                (Number.isFinite(res.credit_balance) ? res.credit_balance : 0);
          creditsLoadedForRef.current = userKey;
          setRemainingCredits(total);
          setCreditsState('ready');
        })
        .catch(() => {
          if (cancelled) return;
          if (creditsLoadedForRef.current !== userKey) {
            setCreditsState('error');
          }
        });
    };
    loadCredits(creditsLoadedForRef.current !== userKey);
    const onCreditsChange = () => loadCredits(false);
    window.addEventListener(CREDITS_CHANGE_EVENT, onCreditsChange);
    return () => {
      cancelled = true;
      window.removeEventListener(CREDITS_CHANGE_EVENT, onCreditsChange);
    };
  }, [isBuyerProfile, profile?.userId]);

  if (!profile) return null;

  const update = (field: keyof Profile, value: string) => {
    setProfile({ ...profile, [field]: value });
    setSaved(false);
    setSaveError('');
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saveBusy) return;
    setSaveBusy(true);
    setSaveError('');
    try {
      const updatedMe = await apiPatch<MeOut>('/users/me', {
        display_name: profile.name.trim() || undefined,
      });
      applyMeToSession(updatedMe);
      saveProfile(profile);
      setSaved(true);
    } catch (err) {
      setSaveError(errorMessage(err, 'Could not save profile changes.'));
    } finally {
      setSaveBusy(false);
    }
  };

  // Switch Role popup: backend role change + backend plan check decide the
  // destination (dashboard or plan purchase page). First-login prompt
  // tracking is left untouched (see src/lib/roleSwitch.ts).
  const handleSwitchRole = async (chosenRole: BackendRole) => {
    if (switchingTo) return;
    setSwitchingTo(chosenRole);
    setRoleError('');
    try {
      const { me: confirmedMe, destination } = await switchWorkspaceRole(chosenRole, availableRoles, currentRole);
      setAvailableRoles(resolveProfileSwitchRoles(confirmedMe, availableRoles));
      setCurrentRole(asRole(confirmedMe.role));
      subsLoadedForRef.current = null;
      creditsLoadedForRef.current = null;
      setMySubs(null);
      setSubsState('loading');
      setRemainingCredits(null);
      setCreditsState('idle');
      const fresh = getProfile();
      if (fresh) setProfile(fresh);
      router.push(destination);
    } catch (err) {
      setRoleError(err instanceof RoleSwitchError ? err.message : errorMessage(err, 'Could not switch role.'));
      // The role may have changed before a later step failed: re-read it from the backend.
      fetchMe()
        .then((me) => {
          setAvailableRoles(resolveProfileSwitchRoles(me, availableRoles));
          setCurrentRole(asRole(me.role));
        })
        .catch(() => undefined);
    } finally {
      setSwitchingTo(null);
    }
  };

  const logout = async () => {
    await logoutSession();
    router.push('/');
  };

  const openEmailVerification = () => {
    setEmailVerifyOpen(true);
    setVerifyEmailInput(emailVerified ? '' : profile.email || '');
    setEmailOtpInput('');
    setEmailVerifyStage('input');
    setEmailVerifyError('');
    setEmailVerifiedNotice('');
  };

  const handleRequestEmailCode = async (isResend = false) => {
    const candidate = verifyEmailInput.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(candidate)) {
      setEmailVerifyError('Enter a valid email address.');
      return;
    }
    if (emailVerifyBusy) return;
    setEmailVerifyBusy('request');
    setEmailVerifyError('');
    try {
      const res = await requestEmailVerificationChange(candidate);
      setVerifyEmailInput(res.new_email || candidate);
      setEmailVerifyCooldown(res.resend_cooldown_seconds || 60);
      if (!isResend) {
        setEmailOtpInput('');
        setEmailVerifyStage('otp');
      }
    } catch (err) {
      setEmailVerifyError(errorMessage(err, 'Could not send verification code right now.'));
    } finally {
      setEmailVerifyBusy(null);
    }
  };

  const handleConfirmEmailCode = async () => {
    const cleaned = emailOtpInput.replace(/\D/g, '');
    if (cleaned.length !== 6) {
      setEmailVerifyError('Enter the 6-digit verification code sent to your email.');
      return;
    }
    if (emailVerifyBusy) return;
    setEmailVerifyBusy('verify');
    setEmailVerifyError('');
    try {
      const updatedMe = await verifyEmailVerificationChange(verifyEmailInput.trim(), cleaned);
      const fresh = getProfile();
      if (fresh) setProfile(fresh);
      setEmailVerified(!!updatedMe.email_verified);
      setEmailVerifyOpen(false);
      setEmailVerifiedNotice('Email verified');
    } catch (err) {
      setEmailVerifyError(errorMessage(err, 'Invalid or expired verification code.'));
    } finally {
      setEmailVerifyBusy(null);
    }
  };

  const initial = (profile.name || 'U').charAt(0).toUpperCase();
  const joined = new Date(profile.joinedAt).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const activeRoleLabel = hasEntitledRoles
    ? roleLabel(effectiveRole)
    : !profileCompleted
      ? 'Onboarding Pending'
      : 'Setup Pending';
  const sidebarLinks = hasEntitledRoles
    ? quickLinksFor(effectiveRole)
    : [
        {
          label: !profileCompleted ? 'Complete Registration' : 'Complete Plan Setup',
          href: !profileCompleted ? '/login' : resolvePendingPaymentPage(pendingRole),
          icon: LayoutDashboard,
        },
      ];
  const formattedPhone = formatPhoneDisplay(profile.mobile);

  return (
    <>
      <Header />
      <main className="bg-slate-50 min-h-[70vh]">
        <div className="container-site py-12">
          <p className="eyebrow">My account</p>
          <h1 className="section-title mt-3">Profile</h1>

          <div className="mt-8 grid gap-6 lg:grid-cols-[320px_1fr]">
            {/* Summary card */}
            <aside className="flex flex-col gap-6">
              <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-[0_12px_45px_-10px_rgba(0,0,0,0.1)] text-center">
                <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-sky-50 text-3xl font-bold text-[#087ed9]">
                  {initial}
                </div>
                <h2 className="mt-4 text-lg font-bold text-slate-900">{profile.name || 'Add your name'}</h2>
                <p className="mt-1 text-sm text-slate-500">{profile.email || formattedPhone || 'Signed in'}</p>
                {formattedPhone && profile.email && (
                  <p className="mt-0.5 text-xs text-slate-400">{formattedPhone}</p>
                )}
                <span
                  data-testid="profile-summary-role-badge"
                  className="mt-3 inline-block rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-[#087ed9]"
                >
                  {activeRoleLabel}
                </span>
                {isBuyerProfile && (
                  <div className="mt-3 space-y-2 border-t border-slate-100 pt-3 text-left text-xs" data-testid="profile-role-plans">
                    <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2" data-testid="profile-buyer-plan-status">
                      <span className="font-semibold text-slate-600">Buyer Plan</span>
                      <span className="text-right font-bold text-slate-900">
                        {subsState === 'loading'
                          ? 'Loading…'
                          : subsState === 'error'
                          ? 'Unavailable'
                          : (() => {
                              const bSub = mySubs?.subscriptions?.BUYER?.subscription;
                              const bName = bSub?.plan?.name || (mySubs?.subscriptions?.BUYER?.usage?.plan_name as string | undefined) || 'Free Plan';
                              return `${bName} – ${bSub ? (bSub.status === 'ACTIVE' ? 'Active' : bSub.status) : 'Active'}`;
                            })()}
                      </span>
                    </div>
                    <p className="px-1 text-center text-xs font-medium text-slate-600" data-testid="profile-buyer-remaining-credits">
                      Remaining Credits:{' '}
                      {creditsState === 'loading' || creditsState === 'idle' ? (
                        <span className="text-slate-400">Loading…</span>
                      ) : creditsState === 'error' ? (
                        <span className="text-slate-400">Unavailable</span>
                      ) : (
                        <span className="font-semibold text-slate-900">{remainingCredits ?? 0}</span>
                      )}
                    </p>
                  </div>
                )}
                {isOwnerProfile && (
                  <div className="mt-3 space-y-2 border-t border-slate-100 pt-3 text-left text-xs" data-testid="profile-role-plans">
                    <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2" data-testid="profile-owner-plan-status">
                      <span className="font-semibold text-slate-600">Owner Plan</span>
                      <span className="text-right font-bold text-slate-900">
                        {subsState === 'loading'
                          ? 'Loading…'
                          : subsState === 'error'
                          ? 'Unavailable'
                          : (() => {
                              const oSub = mySubs?.subscriptions?.OWNER?.subscription;
                              if (!oSub) return 'No Active Plan';
                              return `${oSub.plan.name} – ${oSub.status === 'ACTIVE' ? 'Active' : oSub.status}`;
                            })()}
                      </span>
                    </div>
                    <p className="px-1 text-center text-xs font-medium text-slate-600" data-testid="profile-owner-remaining-posts">
                      {subsState === 'loading' ? (
                        <span className="text-slate-400">Loading…</span>
                      ) : subsState === 'error' ? (
                        <span className="text-slate-400">Unavailable</span>
                      ) : (() => {
                        const oSub = mySubs?.subscriptions?.OWNER?.subscription;
                        const oUsage = mySubs?.subscriptions?.OWNER?.usage as Record<string, unknown> | undefined;
                        if (!oSub) return 'No posting allowance active';
                        const rem =
                          typeof oUsage?.listings_remaining === 'number'
                            ? oUsage.listings_remaining
                            : oUsage?.listings_remaining === null
                            ? null
                            : undefined;
                        return (
                          <span className="font-semibold text-slate-900">
                            {formatOwnerPostsRemaining(rem)}
                          </span>
                        );
                      })()}
                    </p>
                  </div>
                )}
                <p className="mt-4 text-xs text-slate-400">Member since {joined}</p>
              </div>

              <div className="rounded-2xl border border-slate-100 bg-white p-2 shadow-[0_12px_45px_-10px_rgba(0,0,0,0.1)]">
                {sidebarLinks.map(({ label, href, icon: Icon }) => (
                  <Link
                    key={href}
                    href={href}
                    className="flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-[#087ed9] transition"
                  >
                    <Icon size={18} className="text-slate-400" />
                    {label}
                  </Link>
                ))}
                <button
                  type="button"
                  onClick={logout}
                  className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium text-red-500 hover:bg-red-50 transition cursor-pointer"
                >
                  <LogOut size={18} />
                  Logout
                </button>
              </div>
            </aside>

            {/* Edit form */}
            <div className="space-y-6">
            {!DEALER_ENABLED && effectiveRole === 'BROKER' && (
              <div
                data-testid="profile-dealer-unavailable-notice"
                className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
              >
                <ShieldAlert size={18} className="mt-0.5 shrink-0 text-amber-600" />
                <p>{DEALER_UNAVAILABLE_MESSAGE}</p>
              </div>
            )}
            <form
              onSubmit={save}
              className="rounded-2xl border border-slate-100 bg-white p-6 md:p-8 shadow-[0_12px_45px_-10px_rgba(0,0,0,0.1)]"
            >
              <h2 className="text-lg font-bold text-slate-900">Personal details</h2>
              <p className="mt-1 text-sm text-slate-500">Keep your details up to date so property owners can reach you.</p>

              <div className="mt-6 grid gap-5 sm:grid-cols-2">
                <Field label="Full name" icon={User}>
                  <input
                    value={profile.name}
                    onChange={(e) => update('name', e.target.value)}
                    placeholder="Your name"
                    className="w-full bg-transparent outline-none placeholder:text-slate-400"
                  />
                </Field>
                <Field label="Mobile number" icon={Smartphone}>
                  <input value={formattedPhone || 'Not added'} disabled className="w-full bg-transparent text-slate-500 outline-none" />
                </Field>
                <div>
                  <Field label="Email" icon={Mail}>
                    <input
                      type="email"
                      value={profile.email}
                      disabled
                      placeholder="Not added"
                      className="w-full bg-transparent text-slate-500 outline-none placeholder:text-slate-400"
                    />
                  </Field>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    {emailVerified && profile.email ? (
                      <span className="font-semibold text-emerald-600" data-testid="profile-email-verified-badge">
                        {emailVerifiedNotice || 'Verified'}
                      </span>
                    ) : (
                      <span className="font-medium text-amber-700" data-testid="profile-email-unverified-badge">
                        {profile.email ? 'Not verified' : 'No verified email linked'}
                      </span>
                    )}
                    <button
                      type="button"
                      data-testid="profile-email-verify-toggle"
                      onClick={() => {
                        if (emailVerifyOpen) {
                          setEmailVerifyOpen(false);
                        } else {
                          openEmailVerification();
                        }
                      }}
                      className="font-semibold text-[#087ed9] hover:underline cursor-pointer"
                    >
                      {emailVerifyOpen
                        ? 'Close'
                        : emailVerified && profile.email
                          ? 'Change email'
                          : profile.email
                            ? 'Verify email'
                            : 'Add & verify email'}
                    </button>
                  </div>
                </div>
                <div>
                  <Field label="Saved Location" icon={MapPin}>
                    <input
                      value={formatShortUserLocation(savedLocation) || 'Not set yet'}
                      disabled
                      className="w-full bg-transparent text-slate-700 outline-none placeholder:text-slate-400"
                    />
                  </Field>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-500">
                      {savedLocation
                        ? `${savedLocation.location_source === 'GPS' ? 'GPS detected' : 'Manually selected'} · Synced to your account`
                        : 'Used for homepage recommendations (never restricts search)'}
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setLocationModalOpen(true)}
                        className="font-semibold text-[#087ed9] hover:underline cursor-pointer"
                      >
                        {savedLocation ? 'Change location' : 'Set location'}
                      </button>
                      {savedLocation && (
                        <button
                          type="button"
                          onClick={() => void removeSavedUserLocation()}
                          className="font-semibold text-rose-600 hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {emailVerifyOpen && (
                <div
                  data-testid="profile-email-verify-panel"
                  className="mt-5 rounded-xl border border-sky-100 bg-sky-50/50 p-4 space-y-3"
                >
                  <p className="text-xs font-semibold text-slate-800">
                    {emailVerified ? 'Verify new email address' : 'Verify email address'}
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      id="profile-verify-email"
                      type="email"
                      value={verifyEmailInput}
                      disabled={emailVerifyBusy !== null}
                      onChange={(e) => {
                        setVerifyEmailInput(e.target.value);
                        if (emailVerifyError) setEmailVerifyError('');
                      }}
                      placeholder="name@example.com"
                      className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#087ed9]"
                    />
                    <button
                      type="button"
                      data-testid="profile-email-send-code-btn"
                      disabled={emailVerifyBusy !== null || emailVerifyCooldown > 0}
                      onClick={() => void handleRequestEmailCode(emailVerifyStage === 'otp')}
                      className="rounded-lg bg-[#087ed9] px-4 h-10 text-xs font-semibold text-white hover:bg-[#0670c2] transition cursor-pointer disabled:opacity-50"
                    >
                      {emailVerifyBusy === 'request'
                        ? 'Sending…'
                        : emailVerifyCooldown > 0
                          ? `Resend in ${emailVerifyCooldown}s`
                          : emailVerifyStage === 'otp'
                            ? 'Resend Code'
                            : 'Send Code'}
                    </button>
                  </div>
                  {emailVerifyStage === 'otp' && (
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        id="profile-verify-email-code"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={emailOtpInput}
                        disabled={emailVerifyBusy !== null}
                        onChange={(e) => {
                          setEmailOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                          if (emailVerifyError) setEmailVerifyError('');
                        }}
                        placeholder="6-digit OTP"
                        className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold tracking-widest text-slate-900 outline-none focus:border-[#087ed9]"
                      />
                      <button
                        type="button"
                        data-testid="profile-email-confirm-code-btn"
                        disabled={emailVerifyBusy !== null || emailOtpInput.replace(/\D/g, '').length !== 6}
                        onClick={() => void handleConfirmEmailCode()}
                        className="rounded-lg bg-[#087ed9] px-4 h-10 text-xs font-semibold text-white hover:bg-[#0670c2] transition cursor-pointer disabled:opacity-50"
                      >
                        {emailVerifyBusy === 'verify' ? 'Verifying…' : 'Verify Email'}
                      </button>
                    </div>
                  )}
                  {emailVerifyError && (
                    <p className="text-xs font-medium text-red-600" data-testid="profile-email-verify-error">
                      {emailVerifyError}
                    </p>
                  )}
                </div>
              )}

              {saveError && <p className="mt-4 text-xs font-medium text-red-600">{saveError}</p>}

              <div className="mt-8 flex items-center gap-4">
                <button
                  type="submit"
                  disabled={saveBusy}
                  className="inline-flex items-center justify-center rounded-lg bg-[#087ed9] px-6 h-11 text-sm font-semibold text-white hover:bg-[#0670c2] transition cursor-pointer disabled:opacity-50"
                >
                  {saveBusy ? 'Saving…' : 'Save changes'}
                </button>
                {saved && (
                  <span className="flex items-center gap-1 text-sm text-green-600">
                    <Check size={16} /> Saved
                  </span>
                )}
              </div>
            </form>

            <section className="rounded-2xl border border-slate-100 bg-white p-6 md:p-8 shadow-[0_12px_45px_-10px_rgba(0,0,0,0.1)] flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Account type</h2>
                <p className="text-xs text-slate-500 mt-0.5">You are currently using Restamp as this.</p>
              </div>
              <span data-testid="workspace-role" className="rounded-full bg-sky-50 px-3.5 py-1.5 text-xs font-bold text-[#087ed9]">
                {activeRoleLabel}
              </span>
            </section>

            {hasEntitledRoles && (
              <section className="rounded-2xl border border-slate-100 bg-white p-6 md:p-8 shadow-[0_12px_45px_-10px_rgba(0,0,0,0.1)] flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Change account type</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    You are using Restamp as <span className="font-semibold text-slate-700">{roleLabel(currentRole ?? effectiveRole)}</span>.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {availableRoles
                    .filter((r) => r !== (currentRole ?? effectiveRole) && (DEALER_ENABLED || r !== 'BROKER'))
                    .map((r) => (
                      <button
                        key={r}
                        type="button"
                        data-testid={`switch-role-option-${r}`}
                        disabled={switchingTo !== null}
                        onClick={() => void handleSwitchRole(r)}
                        className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#087ed9] px-5 h-11 text-sm font-semibold text-white hover:bg-[#0670c2] transition cursor-pointer disabled:opacity-60"
                      >
                        {switchingTo === r ? <Loader2 size={16} className="animate-spin" /> : <Repeat size={16} />}
                        Switch to {roleLabel(r)}
                      </button>
                    ))}
                </div>
                {roleError && (
                  <p role="alert" className="w-full text-xs font-medium text-rose-600">
                    {roleError}
                  </p>
                )}
              </section>
            )}

            <section className="rounded-2xl border border-slate-100 bg-white p-6 md:p-8 shadow-[0_12px_45px_-10px_rgba(0,0,0,0.1)] flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Delete Account</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Permanently delete your account and personal information.
                </p>
              </div>
              <button
                type="button"
                data-testid="delete-account-btn"
                onClick={() => setDeleteOpen(true)}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-5 h-11 text-sm font-semibold text-red-600 hover:bg-red-100 transition cursor-pointer"
              >
                <Trash2 size={16} /> Delete Account
              </button>
            </section>

            <DeleteAccountDialog
              open={deleteOpen}
              hasEmail={Boolean(profile.email && emailVerified)}
              onClose={() => setDeleteOpen(false)}
              onVerifyEmail={() => {
                setDeleteOpen(false);
                openEmailVerification();
              }}
              onCompleted={() => {
                setDeleteOpen(false);
                router.push('/login');
              }}
            />
            </div>
          </div>
        </div>
      </main>
      <LocationCaptureModal
        open={locationModalOpen}
        initialLocation={savedLocation}
        onClose={() => setLocationModalOpen(false)}
      />
      <Footer />
    </>
  );
}

function Field({
  label,
  icon: Icon,
  children,
}: {
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-slate-700">{label}</span>
      <span className="mt-1.5 flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus-within:border-[#087ed9]">
        <Icon size={16} className="text-slate-400" />
        {children}
      </span>
    </label>
  );
}
