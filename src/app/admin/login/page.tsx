"use client";

import { Suspense, useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { Mail, Lock, Eye, EyeOff, ArrowRight } from 'lucide-react';
import { useAdminAuth } from '@/context/admin-auth-context';
import { sanitizeAdminRedirect } from '@/lib/adminRedirect';

function AdminLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectUrl = sanitizeAdminRedirect(searchParams.get('redirect'));
  const { loginWithEmail, isAuthenticated, isLoading } = useAdminAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // If already authenticated, redirect to dashboard
  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.push(redirectUrl);
    }
  }, [isAuthenticated, isLoading, router, redirectUrl]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError('Enter a valid admin email address.');
      return;
    }
    if (!password) {
      setError('Enter your admin password.');
      return;
    }
    setError('');
    setIsSubmitting(true);
    const failure = await loginWithEmail(normalizedEmail, password);
    if (!failure) {
      router.push(redirectUrl);
    } else {
      setIsSubmitting(false);
      setError(failure);
    }
  };

  return (
    <div className="w-full max-w-4xl bg-white rounded-[32px] p-4 sm:p-6 md:p-8 shadow-2xl shadow-black/40 flex flex-col md:flex-row gap-6 md:gap-10 items-stretch border border-slate-800/20">
      {/* Left Column: Dark Graphic Card with Website Blue Glow */}
      <div className="relative w-full md:w-[46%] rounded-[24px] bg-[#070e17] overflow-hidden p-8 sm:p-10 flex flex-col justify-between min-h-[340px] md:min-h-[520px] select-none border border-slate-800">
        {/* Top Typography */}
        <div className="relative z-10">
          <span className="inline-block rounded-full bg-sky-500/15 border border-sky-400/20 px-3 py-1 text-[11px] font-semibold text-sky-400 tracking-wider uppercase backdrop-blur-xs mb-4">
            Security &amp; Asset Console
          </span>
          <h2 className="text-2xl sm:text-3xl md:text-[32px] font-extrabold text-white leading-[1.2] tracking-tight">
            Convert your ideas into successful business.
          </h2>
          <p className="mt-3.5 text-xs sm:text-sm text-slate-400 leading-relaxed max-w-xs">
            Manage properties, verify owner credentials, audit marketplace inquiries, and streamline platform approvals.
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
        <div className="relative z-10 flex items-center justify-between text-[11px] text-slate-400">
          <span className="font-semibold tracking-wider uppercase text-slate-300">
            Restamp Administration
          </span>
          <span className="text-sky-400 font-mono flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-sky-400 animate-pulse" />
            Active Gateway
          </span>
        </div>
      </div>

      {/* Right Column: Admin Form */}
      <div className="w-full md:w-[54%] flex flex-col justify-center px-2 sm:px-4 py-2">
        {/* Brand Logo & Back to Site */}
        <div className="mb-5 flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2">
            <Image src="/restamp-logo.svg" alt="Restamp" width={149} height={40} className="h-10 w-auto" priority />
            <span className="rounded bg-slate-900 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
              Admin
            </span>
          </Link>
          <Link
            href="/"
            className="text-xs font-semibold text-slate-400 hover:text-[#087ed9] transition"
          >
            ← Main Marketplace
          </Link>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Admin Sign In
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-500">
              Welcome to Restamp — Authorized console authentication
            </p>
          </div>

          <div className="pt-2 space-y-3.5">
            <div>
              <label htmlFor="admin-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Admin email address
              </label>
              <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm focus-within:border-[#087ed9] transition shadow-2xs">
                <Mail size={16} className="text-slate-400 shrink-0" />
                <input
                  id="admin-email"
                  data-testid="admin-login-email"
                  type="email"
                  autoComplete="email"
                  autoFocus
                  placeholder="Enter authorized admin email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-transparent text-slate-900 font-medium outline-none placeholder:text-slate-400"
                />
              </div>
            </div>

            <div>
              <label htmlFor="admin-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Password
              </label>
              <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm focus-within:border-[#087ed9] transition shadow-2xs">
                <Lock size={16} className="text-slate-400 shrink-0" />
                <input
                  id="admin-password"
                  data-testid="admin-login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter admin password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-transparent text-slate-900 font-medium outline-none placeholder:text-slate-400"
                />
                <button
                  type="button"
                  data-testid="admin-login-toggle-password"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="text-slate-400 hover:text-slate-600 transition cursor-pointer shrink-0"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
          </div>

          {error && (
            <p data-testid="admin-login-error" className="text-xs text-red-500 font-medium">
              {error}
            </p>
          )}

          <button
            type="submit"
            data-testid="admin-login-submit"
            disabled={isSubmitting}
            className="w-full rounded-xl bg-[#087ed9] hover:bg-[#0070c9] h-11 text-sm font-semibold text-white transition shadow-sm hover:shadow-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 active:scale-[0.99]"
          >
            <span>{isSubmitting ? 'Signing in...' : 'Login'}</span>
            {!isSubmitting && <ArrowRight size={16} />}
          </button>
        </form>

        {/* Footer Link */}
        <div className="mt-8 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <Link href="/" className="hover:text-slate-800 hover:underline">
            ← Marketplace
          </Link>
          <Link href="/login" className="text-[#087ed9] hover:underline font-semibold">
            Buyer / Owner Login
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <main className="min-h-screen bg-[#0b1622] flex flex-col justify-center items-center px-4 py-8 sm:py-12">
      <Suspense fallback={<div className="text-slate-400 text-sm">Loading Admin Portal...</div>}>
        <AdminLoginForm />
      </Suspense>
    </main>
  );
}
