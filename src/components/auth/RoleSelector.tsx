"use client";

import { useEffect, useState } from 'react';
import { ArrowRight, Briefcase, Building2, Check, UserRound } from 'lucide-react';
import { roleDescription, roleLabel } from '@/lib/api/auth';
import type { BackendRole } from '@/lib/api/session';

type RoleSelectorProps = {
  roles: BackendRole[];
  currentRole?: BackendRole | null;
  busy?: boolean;
  error?: string | null;
  title?: string;
  subtitle?: string;
  ctaLabel?: string;
  compact?: boolean;
  onSelectRole: (role: BackendRole) => Promise<void> | void;
  onSecondaryAction?: () => void;
  secondaryLabel?: string;
};

function RoleIcon({ role, active }: { role: BackendRole; active: boolean }) {
  const cls = active ? 'text-[#087ed9]' : 'text-slate-500';
  if (role === 'OWNER') return <Building2 size={18} className={cls} />;
  if (role === 'BROKER') return <Briefcase size={18} className={cls} />;
  return <UserRound size={18} className={cls} />;
}

export default function RoleSelector({
  roles,
  currentRole = null,
  busy = false,
  error = null,
  title = 'Choose your workspace',
  subtitle = 'Select how you want to continue on Restamp.',
  ctaLabel = 'Continue',
  compact = false,
  onSelectRole,
  onSecondaryAction,
  secondaryLabel,
}: RoleSelectorProps) {
  const [selected, setSelected] = useState<BackendRole | null>(() =>
    currentRole && roles.includes(currentRole) ? currentRole : (roles[0] ?? null),
  );

  useEffect(() => {
    if (roles.length === 0) {
      setSelected(null);
      return;
    }
    setSelected((prev) => {
      if (prev && roles.includes(prev)) return prev;
      if (currentRole && roles.includes(currentRole)) return currentRole;
      return roles[0];
    });
  }, [roles, currentRole]);

  const handleConfirm = async () => {
    if (!selected || busy) return;
    await onSelectRole(selected);
  };

  return (
    <div className={compact ? 'space-y-3' : 'space-y-4'}>
      <div>
        <h2 className={compact ? 'text-base font-bold text-slate-900' : 'text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight'}>
          {title}
        </h2>
        <p className={compact ? 'mt-0.5 text-xs text-slate-500' : 'mt-1 text-xs sm:text-sm text-slate-500'}>
          {subtitle}
        </p>
      </div>

      <div role="radiogroup" aria-label="Available account roles" className="space-y-2.5">
        {roles.map((role) => {
          const active = selected === role;
          return (
            <button
              key={role}
              type="button"
              role="radio"
              aria-checked={active}
              data-testid={`role-option-${role}`}
              disabled={busy}
              onClick={() => setSelected(role)}
              className={`w-full text-left rounded-xl border px-3.5 py-3 transition flex items-start gap-3 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                active
                  ? 'border-[#087ed9] bg-sky-50/70 shadow-2xs ring-1 ring-[#087ed9]/20'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
              }`}
            >
              <span
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                  active ? 'border-[#087ed9]/25 bg-white' : 'border-slate-200 bg-slate-50'
                }`}
              >
                <RoleIcon role={role} active={active} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">{roleLabel(role)}</span>
                  {currentRole === role && (
                    <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-[#087ed9]">
                      Current
                    </span>
                  )}
                </span>
                {!compact && (
                  <span className="mt-0.5 block text-xs text-slate-500 leading-snug">
                    {roleDescription(role)}
                  </span>
                )}
              </span>
              <span
                className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                  active ? 'border-[#087ed9] bg-[#087ed9] text-white' : 'border-slate-300 bg-white'
                }`}
              >
                {active && <Check size={12} strokeWidth={3} />}
              </span>
            </button>
          );
        })}
      </div>

      {error && (
        <p role="alert" className="text-xs text-red-600 font-medium">
          {error}
        </p>
      )}

      <button
        type="button"
        data-testid="role-continue-btn"
        disabled={busy || !selected}
        onClick={handleConfirm}
        className="w-full rounded-xl bg-[#087ed9] hover:bg-[#0070c9] h-11 text-sm font-semibold text-white transition shadow-sm hover:shadow-md cursor-pointer flex items-center justify-center gap-2 active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <span>{busy ? 'Opening workspace…' : ctaLabel}</span>
        <ArrowRight size={16} />
      </button>

      {onSecondaryAction && secondaryLabel && (
        <div className="pt-1 text-center">
          <button
            type="button"
            disabled={busy}
            onClick={onSecondaryAction}
            className="text-xs font-medium text-slate-500 hover:text-slate-800 hover:underline cursor-pointer disabled:opacity-50"
          >
            {secondaryLabel}
          </button>
        </div>
      )}
    </div>
  );
}
