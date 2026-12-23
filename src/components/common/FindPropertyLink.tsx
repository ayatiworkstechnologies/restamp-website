'use client';

import type { ComponentProps, MouseEvent } from 'react';
import Link from 'next/link';
import { Loader2, Search } from 'lucide-react';
import { getSession } from '@/lib/api/session';
import { useAccountTypeSwitch } from '@/components/layout/AccountTypeSwitch';

type FindPropertyLinkProps = Omit<ComponentProps<typeof Link>, 'href' | 'children'> & {
  label?: string;
  /** Render the leading Search icon in the idle state (default true). */
  showIcon?: boolean;
  /** Skip the default blue header button styles and use only `className`. */
  unstyled?: boolean;
  /** Called immediately before navigating to `/` (after any confirmed role switch). */
  onSwitched?: () => void;
};

/**
 * Standardized "Find a Property" CTA across the Restamp website.
 * Matches the Owner Dashboard header blue button reference.
 *
 * When clicked while the active role is OWNER, it reuses the existing
 * role-switching flow (`useAccountTypeSwitch` -> `switchWorkspaceRole` ->
 * `selectRoleAndConfirm('BUYER')`) and navigates to `/` only after the backend
 * confirms the switch to BUYER. If switching fails, an error toast is shown
 * and the user stays on the current Owner page in OWNER mode.
 */
export default function FindPropertyLink({
  label = 'Find a Property',
  showIcon = true,
  unstyled = false,
  className = '',
  onClick,
  onSwitched,
  ...props
}: FindPropertyLinkProps) {
  const { busy, switchTo } = useAccountTypeSwitch();
  const switching = busy === 'BUYER';

  const handleClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (switching) {
      e.preventDefault();
      return;
    }
    const activeRole = getSession()?.role;
    if (activeRole === 'OWNER') {
      e.preventDefault();
      void switchTo('BUYER', onSwitched);
      return;
    }
    onClick?.(e);
    onSwitched?.();
  };

  const defaultClasses =
    'inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#087ed9] px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#0670c2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087ed9] whitespace-nowrap sm:px-4 sm:text-sm';
  const baseClasses = unstyled ? className : `${defaultClasses} ${className}`;

  return (
    <Link
      href="/"
      aria-busy={switching || undefined}
      aria-disabled={switching || undefined}
      onClick={handleClick}
      className={`${baseClasses} ${switching ? 'opacity-70 cursor-wait' : ''}`.trim()}
      {...props}
    >
      {switching ? (
        <Loader2 size={15} aria-hidden="true" className="shrink-0 animate-spin" />
      ) : showIcon ? (
        <Search size={15} aria-hidden="true" className="shrink-0" />
      ) : null}
      <span>{label}</span>
    </Link>
  );
}
