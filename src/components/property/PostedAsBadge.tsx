'use client';

import { UserRound, Users } from 'lucide-react';
import {
  contactRoleLabel,
  isMediatorListing,
  MEDIATOR_DISCLOSURE_TEXT,
} from '@/lib/propertyClassification';

interface PostedAsBadgeProps {
  postedAs?: string | null;
  size?: 'xs' | 'sm';
  className?: string;
}

export function PostedAsBadge({ postedAs, size = 'xs', className = '' }: PostedAsBadgeProps) {
  const mediator = isMediatorListing(postedAs);
  const Icon = mediator ? Users : UserRound;
  const large = size === 'sm';

  return (
    <span
      data-testid={mediator ? 'posted-as-badge-mediator' : 'posted-as-badge-owner'}
      className={`inline-flex items-center whitespace-nowrap leading-none text-slate-500 ${
        large ? 'gap-2 text-[13px]' : 'gap-1.5 text-xs'
      } ${className}`}
    >
      <span
        aria-hidden="true"
        className={`inline-flex shrink-0 items-center justify-center rounded-full text-white ${
          large ? 'h-6 w-6' : 'h-5 w-5'
        } ${mediator ? 'bg-amber-600' : 'bg-emerald-600'}`}
      >
        <Icon size={large ? 14 : 12} strokeWidth={2.25} />
      </span>
      <span>
        Posted by{' '}
        <span className={`font-bold ${mediator ? 'text-amber-800' : 'text-emerald-800'}`}>
          {contactRoleLabel(postedAs)}
        </span>
      </span>
    </span>
  );
}

export function MediatorDisclosureBanner({
  postedAs,
  className = '',
}: {
  postedAs?: string | null;
  className?: string;
}) {
  if (!isMediatorListing(postedAs)) return null;

  return (
    <div
      data-testid="mediator-disclosure-banner"
      className={`flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-900 ${className}`}
    >
      <Users size={15} className="mt-0.5 shrink-0 text-amber-700" />
      <p className="font-medium leading-relaxed">{MEDIATOR_DISCLOSURE_TEXT}</p>
    </div>
  );
}
