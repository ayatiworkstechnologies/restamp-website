"use client";

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, ShieldCheck, Trash2, TriangleAlert, X } from 'lucide-react';
import {
  completeDeletedAccountLocalSession,
  confirmAuthenticatedAccountDeletion,
  requestAuthenticatedAccountDeletion,
  type AccountDeletionCompleteOut,
} from '@/lib/api/auth';
import { errorMessage } from '@/lib/api/client';

type Props = {
  open: boolean;
  hasEmail: boolean;
  onClose: () => void;
  onCompleted: () => void;
  onVerifyEmail?: () => void;
};

type Step = 'review' | 'verify' | 'completed';
const RESEND_COOLDOWN_SEC = 60;

export default function DeleteAccountDialog({ open, hasEmail, onClose, onCompleted, onVerifyEmail }: Props) {
  const [mounted, setMounted] = useState(false);
  const [step, setStep] = useState<Step>('review');
  const [busy, setBusy] = useState<'request' | 'confirm' | null>(null);
  const [error, setError] = useState('');
  const [requestRef, setRequestRef] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [confirmWord, setConfirmWord] = useState('');
  const [result, setResult] = useState<AccountDeletionCompleteOut | null>(null);
  const [cooldown, setCooldown] = useState(0);

  const inFlightRef = useRef(false);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    setStep('review');
    setBusy(null);
    setError('');
    setRequestRef('');
    setMaskedEmail('');
    setOtp('');
    setConfirmWord('');
    setResult(null);
    setCooldown(0);
    inFlightRef.current = false;
  }, [open]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        if (step === 'completed') {
          completeDeletedAccountLocalSession();
          onCompleted();
        } else {
          onClose();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, busy, step, onClose, onCompleted]);

  if (!open || !mounted) return null;

  const sendOtp = async (isResend = false) => {
    if (inFlightRef.current || busy) return;
    inFlightRef.current = true;
    setBusy('request');
    setError('');
    try {
      const res = await requestAuthenticatedAccountDeletion();
      setRequestRef(res.request_ref);
      setMaskedEmail(res.masked_destination);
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

  const confirmDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanOtp = otp.replace(/\D/g, '');
    if (cleanOtp.length !== 6) {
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
      const res = await confirmAuthenticatedAccountDeletion({
        code: cleanOtp,
        confirmationText: confirmWord.trim(),
        requestRef: requestRef || null,
      });
      setResult(res);
      setStep('completed');
    } catch (err) {
      setError(errorMessage(err, 'Could not confirm account deletion. Your account has not been deleted.'));
    } finally {
      inFlightRef.current = false;
      setBusy(null);
    }
  };

  const finishDeleted = () => {
    completeDeletedAccountLocalSession();
    onCompleted();
  };

  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-slate-900/45 backdrop-blur-[2px]"
        onClick={() => {
          if (busy) return;
          if (step === 'completed') finishDeleted();
          else onClose();
        }}
        aria-hidden
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-account-title"
        data-testid="delete-account-dialog"
        className="relative w-full max-w-[480px] max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-[0_24px_60px_rgba(15,23,42,0.25)] md:p-8"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                step === 'completed' ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'
              }`}
            >
              {step === 'completed' ? <CheckCircle2 size={18} /> : <Trash2 size={18} />}
            </span>
            <div>
              <h2 id="delete-account-title" className="text-lg font-bold text-slate-900">
                {step === 'completed' ? 'Account Deleted' : 'Delete Account'}
              </h2>
              <p className="text-xs text-slate-500">
                {step === 'completed'
                  ? 'Your personal data has been erased or anonymized.'
                  : 'Permanent action — cannot be undone.'}
              </p>
            </div>
          </div>
          {step !== 'completed' && (
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              disabled={busy !== null}
              aria-label="Close"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition hover:bg-slate-200 cursor-pointer disabled:opacity-50"
            >
              <X size={16} />
            </button>
          )}
        </div>

        {step === 'review' ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-900 flex items-start gap-2.5">
              <TriangleAlert size={16} className="text-red-600 shrink-0 mt-0.5" />
              <p>
                Deleting your account permanently removes your profile, login identities, push tokens, saved listings,
                drafts, and active subscriptions or access entitlements.
              </p>
            </div>

            <div className="text-xs text-slate-600 space-y-2 leading-relaxed">
              <p className="font-semibold text-slate-900">Records retained or anonymized:</p>
              <ul className="list-disc pl-4 space-y-1">
                <li>Both your registered email address and mobile number are released immediately for new registrations.</li>
                <li>Historical enquiries and threads with other users are anonymized as &ldquo;Deleted User&rdquo;.</li>
                <li>GST invoices, payment records, and refunds are retained only as required under applicable Indian tax, GST, and accounting laws (active subscriptions and entitlements are cancelled immediately).</li>
              </ul>
            </div>

            {!hasEmail && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-2" data-testid="delete-dialog-verify-email-notice">
                <p>
                  Verify an email address on your account first so we can send a 6-digit security OTP to confirm permanent deletion.
                </p>
                {onVerifyEmail ? (
                  <button
                    type="button"
                    data-testid="delete-dialog-verify-email-btn"
                    onClick={onVerifyEmail}
                    className="font-semibold text-[#087ed9] underline cursor-pointer"
                  >
                    Verify email on your profile now
                  </button>
                ) : (
                  <a href="/account-deletion" className="font-semibold underline">Account Deletion page</a>
                )}
              </div>
            )}

            {error && <p className="text-xs font-medium text-red-600">{error}</p>}

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={busy !== null}
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 h-11 text-sm font-medium text-slate-700 hover:bg-slate-100 transition cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!hasEmail || busy !== null}
                onClick={() => void sendOtp(false)}
                className="flex-1 rounded-xl bg-red-600 h-11 text-sm font-semibold text-white hover:bg-red-700 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {busy === 'request' ? 'Sending OTP…' : 'Send OTP'}
              </button>
            </div>
          </div>
        ) : step === 'verify' ? (
          <form onSubmit={confirmDelete} noValidate className="mt-5 space-y-4">
            <div className="rounded-xl border border-sky-100 bg-sky-50/70 p-3 text-xs text-slate-700 flex items-start gap-2">
              <ShieldCheck size={16} className="text-[#087ed9] shrink-0 mt-0.5" />
              <p>
                Enter the 6-digit verification code sent to{' '}
                <strong className="text-slate-900">{maskedEmail || 'your registered email'}</strong>.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="profile-delete-otp" className="text-xs font-semibold text-slate-700">
                  6-Digit Verification Code
                </label>
                <button
                  type="button"
                  disabled={busy !== null || cooldown > 0}
                  onClick={() => void sendOtp(true)}
                  className="text-xs font-semibold text-[#087ed9] hover:underline cursor-pointer disabled:text-slate-400 disabled:no-underline"
                >
                  {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend OTP'}
                </button>
              </div>
              <input
                id="profile-delete-otp"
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
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold tracking-widest text-slate-900 outline-none focus:border-[#087ed9]"
              />
            </div>

            <div>
              <label htmlFor="profile-delete-word" className="text-xs font-semibold text-slate-700">
                Type <span className="font-mono font-bold text-red-600">DELETE</span> to confirm
              </label>
              <input
                id="profile-delete-word"
                type="text"
                placeholder="DELETE"
                value={confirmWord}
                disabled={busy !== null}
                onChange={(e) => {
                  setConfirmWord(e.target.value);
                  if (error) setError('');
                }}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-red-500"
              />
            </div>

            {error && <p className="text-xs font-medium text-red-600">{error}</p>}

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => {
                  setStep('review');
                  setError('');
                }}
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 h-11 text-sm font-medium text-slate-700 hover:bg-slate-100 transition cursor-pointer disabled:opacity-50"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={busy !== null || otp.length !== 6 || confirmWord.trim().toUpperCase() !== 'DELETE'}
                className="flex-1 rounded-xl bg-red-600 h-11 text-sm font-semibold text-white hover:bg-red-700 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {busy === 'confirm' ? 'Deleting…' : 'Delete Forever'}
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-5 space-y-4">
            <p className="text-sm text-slate-600">{result?.message}</p>
            {result && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
                <p><span className="text-slate-500">Request Ref:</span> <strong className="font-mono text-slate-900">{result.request_ref}</strong></p>
                <p><span className="text-slate-500">Status:</span> <strong className="text-emerald-700">{result.status}</strong></p>
              </div>
            )}
            <button
              type="button"
              onClick={finishDeleted}
              className="w-full rounded-xl bg-[#087ed9] h-11 text-sm font-semibold text-white hover:bg-[#0670c2] transition cursor-pointer"
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
