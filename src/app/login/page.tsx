"use client";

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { loginWithMobile, saveProfile } from '@/lib/profile';
import { getSubscription, syncOwnerSubscription, type OwnerSubscription } from '@/lib/ownerPlan';
import { hasActiveDealerSubscription, syncDealerSubscription } from '@/lib/dealerPlan';
import { apiGet, apiPatch, apiPost, errorMessage, isApiError } from '@/lib/api/client';
import { ensureRole } from '@/lib/api/auth';
import { clearSession, isPlaceholderName, saveSession, updateSession, type BackendRole } from '@/lib/api/session';
import { Smartphone, ShieldCheck, ArrowLeft, ArrowRight, UserRound, Mail } from 'lucide-react';

const OTP_LENGTH = 6;

// Backend contracts (Restamp-backend app/schemas.py): POST /auth/otp/request
// returns `debug_code` only in local/staging, never in production;
// POST /auth/otp/verify returns TokenOut; GET /auth/me returns MeOut.
type OtpRequestOut = { message: string; debug_code?: string };
type TokenOut = { access_token: string; token_type: string; expires_in: number; user_id: number; role: string | null };
type MeOut = { id: number; display_name: string; email?: string | null; role: string | null; providers: string[]; is_admin: boolean };

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const asBackendRole = (r: string | null): BackendRole | null =>
  r === 'BUYER' || r === 'OWNER' || r === 'BROKER' ? r : null;

type LoginRole = 'buyer' | 'owner' | 'dealer';

const ROLE_TABS: { key: LoginRole; label: string }[] = [
  { key: 'buyer', label: 'Buyer' },
  { key: 'owner', label: 'Owner' },
  { key: 'dealer', label: 'Dealer' },
];

// Backend role each login tab signs in as (dealers are BROKER on the backend).
const BACKEND_ROLE: Record<LoginRole, BackendRole> = { buyer: 'BUYER', owner: 'OWNER', dealer: 'BROKER' };

const fromBackendRole = (r: string | null): LoginRole => (r === 'OWNER' ? 'owner' : r === 'BROKER' ? 'dealer' : 'buyer');

const asLoginRole = (r: string | null): LoginRole =>
  r === 'owner' || r === 'dealer' ? r : r === 'agent' ? 'dealer' : 'buyer';

const ownerPlanActive = (sub: OwnerSubscription | null) =>
  !!sub && (!sub.expiresAt || new Date(sub.expiresAt).getTime() > Date.now());

/**
 * Where to go after OTP success. Owner and dealer access is decided by the plan
 * the backend confirms for this account (GET /subscriptions/me, GET /broker/plan);
 * the last confirmed local copy is used only if the backend can't be reached.
 * No active plan -> the existing plan/payment flow; never the dashboard.
 */
async function afterLogin(role: LoginRole): Promise<string> {
  if (role === 'owner') {
    const sub = await syncOwnerSubscription().catch(() => getSubscription());
    return ownerPlanActive(sub) ? '/owner/dashboard' : '/pricing';
  }
  if (role === 'dealer') {
    await syncDealerSubscription().catch(() => null);
    return hasActiveDealerSubscription() ? '/dealer/dashboard' : '/pricing';
  }
  return '/';
}

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const roleParam = params.get('role');
  const [role, setRole] = useState<LoginRole>(() => asLoginRole(roleParam));
  const nextParam = params.get('next');
  // Only allow internal paths, never an external URL.
  const next = nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : null;

  useEffect(() => {
    if (roleParam === 'admin') {
      router.replace('/admin-login');
    }
  }, [roleParam, router]);

  const [step, setStep] = useState<'mobile' | 'otp' | 'details'>('mobile');
  // New accounts (no name yet) add their details after the OTP.
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [otp, setOtp] = useState<string[]>(Array(OTP_LENGTH).fill(''));
  const [error, setError] = useState('');
  // Shown only when the backend returns it (local/staging); production never does.
  const [debugCode, setDebugCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);

  const requestCode = async (): Promise<boolean> => {
    setBusy(true);
    setDebugCode(null);
    try {
      const res = await apiPost<OtpRequestOut>('/auth/otp/request', { phone: `+91${mobile}` });
      setDebugCode(res?.debug_code ?? null);
      return true;
    } catch (err) {
      setError(errorMessage(err, 'Could not send the OTP. Please try again.'));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const sendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!/^[6-9]\d{9}$/.test(mobile)) {
      setError('Enter a valid 10-digit mobile number');
      return;
    }
    setError('');
    if (!(await requestCode())) return;
    setOtp(Array(OTP_LENGTH).fill(''));
    setStep('otp');
    setTimeout(() => otpRefs.current[0]?.focus(), 0);
  };

  const changeOtp = (index: number, value: string) => {
    const digit = value.replace(/\D/g, '').slice(-1);
    const next = [...otp];
    next[index] = digit;
    setOtp(next);
    if (digit && index < OTP_LENGTH - 1) otpRefs.current[index + 1]?.focus();
  };

  const otpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) otpRefs.current[index - 1]?.focus();
  };

  const pasteOtp = (e: React.ClipboardEvent) => {
    const digits = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (!digits) return;
    e.preventDefault();
    setOtp(Array.from({ length: OTP_LENGTH }, (_, i) => digits[i] ?? ''));
    otpRefs.current[Math.min(digits.length, OTP_LENGTH - 1)]?.focus();
  };

  const verifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const code = otp.join('');
    if (code.length < OTP_LENGTH) {
      setError('Enter the full 6-digit OTP.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const tok = await apiPost<TokenOut>('/auth/otp/verify', { phone: `+91${mobile}`, code });
      saveSession({
        token: tok.access_token,
        userId: tok.user_id,
        role: asBackendRole(tok.role),
        displayName: '',
        isAdmin: false,
        expiresAt: Date.now() + tok.expires_in * 1000,
      });
      // Name and admin flag come from the backend's view of the account.
      const me = await apiGet<MeOut>('/auth/me');
      updateSession({ displayName: me.display_name, role: asBackendRole(me.role), isAdmin: me.is_admin });
      // Role: the one the link asked for (?role=), else the account's current role on the backend.
      const loginRole: LoginRole = roleParam ? role : fromBackendRole(me.role);
      setRole(loginRole);
      // First login (the account's name is still its phone number): collect name, email and role.
      if (isPlaceholderName(me.display_name)) {
        setName('');
        setEmail(me.email ?? '');
        setStep('details');
        return;
      }
      await finishLogin(loginRole, { name: me.display_name, email: me.email ?? '' });
    } catch (err) {
      clearSession();
      setError(
        isApiError(err, 'login') ? 'Incorrect OTP. Please try again.' : errorMessage(err, 'Could not verify the OTP. Please try again.'),
      );
    } finally {
      setBusy(false);
    }
  };


  // Signs in as `asRole` and sends the user to the right place for that role.
  const finishLogin = async (asRole: LoginRole, details: { name: string; email: string }) => {
    // Sign in as the chosen role (same account, same OTP). Best effort:
    // role-specific pages switch the role again on demand if this call fails.
    await ensureRole(BACKEND_ROLE[asRole]).catch(() => undefined);
    // Local profile is a UI cache for the existing pages (portal choice,
    // header, plan screens); it never authorizes anything.
    const profile = loginWithMobile(mobile, asRole);
    if (!profile.name || !profile.email) {
      saveProfile({ ...profile, name: profile.name || details.name, email: profile.email || details.email });
    }
    // Owner/dealer plan is checked against the backend before choosing the destination.
    const dest = await afterLogin(asRole);
    router.push(next ?? dest);
  };

  const saveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const n = name.trim();
    const em = email.trim();
    if (n.length < 2) return setError('Enter your full name.');
    // Email is optional; if given it must be a valid address.
    if (em && !EMAIL_RE.test(em)) return setError('Enter a valid email address.');
    setError('');
    setBusy(true);
    try {
      const me = await apiPatch<MeOut>('/users/me', em ? { display_name: n, email: em } : { display_name: n });
      updateSession({ displayName: me.display_name });
      await finishLogin(role, { name: me.display_name, email: me.email ?? em });
    } catch (err) {
      setError(errorMessage(err, 'Could not save your details. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="w-full max-w-4xl bg-white rounded-[32px] p-4 sm:p-6 md:p-8 shadow-2xl shadow-black/40 flex flex-col md:flex-row gap-6 md:gap-10 items-stretch border border-slate-800/20">
      {/* Left Column: Visual Brand Card in Website Navy with Cyan/Blue Glow */}
      <div className="bg-gradient-to-br from-sky-50 to-white border border-sky-100 text-slate-900 relative w-full md:w-[46%] rounded-[24px] overflow-hidden p-8 sm:p-10 flex flex-col justify-between min-h-[340px] md:min-h-[520px] select-none">
        {/* Top Typography */}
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

        {/* Ambient Glowing Vertical Light Pillars (Website Blue Palette) */}
        <div className="absolute inset-x-0 bottom-0 h-64 pointer-events-none overflow-hidden flex items-end justify-center">
          <div className="w-16 h-48 bg-gradient-to-t from-[#087ed9]/80 via-[#0284c7]/40 to-transparent blur-xl -translate-x-7" />
          <div className="w-20 h-56 bg-gradient-to-t from-[#38bdf8] via-[#087ed9]/60 to-transparent blur-lg opacity-90" />
          <div className="w-16 h-44 bg-gradient-to-t from-[#0369a1]/80 via-[#087ed9]/30 to-transparent blur-xl translate-x-7" />
          <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#087ed9]/50 via-[#38bdf8]/20 to-transparent blur-2xl" />
        </div>

        {/* Bottom Tag */}
        <div className="relative z-10 flex items-center justify-between text-[11px] text-slate-500">
          <span className="font-semibold tracking-wider uppercase text-slate-600">
            Verified Portal
          </span>
          <span className="text-sky-600 font-mono">v1.0</span>
        </div>
      </div>

      {/* Right Column: Form */}
      <div className="w-full md:w-[54%] flex flex-col justify-center px-2 sm:px-4 py-2">
        {/* Brand Logo & Back to Home */}
        <div className="mb-5 flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2">
            <Image src="/restamp-logo.svg" alt="Restamp" width={149} height={40} className="h-10 w-auto" priority />
          </Link>
          <Link
            href="/"
            className="text-xs font-semibold text-slate-400 hover:text-[#087ed9] transition"
          >
            ← Back to home
          </Link>
        </div>

        {step === 'mobile' ? (
          <form onSubmit={sendOtp} className="space-y-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                Login
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-slate-500">
                Welcome to Restamp — Let&apos;s get started
              </p>
            </div>

            <div className="pt-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Your mobile
              </label>
              <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm focus-within:border-[#087ed9] transition shadow-2xs">
                <Smartphone size={16} className="text-slate-400 shrink-0" />
                <span className="text-slate-600 font-semibold">+91</span>
                <input
                  type="tel"
                  inputMode="numeric"
                  autoFocus
                  placeholder="Enter 10-digit mobile number"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  className="w-full bg-transparent text-slate-900 font-medium outline-none placeholder:text-slate-400"
                />
              </div>
            </div>

            {error && <p className="text-xs text-red-500 font-medium">{error}</p>}

            <button
              type="submit"
              className="w-full rounded-xl bg-[#087ed9] hover:bg-[#0070c9] h-11 text-sm font-semibold text-white transition shadow-sm hover:shadow-md cursor-pointer flex items-center justify-center gap-2 active:scale-[0.99]"
            >
              <span>Get OTP</span>
              <ArrowRight size={16} />
            </button>

            <div className="pt-2 text-center text-xs text-slate-500">
              Dont have an account?{' '}
              <Link href="/login" className="font-semibold text-[#087ed9] hover:underline">
                Create One
              </Link>
            </div>
          </form>
        ) : step === 'details' ? (
          <form onSubmit={saveDetails} className="space-y-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">Your details</h1>
              <p className="mt-1 text-xs sm:text-sm text-slate-500">Tell us a little about you to finish setting up your account.</p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Full name</label>
              <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm focus-within:border-[#087ed9] transition shadow-2xs">
                <UserRound size={16} className="text-slate-400 shrink-0" />
                <input
                  type="text"
                  autoFocus
                  autoComplete="name"
                  placeholder="Enter your full name"
                  value={name}
                  maxLength={255}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-transparent text-slate-900 font-medium outline-none placeholder:text-slate-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Email <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm focus-within:border-[#087ed9] transition shadow-2xs">
                <Mail size={16} className="text-slate-400 shrink-0" />
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="name@example.com"
                  value={email}
                  maxLength={255}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-transparent text-slate-900 font-medium outline-none placeholder:text-slate-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">I am a</label>
              <div role="radiogroup" aria-label="Choose your role" className="flex w-full rounded-full bg-slate-100 p-1">
                {ROLE_TABS.map(({ key, label }) => {
                  const on = role === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setRole(key)}
                      className={`flex-1 rounded-full px-2 py-2 text-[13px] font-semibold transition cursor-pointer ${
                        on ? 'bg-white text-[#087ed9] shadow-sm' : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {error && <p className="text-xs text-red-500 font-medium">{error}</p>}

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
          <form onSubmit={verifyOtp} className="space-y-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                Verify OTP
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-slate-500">
                Enter the 6-digit code sent to <span className="font-semibold text-slate-800">+91 {mobile}</span>
              </p>
            </div>

            {debugCode && (
              <p className="rounded-xl bg-sky-50 border border-sky-100 px-3.5 py-2.5 text-center text-xs text-sky-900 font-medium">
                Demo OTP: <span className="font-extrabold tracking-widest text-[#087ed9] ml-1">{debugCode}</span>
              </p>
            )}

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
                  aria-label={`OTP digit ${i + 1}`}
                  value={digit}
                  onChange={(e) => changeOtp(i, e.target.value)}
                  onKeyDown={(e) => otpKeyDown(i, e)}
                  className="h-12 w-12 rounded-xl border border-slate-200 bg-slate-50 text-center text-lg font-bold text-slate-900 outline-none focus:border-[#087ed9] focus:bg-white transition"
                />
              ))}
            </div>

            {error && <p className="text-xs text-red-500 font-medium">{error}</p>}

            <button
              type="submit"
              disabled={otp.join('').length < OTP_LENGTH}
              className="inline-flex items-center justify-center w-full rounded-xl bg-[#087ed9] hover:bg-[#0070c9] h-11 text-sm font-semibold text-white transition disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed shadow-sm"
            >
              Verify &amp; Login
            </button>

            <div className="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                onClick={() => {
                  setStep('mobile');
                  setError('');
                }}
                className="flex items-center gap-1 text-slate-500 hover:text-slate-800 cursor-pointer font-medium"
              >
                <ArrowLeft size={13} /> Change number
              </button>
              <button
                type="button"
                onClick={async () => {
                  setError('');
                  setOtp(Array(OTP_LENGTH).fill(''));
                  await requestCode();
                }}
                className="text-[#087ed9] hover:underline cursor-pointer font-semibold"
              >
                Resend OTP
              </button>
            </div>
          </form>
        )}

        {/* Link to Administrator Console */}
        <div className="mt-8 pt-4 border-t border-slate-100 flex items-center justify-center text-xs text-slate-400">
          <Link
            href="/admin-login"
            className="hover:text-slate-800 hover:underline inline-flex items-center gap-1.5 font-medium transition"
          >
            <ShieldCheck size={14} className="text-[#087ed9]" />
            Administrator Console Login
          </Link>
        </div>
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
