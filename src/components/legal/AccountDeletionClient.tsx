"use client";

import { useEffect, useRef, useState } from 'react';
import {
  completeDeletedAccountLocalSession,
  confirmExternalAccountDeletion,
  getAccountDeletionStatus,
  requestExternalAccountDeletion,
  type AccountDeletionCompleteOut,
  type AccountDeletionStatusOut,
} from '@/lib/api/auth';
import { errorMessage } from '@/lib/api/client';
import { getSession } from '@/lib/api/session';
import { ArrowLeft, ArrowRight, CheckCircle2, Mail, Search, ShieldCheck, Trash2 } from 'lucide-react';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const RESEND_COOLDOWN_SEC = 60;

type Step = 'email' | 'verify' | 'completed';

export default function AccountDeletionClient() {
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [requestRef, setRequestRef] = useState('');
  const [notice, setNotice] = useState('');
  const [otp, setOtp] = useState('');
  const [confirmWord, setConfirmWord] = useState('');
  const [result, setResult] = useState<AccountDeletionCompleteOut | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'request' | 'confirm' | null>(null);
  const [cooldown, setCooldown] = useState(0);

  // Privacy-safe request status lookup state
  const [lookupRef, setLookupRef] = useState('');
  const [lookupResult, setLookupResult] = useState<AccountDeletionStatusOut | null>(null);
  const [lookupError, setLookupError] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);

  const inFlightRef = useRef(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  const sendOtp = async (isResend = false) => {
    const trimmed = email.trim();
    if (!EMAIL_RE.test(trimmed)) {
      setError('Enter the valid email address registered on your Restamp account.');
      return;
    }
    if (inFlightRef.current || busy) return;
    inFlightRef.current = true;
    setBusy('request');
    setError('');
    try {
      const res = await requestExternalAccountDeletion(trimmed, 'EMAIL');
      setRequestRef(res.request_ref);
      setNotice(res.message);
      setCooldown(RESEND_COOLDOWN_SEC);
      if (!isResend) {
        setOtp('');
        setConfirmWord('');
        setStep('verify');
      }
    } catch (err) {
      setError(errorMessage(err, 'Could not send verification code right now. Please try again.'));
    } finally {
      inFlightRef.current = false;
      setBusy(null);
    }
  };

  const handleRequestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendOtp(false);
  };

  const handleConfirmSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedCode = otp.replace(/\D/g, '');
    if (cleanedCode.length !== 6) {
      setError('Enter the 6-digit verification code sent to your email.');
      return;
    }
    if (confirmWord.trim().toUpperCase() !== 'DELETE') {
      setError('Type DELETE in uppercase to confirm permanent account deletion.');
      return;
    }
    if (inFlightRef.current || busy) return;
    inFlightRef.current = true;
    setBusy('confirm');
    setError('');
    try {
      const res = await confirmExternalAccountDeletion({
        identifier: email.trim(),
        code: cleanedCode,
        confirmationText: confirmWord.trim(),
        requestRef: requestRef || null,
        channel: 'EMAIL',
      });
      setResult(res);
      setStep('completed');
      setLookupRef(res.request_ref);
      if (getSession()?.email && getSession()?.email?.toLowerCase() === email.trim().toLowerCase()) {
        completeDeletedAccountLocalSession();
      }
    } catch (err) {
      setError(errorMessage(err, 'Could not confirm account deletion. Please verify the code and try again.'));
    } finally {
      inFlightRef.current = false;
      setBusy(null);
    }
  };

  const handleLookupStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = lookupRef.trim().toUpperCase();
    if (!cleaned) {
      setLookupError('Enter your deletion request reference (e.g. DEL-20261214-XXXXXXXX).');
      return;
    }
    if (lookupBusy) return;
    setLookupBusy(true);
    setLookupError('');
    setLookupResult(null);
    try {
      const statusOut = await getAccountDeletionStatus(cleaned);
      setLookupResult(statusOut);
    } catch (err) {
      setLookupError(errorMessage(err, 'No matching deletion request was found for that reference.'));
    } finally {
      setLookupBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-100 bg-white p-6 sm:p-8 shadow-[0_12px_45px_-10px_rgba(0,0,0,0.08)]">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
            <Trash2 size={20} />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Request Account Deletion</h2>
            <p className="mt-1 text-sm text-slate-500">
              Works even if you have already uninstalled the Restamp Android app or cannot sign in.
            </p>
          </div>
        </div>

        {step === 'email' ? (
          <form onSubmit={handleRequestSubmit} noValidate className="mt-6 space-y-4">
            <div>
              <label htmlFor="deletion-email" className="block text-sm font-medium text-slate-700">
                Registered Email Address
              </label>
              <div className="mt-1.5 flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus-within:border-[#087ed9] transition">
                <Mail size={16} className="text-slate-400 shrink-0" />
                <input
                  id="deletion-email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="name@example.com"
                  value={email}
                  disabled={busy !== null}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError('');
                  }}
                  className="w-full bg-transparent text-slate-900 outline-none placeholder:text-slate-400 disabled:opacity-60"
                />
              </div>
              <p className="mt-1.5 text-xs text-slate-400">
                We will send a one-time 6-digit verification code to confirm account ownership.
              </p>
            </div>

            {error && (
              <p role="alert" data-testid="deletion-error" className="text-xs font-medium text-red-600">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy !== null}
              data-testid="deletion-request-btn"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-5 h-11 text-sm font-semibold text-white hover:bg-red-700 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span>{busy === 'request' ? 'Sending verification code…' : 'Send Verification Code'}</span>
              <ArrowRight size={16} />
            </button>
          </form>
        ) : step === 'verify' ? (
          <form onSubmit={handleConfirmSubmit} noValidate className="mt-6 space-y-4">
            <div className="rounded-xl border border-sky-100 bg-sky-50/70 p-3.5 text-xs leading-relaxed text-slate-700 flex items-start gap-2.5">
              <ShieldCheck size={16} className="text-[#087ed9] shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-slate-900">{notice}</p>
                {requestRef && (
                  <p className="mt-1 text-slate-500">
                    Request Ref: <span className="font-mono font-semibold text-slate-700">{requestRef}</span>
                  </p>
                )}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="deletion-otp" className="block text-sm font-medium text-slate-700">
                  6-Digit Verification Code
                </label>
                <button
                  type="button"
                  disabled={busy !== null || cooldown > 0}
                  onClick={() => void sendOtp(true)}
                  className="text-xs font-semibold text-[#087ed9] hover:underline cursor-pointer disabled:text-slate-400 disabled:no-underline disabled:cursor-not-allowed"
                >
                  {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend OTP'}
                </button>
              </div>
              <input
                id="deletion-otp"
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="Enter 6-digit OTP"
                value={otp}
                disabled={busy !== null}
                onChange={(e) => {
                  setOtp(e.target.value.replace(/\D/g, '').slice(0, 6));
                  if (error) setError('');
                }}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold tracking-widest text-slate-900 outline-none focus:border-[#087ed9] disabled:opacity-60"
              />
            </div>

            <div>
              <label htmlFor="deletion-confirm-word" className="block text-sm font-medium text-slate-700">
                Type <span className="font-mono font-bold text-red-600">DELETE</span> to permanently erase your account
              </label>
              <input
                id="deletion-confirm-word"
                type="text"
                placeholder="DELETE"
                value={confirmWord}
                disabled={busy !== null}
                onChange={(e) => {
                  setConfirmWord(e.target.value);
                  if (error) setError('');
                }}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-red-500 disabled:opacity-60"
              />
            </div>

            {error && (
              <p role="alert" data-testid="deletion-error" className="text-xs font-medium text-red-600">
                {error}
              </p>
            )}

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => {
                  setStep('email');
                  setError('');
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 h-11 text-sm font-medium text-slate-700 hover:bg-slate-100 transition cursor-pointer disabled:opacity-50"
              >
                <ArrowLeft size={15} /> Back
              </button>
              <button
                type="submit"
                disabled={busy !== null || otp.length !== 6 || confirmWord.trim().toUpperCase() !== 'DELETE'}
                data-testid="deletion-confirm-btn"
                className="inline-flex flex-1 items-center justify-center rounded-xl bg-red-600 px-5 h-11 text-sm font-semibold text-white hover:bg-red-700 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {busy === 'confirm' ? 'Deleting Account…' : 'Permanently Delete Account'}
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-6 space-y-4" data-testid="deletion-completed-panel">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex items-start gap-3">
              <CheckCircle2 size={20} className="text-emerald-600 shrink-0 mt-0.5" />
              <div className="text-sm text-emerald-950">
                <p className="font-bold">Account Deletion Completed</p>
                <p className="mt-1 text-emerald-900">{result?.message}</p>
              </div>
            </div>
            {result && (
              <dl className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-2">
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500 font-medium">Request Reference</dt>
                  <dd className="font-mono font-bold text-slate-900">{result.request_ref}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500 font-medium">Status</dt>
                  <dd className="font-semibold text-emerald-700">{result.status}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500 font-medium">Completed At</dt>
                  <dd className="text-slate-700">{new Date(result.completed_at).toLocaleString('en-IN')}</dd>
                </div>
              </dl>
            )}
          </div>
        )}
      </div>

      {/* Request Status Checker (non-PII) */}
      <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-[0_12px_45px_-10px_rgba(0,0,0,0.06)]">
        <h3 className="text-sm font-bold text-slate-900">Check Deletion Request Status</h3>
        <p className="mt-1 text-xs text-slate-500">
          Enter your request reference to view current status without revealing personal data.
        </p>
        <form onSubmit={handleLookupStatus} className="mt-3 flex flex-col sm:flex-row gap-2.5">
          <div className="flex flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus-within:border-[#087ed9]">
            <Search size={15} className="text-slate-400 shrink-0" />
            <input
              type="text"
              placeholder="DEL-YYYYMMDD-XXXXXXXX"
              value={lookupRef}
              onChange={(e) => {
                setLookupRef(e.target.value);
                if (lookupError) setLookupError('');
              }}
              className="w-full bg-transparent text-slate-900 outline-none placeholder:text-slate-400"
            />
          </div>
          <button
            type="submit"
            disabled={lookupBusy}
            className="inline-flex items-center justify-center rounded-xl bg-[#087ed9] px-4 h-10 text-xs font-semibold text-white hover:bg-[#0670c2] transition cursor-pointer disabled:opacity-50"
          >
            {lookupBusy ? 'Checking…' : 'Check Status'}
          </button>
        </form>
        {lookupError && <p className="mt-2 text-xs font-medium text-red-600">{lookupError}</p>}
        {lookupResult && (
          <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
            <p><span className="text-slate-500">Reference:</span> <strong className="font-mono text-slate-900">{lookupResult.request_ref}</strong></p>
            <p><span className="text-slate-500">Status:</span> <strong className="text-slate-900">{lookupResult.status}</strong></p>
            <p><span className="text-slate-500">Source:</span> <span className="text-slate-700">{lookupResult.source}</span></p>
          </div>
        )}
      </div>
    </div>
  );
}
