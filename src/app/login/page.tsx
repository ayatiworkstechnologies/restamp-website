"use client";

import { Suspense, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  asRole,
  clearPendingRegistration,
  completeEmailRegistration,
  completeRegistration,
  fetchMe,
  getPendingRegistration,
  logoutSession,
  normalizeRoles,
  requestEmailOtp,
  savePendingRegistration,
  verifyEmailOtp,
  type MeOut,
  type PendingRegistration,
} from '@/lib/api/auth';
import { errorMessage, isApiError } from '@/lib/api/client';
import {
  activateRoleAndResolveDestination,
  resolveAuthenticatedEntryDestination,
  resolvePendingPaymentPage,
} from '@/lib/roleSwitch';
import { getSession, type BackendRole } from '@/lib/api/session';
import RoleSelector from '@/components/auth/RoleSelector';
import { DEALER_ENABLED, DEALER_UNAVAILABLE_MESSAGE } from '@/lib/features';
import { ArrowLeft, ArrowRight, Mail, Smartphone, UserRound } from 'lucide-react';

const OTP_LENGTH = 6;
const DEFAULT_RESEND_COOLDOWN_SEC = 60;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const INDIAN_MOBILE_RE = /^\+91[6-9]\d{9}$/;

type Step = 'email' | 'otp' | 'details' | 'select-role';

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const roleParam = params.get('role');
  const modeParam = params.get('mode');
  const nextParam = params.get('next');
  const next = nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : null;

  const [step, setStep] = useState<Step>('email');
  const [me, setMe] = useState<MeOut | null>(null);
  const [pendingReg, setPendingReg] = useState<PendingRegistration | null>(null);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [otp, setOtp] = useState<string[]>(Array(OTP_LENGTH).fill(''));
  const [resendCooldown, setResendCooldown] = useState(0);
  const [error, setError] = useState('');
  const [resendNotice, setResendNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);
  const verifyingRef = useRef(false);
  const resendingRef = useRef(false);

  useEffect(() => {
    if (roleParam === 'admin') {
      router.replace('/admin-login');
    }
  }, [roleParam, router]);

  useEffect(() => {
    if (modeParam === 'select-role') {
      const session = getSession();
      if (!session) {
        setStep('email');
        return;
      }
      let cancelled = false;
      setBusy(true);
      fetchMe()
        .then((fetched) => {
          if (cancelled) return;
          setMe(fetched);
          setEmail(fetched.email || session.email || '');
          setName(fetched.display_name || '');
          if (!fetched.profile_completed) {
            setStep('details');
          } else {
            router.replace(resolveAuthenticatedEntryDestination(fetched));
          }
        })
        .catch(() => {
          if (!cancelled) setStep('email');
        })
        .finally(() => {
          if (!cancelled) setBusy(false);
        });
      return () => {
        cancelled = true;
      };
    }

    // Restore valid temporary email-registration state across refresh (zero DB user exists yet).
    const saved = getPendingRegistration();
    if (saved) {
      setPendingReg(saved);
      setEmail(saved.verifiedEmail);
      setName(saved.displayName || '');
      setMobile(saved.mobile || '');
      setStep('details');
    }
  }, [modeParam, router]);

  useEffect(() => {
    if (!pendingReg || step !== 'details') return;
    savePendingRegistration({
      ...pendingReg,
      displayName: name,
      mobile,
    });
  }, [pendingReg, step, name, mobile]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const stateStep = (window.history.state && window.history.state.restampAuthStep) as Step | undefined;
      if (stateStep === 'email') {
        clearPendingRegistration();
        setPendingReg(null);
        setOtp(Array(OTP_LENGTH).fill(''));
        setError('');
        setStep('email');
      } else if (stateStep === 'otp') {
        setError('');
        setStep('otp');
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const navigateWithRole = async (currentMe: MeOut, chosenRole: BackendRole) => {
    const { me: updatedMe, destination } = await activateRoleAndResolveDestination(
      chosenRole,
      normalizeRoles(currentMe.available_roles),
    );
    setMe(updatedMe);
    if (
      next &&
      !next.startsWith('/login') &&
      (chosenRole === 'BUYER' || (chosenRole === 'OWNER' && next.startsWith('/owner/dashboard')))
    ) {
      router.replace(next);
      return;
    }
    router.replace(destination);
  };

  const requestCode = async (): Promise<boolean> => {
    const trimmed = email.trim();
    if (!EMAIL_RE.test(trimmed)) {
      setError(trimmed ? 'Enter a valid email address.' : 'Enter your email address.');
      document.getElementById('login-email')?.focus();
      return false;
    }
    setBusy(true);
    setError('');
    try {
      await requestEmailOtp(trimmed);
      setResendCooldown(DEFAULT_RESEND_COOLDOWN_SEC);
      return true;
    } catch (e) {
      if (isApiError(e, 'rate_limit')) {
        setResendCooldown(e.retryAfter ?? DEFAULT_RESEND_COOLDOWN_SEC);
        const waitMsg =
          e.detail ||
          (e.retryAfter
            ? `Too many OTP requests. Please wait ${e.retryAfter} seconds before requesting another code.`
            : 'Too many OTP requests. Please wait before trying again.');
        setError(waitMsg);
        return false;
      }
      setError(errorMessage(e, 'Could not send OTP to this email.'));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const sendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const ok = await requestCode();
    if (ok) {
      clearPendingRegistration();
      setPendingReg(null);
      setResendNotice('');
      setOtp(Array(OTP_LENGTH).fill(''));
      if (typeof window !== 'undefined') {
        window.history.pushState({ restampAuthStep: 'otp' }, '');
      }
      setStep('otp');
    }
  };

  const verifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (verifyingRef.current || resendingRef.current || busy) return;
    const code = otp.join('');
    if (code.length < OTP_LENGTH) {
      setError('Enter the 6-digit verification code.');
      return;
    }
    verifyingRef.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await verifyEmailOtp(email.trim(), code);
      if (result.status === 'needs_registration') {
        // No permanent account or session created yet; hold temporary token until Continue is submitted.
        setMe(null);
        setPendingReg(result.pending);
        setEmail(result.pending.verifiedEmail);
        setName('');
        setMobile('');
        setOtp(Array(OTP_LENGTH).fill(''));
        if (typeof window !== 'undefined') {
          window.history.replaceState({ restampAuthStep: 'details' }, '');
        }
        setStep('details');
        return;
      }

      const verifiedMe = result.me;
      setPendingReg(null);
      setMe(verifiedMe);

      if (!verifiedMe.profile_completed) {
        setName(verifiedMe.display_name && verifiedMe.display_name !== email.trim() ? verifiedMe.display_name : '');
        setMobile(verifiedMe.phone ? verifiedMe.phone.replace(/^\+91/, '').replace(/\D/g, '').slice(0, 10) : '');
        setStep('details');
        return;
      }

      const finishPostAuthNavigation = (_targetMe: MeOut, destination: string) => {
        router.replace(destination);
      };

      const available = normalizeRoles(verifiedMe.available_roles);
      if (available.length === 0) {
        finishPostAuthNavigation(verifiedMe, resolvePendingPaymentPage(verifiedMe.pending_role));
        return;
      }
      const activeRole = asRole(verifiedMe.role);
      const targetRole = activeRole && available.includes(activeRole) ? activeRole : available[0];
      if (!DEALER_ENABLED && targetRole === 'BROKER') {
        finishPostAuthNavigation(verifiedMe, '/dealer/dashboard');
        return;
      }
      if (
        next &&
        !next.startsWith('/login') &&
        (targetRole === 'BUYER' || (targetRole === 'OWNER' && next.startsWith('/owner/dashboard')))
      ) {
        finishPostAuthNavigation(verifiedMe, next);
        return;
      }
      finishPostAuthNavigation(verifiedMe, resolveAuthenticatedEntryDestination(verifiedMe));
    } catch (err) {
      if (isApiError(err)) {
        if (err.kind === 'login' || err.status === 401) {
          setError(errorMessage(err, 'Invalid or expired OTP. Please try again.'));
        } else {
          setError(errorMessage(err, 'Could not verify OTP. Please try again.'));
        }
      } else if (err instanceof Error && err.message) {
        setError(err.message);
      } else {
        setError('Could not complete verification. Please try again.');
      }
    } finally {
      verifyingRef.current = false;
      setBusy(false);
    }
  };

  const handleResendOtp = async () => {
    if (busy || resendCooldown > 0 || verifyingRef.current || resendingRef.current) return;
    resendingRef.current = true;
    setResendNotice('');
    try {
      const ok = await requestCode();
      if (ok) {
        setOtp(Array(OTP_LENGTH).fill(''));
        setResendNotice('New code sent. Please use the latest email; previous codes will no longer work.');
        setTimeout(() => otpRefs.current[0]?.focus(), 0);
      }
    } finally {
      resendingRef.current = false;
    }
  };

  const saveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedEmail = (pendingReg?.verifiedEmail || me?.email || email).trim();
    const digits = mobile.replace(/\D/g, '');
    const fullPhone = `+91${digits}`;

    if (!trimmedName) {
      setError('Enter your full name.');
      return;
    }
    if (!INDIAN_MOBILE_RE.test(fullPhone)) {
      setError('Enter a valid 10-digit Indian mobile number starting with 6–9.');
      return;
    }
    if (busy) return;

    setBusy(true);
    setError('');
    try {
      const registeredMe = pendingReg
        ? await completeEmailRegistration({
            registration_token: pendingReg.registrationToken,
            display_name: trimmedName,
            phone: fullPhone,
          })
        : await completeRegistration({
            display_name: trimmedName,
            email: trimmedEmail || null,
            phone: fullPhone,
          });
      setPendingReg(null);
      setMe(registeredMe);
      // Every new registration receives BUYER + OWNER roles and Free Plans,
      // defaults to BUYER, and lands on the Buyer Homepage (/).
      router.replace('/');
    } catch (err) {
      if (
        isApiError(err, 'login') ||
        (isApiError(err) && (err.code === 'REGISTRATION_TOKEN_EXPIRED' || err.code === 'REGISTRATION_TOKEN_INVALID'))
      ) {
        clearPendingRegistration();
        setPendingReg(null);
        setOtp(Array(OTP_LENGTH).fill(''));
        setStep('email');
        setError(errorMessage(err, 'Your verification session has expired. Please verify your email again.'));
      } else if (isApiError(err, 'conflict') && err.code === 'PHONE_ALREADY_REGISTERED') {
        setError(err.detail || 'This mobile number is already registered with another account.');
      } else if (isApiError(err, 'conflict') && err.code === 'EMAIL_ALREADY_REGISTERED') {
        clearPendingRegistration();
        setPendingReg(null);
        setStep('email');
        setError(err.detail || 'This email address is already registered. Please log in instead.');
      } else {
        setError(errorMessage(err, 'Could not complete registration. Please check your details.'));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSelectRole = async (chosenRole: BackendRole) => {
    if (!me || busy) return;
    setBusy(true);
    setError('');
    try {
      await navigateWithRole(me, chosenRole);
    } catch (err) {
      setError(errorMessage(err, 'Could not switch to this role.'));
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchEmail = async () => {
    setBusy(true);
    clearPendingRegistration();
    setPendingReg(null);
    await logoutSession();
    setMe(null);
    setOtp(Array(OTP_LENGTH).fill(''));
    setName('');
    setMobile('');
    setError('');
    setBusy(false);
    setStep('email');
  };

  const changeOtp = (i: number, val: string) => {
    const clean = val.replace(/\D/g, '');
    const nextOtp = [...otp];
    nextOtp[i] = clean.slice(-1);
    setOtp(nextOtp);
    if (clean && i < OTP_LENGTH - 1) otpRefs.current[i + 1]?.focus();
  };

  const pasteOtp = (e: React.ClipboardEvent) => {
    const digits = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (!digits) return;
    e.preventDefault();
    const nextOtp = Array(OTP_LENGTH).fill('');
    digits.split('').forEach((d, idx) => {
      nextOtp[idx] = d;
    });
    setOtp(nextOtp);
    otpRefs.current[Math.min(digits.length, OTP_LENGTH - 1)]?.focus();
  };

  const otpKeyDown = (i: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !otp[i] && i > 0) otpRefs.current[i - 1]?.focus();
  };

  const availableRoles = normalizeRoles(me?.available_roles);

  return (
    <div className="w-full max-w-4xl bg-white rounded-[32px] p-4 sm:p-6 md:p-8 shadow-2xl shadow-black/40 flex flex-col md:flex-row gap-6 md:gap-10 items-stretch border border-slate-800/20">
      {/* Left Column: Visual Brand Card in Website Navy with Cyan/Blue Glow */}
      <div className="bg-gradient-to-br from-sky-50 to-white border border-sky-100 text-slate-900 relative w-full md:w-[46%] rounded-[24px] overflow-hidden p-8 sm:p-10 flex flex-col justify-between min-h-[340px] md:min-h-[520px] select-none">
        <div className="relative z-10">
          <span className="inline-block rounded-full bg-sky-500/15 border border-sky-400/20 px-3 py-1 text-[11px] font-semibold text-sky-600 tracking-wider uppercase backdrop-blur-xs mb-4">
            Restamp Marketplace
          </span>
          <h2 className="text-2xl sm:text-3xl md:text-[32px] font-extrabold text-slate-900 leading-[1.2] tracking-tight">
            Convert your ideas into successful business.
          </h2>
          <p className="mt-3.5 text-xs sm:text-sm text-slate-500 leading-relaxed max-w-xs">
            Discover verified properties, transparent agreements, and seamless transactions on Restamp.
          </p>
        </div>

        <div className="absolute inset-x-0 bottom-0 h-64 pointer-events-none overflow-hidden flex items-end justify-center">
          <div className="w-16 h-48 bg-gradient-to-t from-[#087ed9]/80 via-[#0284c7]/40 to-transparent blur-xl -translate-x-7" />
          <div className="w-20 h-56 bg-gradient-to-t from-[#38bdf8] via-[#087ed9]/60 to-transparent blur-lg opacity-90" />
          <div className="w-16 h-44 bg-gradient-to-t from-[#0369a1]/80 via-[#087ed9]/30 to-transparent blur-xl translate-x-7" />
          <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#087ed9]/50 via-[#38bdf8]/20 to-transparent blur-2xl" />
        </div>

        <div className="relative z-10 flex items-center justify-between text-[11px] text-slate-500">
          <span className="font-semibold tracking-wider uppercase text-slate-600">
            Verified Portal
          </span>
          <span className="text-sky-600 font-mono">v1.0</span>
        </div>
      </div>

      {/* Right Column: Form */}
      <div className="w-full md:w-[54%] flex flex-col justify-center px-2 sm:px-4 py-2">
        <div className="mb-5 flex items-center">
          <Image src="/restamp-logo.svg" alt="Restamp" width={149} height={40} className="h-10 w-auto" priority />
        </div>

        {step === 'email' ? (
          <form onSubmit={sendOtp} noValidate className="space-y-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                Login
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-slate-500">
                Welcome to Restamp — Enter your email to receive a 6-digit verification code.
              </p>
            </div>

            <div className="pt-2">
              <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Email address <span aria-hidden="true" className="text-red-700">*</span>
              </label>
              <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm focus-within:border-[#087ed9] transition shadow-2xs">
                <Mail size={16} className="text-slate-400 shrink-0" />
                <input
                  id="login-email"
                  required
                  aria-invalid={!!error && !EMAIL_RE.test(email.trim())}
                  aria-describedby={error ? 'login-email-error' : undefined}
                  type="email"
                  autoFocus
                  autoComplete="email"
                  placeholder="name@example.com"
                  value={email}
                  disabled={busy}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError('');
                  }}
                  className="w-full bg-transparent text-slate-900 font-medium outline-none placeholder:text-slate-500 disabled:opacity-60"
                />
              </div>
            </div>

            {error && <p id="login-email-error" role="alert" data-testid="login-error" className="text-xs text-red-600 font-medium">{error}</p>}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-[#076aad] hover:bg-[#055990] h-11 text-sm font-semibold text-white transition shadow-sm hover:shadow-md cursor-pointer flex items-center justify-center gap-2 active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span>{busy ? 'Sending code…' : 'Get OTP'}</span>
              <ArrowRight size={16} />
            </button>
          </form>
        ) : step === 'otp' ? (
          <form onSubmit={verifyOtp} noValidate className="space-y-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                Verify OTP
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-slate-500">
                Enter the 6-digit code sent to <span className="font-semibold text-slate-800">{email.trim()}</span>
              </p>
            </div>

            <div className="flex justify-between gap-2 pt-1" onPaste={pasteOtp}>
              {otp.map((digit, i) => (
                <input
                  key={i}
                  ref={(el) => {
                    otpRefs.current[i] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  autoFocus={i === 0}
                  disabled={busy}
                  aria-label={`OTP digit ${i + 1}`}
                  value={digit}
                  onChange={(e) => changeOtp(i, e.target.value)}
                  onKeyDown={(e) => otpKeyDown(i, e)}
                  className="h-12 w-12 rounded-xl border border-slate-200 bg-slate-50 text-center text-lg font-bold text-slate-900 outline-none focus:border-[#087ed9] focus:bg-white transition disabled:opacity-60"
                />
              ))}
            </div>

            {resendNotice && (
              <p role="status" data-testid="otp-resend-notice" className="text-xs text-teal-700 font-medium">
                {resendNotice}
              </p>
            )}

            {error && <p role="alert" data-testid="login-error" className="text-xs text-red-600 font-medium">{error}</p>}

            <button
              type="submit"
              disabled={busy || otp.join('').length < OTP_LENGTH}
              className="inline-flex items-center justify-center w-full rounded-xl bg-[#087ed9] hover:bg-[#0070c9] h-11 text-sm font-semibold text-white transition disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed shadow-sm"
            >
              {busy ? 'Verifying…' : 'Verify & Continue'}
            </button>

            <div className="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  clearPendingRegistration();
                  setPendingReg(null);
                  setStep('email');
                  setError('');
                }}
                className="flex items-center gap-1 text-slate-500 hover:text-slate-800 cursor-pointer font-medium disabled:opacity-50"
              >
                <ArrowLeft size={13} /> Change email
              </button>
              <button
                type="button"
                disabled={busy || resendCooldown > 0}
                onClick={() => void handleResendOtp()}
                className="text-[#087ed9] hover:underline cursor-pointer font-semibold disabled:text-slate-400 disabled:no-underline disabled:cursor-not-allowed"
              >
                {resendCooldown > 0 ? `Resend OTP in ${resendCooldown}s` : 'Resend OTP'}
              </button>
            </div>
          </form>
        ) : step === 'details' ? (
          <form onSubmit={saveDetails} noValidate className="space-y-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                Complete registration
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-slate-500">
                Tell us a little about you to finish setting up your Restamp account.
              </p>
            </div>

            <div>
              <label htmlFor="reg-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Full name
              </label>
              <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm focus-within:border-[#087ed9] transition shadow-2xs">
                <UserRound size={16} className="text-slate-400 shrink-0" />
                <input
                  id="reg-name"
                  type="text"
                  autoFocus
                  autoComplete="name"
                  placeholder="Enter your full name"
                  value={name}
                  maxLength={255}
                  disabled={busy}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (error) setError('');
                  }}
                  className="w-full bg-transparent text-slate-900 font-medium outline-none placeholder:text-slate-400"
                />
              </div>
            </div>

            <div>
              <label htmlFor="reg-mobile" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Mobile number <span className="font-normal text-red-500">*</span>
              </label>
              <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm focus-within:border-[#087ed9] transition shadow-2xs">
                <Smartphone size={16} className="text-slate-400 shrink-0" />
                <span className="text-slate-600 font-semibold">+91</span>
                <input
                  id="reg-mobile"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  placeholder="Enter 10-digit mobile number"
                  value={mobile}
                  disabled={busy}
                  onChange={(e) => {
                    setMobile(e.target.value.replace(/\D/g, '').slice(0, 10));
                    if (error) setError('');
                  }}
                  className="w-full bg-transparent text-slate-900 font-medium outline-none placeholder:text-slate-400"
                />
              </div>
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Verified email
              </label>
              <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm">
                <Mail size={16} className="text-slate-400 shrink-0" />
                <input
                  id="reg-email"
                  type="email"
                  readOnly
                  value={pendingReg?.verifiedEmail || me?.email || email.trim()}
                  className="w-full bg-transparent text-slate-600 font-medium outline-none"
                />
              </div>
            </div>

            {error && <p role="alert" data-testid="login-error" className="text-xs text-red-600 font-medium">{error}</p>}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-[#087ed9] hover:bg-[#0070c9] h-11 text-sm font-semibold text-white transition shadow-sm hover:shadow-md cursor-pointer flex items-center justify-center gap-2 active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span>{busy ? 'Saving…' : 'Continue'}</span>
              <ArrowRight size={16} />
            </button>
          </form>
        ) : (
          <RoleSelector
            roles={DEALER_ENABLED ? availableRoles : availableRoles.filter((r) => r !== 'BROKER')}
            currentRole={asRole(me?.role)}
            busy={busy}
            error={error || (!DEALER_ENABLED && availableRoles.includes('BROKER') ? DEALER_UNAVAILABLE_MESSAGE : '')}
            subtitle={
              me?.email
                ? `Signed in as ${me.email}. Choose how you want to continue.`
                : 'Select how you want to continue on Restamp.'
            }
            onSelectRole={handleSelectRole}
            onSecondaryAction={handleSwitchEmail}
            secondaryLabel="Use a different email"
          />
        )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <main className="min-h-screen bg-[#0b1622] flex flex-col justify-center items-center px-4 py-8 sm:py-12">
      <Suspense fallback={<div className="text-slate-400 text-sm">Loading...</div>}>
        <LoginForm />
      </Suspense>
    </main>
  );
}
