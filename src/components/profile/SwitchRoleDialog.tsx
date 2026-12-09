"use client";

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Briefcase, Building2, Check, Loader2, UserRound, X } from 'lucide-react';
import { roleDescription, roleLabel } from '@/lib/api/auth';
import type { BackendRole } from '@/lib/api/session';

type Props = {
  open: boolean;
  /** Roles the backend reports for this account (never invented here). */
  roles: BackendRole[];
  currentRole: BackendRole | null;
  /** Role being switched to while the request runs. */
  busyRole: BackendRole | null;
  error: string;
  onSelect: (role: BackendRole) => void;
  onClose: () => void;
};

function RoleIcon({ role }: { role: BackendRole }) {
  if (role === 'OWNER') return <Building2 size={18} />;
  if (role === 'BROKER') return <Briefcase size={18} />;
  return <UserRound size={18} />;
}

/** Popup listing the account's available roles; the current role is shown but not selectable. */
export default function SwitchRoleDialog({ open, roles, currentRole, busyRole, error, onSelect, onClose }: Props) {
  const [mounted, setMounted] = useState(false);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const busy = busyRole !== null;
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, busy, onClose]);

  if (!open || !mounted) return null;
  const others = roles.filter((r) => r !== currentRole);

  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/45 backdrop-blur-[2px]" onClick={() => !busy && onClose()} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="switch-role-title"
        data-testid="switch-role-dialog"
        className="relative w-full max-w-[440px] rounded-2xl bg-white p-6 shadow-[0_24px_60px_rgba(15,23,42,0.25)] md:p-8"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="switch-role-title" className="text-lg font-bold text-slate-900">Switch Role</h2>
            <p className="mt-1 text-sm text-slate-500">Choose one of the roles enabled for your account.</p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition hover:bg-slate-200 cursor-pointer disabled:opacity-50"
          >
            <X size={16} />
          </button>
        </div>

        <div className="mt-6 space-y-2.5">
          {roles.map((role) => {
            const isCurrent = role === currentRole;
            const isBusy = busyRole === role;
            return (
              <button
                key={role}
                type="button"
                data-testid={`switch-role-option-${role}`}
                disabled={isCurrent || busy}
                aria-current={isCurrent ? 'true' : undefined}
                onClick={() => onSelect(role)}
                className={`flex w-full items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition ${
                  isCurrent
                    ? 'border-[#087ed9] bg-sky-50 cursor-default'
                    : 'border-slate-200 bg-white hover:border-[#087ed9] hover:bg-sky-50/40 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed'
                }`}
              >
                <span className={`mt-0.5 ${isCurrent ? 'text-[#087ed9]' : 'text-slate-500'}`}>
                  <RoleIcon role={role} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    {roleLabel(role)}
                    {isCurrent && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#087ed9]">
                        <Check size={11} /> Current
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500">{roleDescription(role)}</span>
                </span>
                {isBusy && <Loader2 size={16} className="mt-0.5 animate-spin text-[#087ed9]" />}
              </button>
            );
          })}
        </div>

        {others.length === 0 && (
          <p className="mt-4 text-xs text-slate-500">No other roles are enabled for your account.</p>
        )}
        {error && (
          <p role="alert" className="mt-4 text-xs font-medium text-red-600">
            {error}
          </p>
        )}
      </div>
    </div>,
    document.body,
  );
}
