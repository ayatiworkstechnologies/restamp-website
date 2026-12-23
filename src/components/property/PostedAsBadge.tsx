'use client';

import { ShieldCheck, Users } from 'lucide-react';
import {
  formatPostedByBadge,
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
  const label = formatPostedByBadge(postedAs);
  const sizing =
    size === 'sm'
      ? 'px-3 py-1 text-[11px] gap-1.5'
      : 'px-2.5 py-0.5 text-[10px] gap-1';

  return (
    <span
      data-testid={mediator ? 'posted-as-badge-mediator' : 'posted-as-badge-owner'}
      className={`inline-flex items-center rounded-full border font-extrabold uppercase tracking-wider ${sizing} ${
        mediator
          ? 'border-amber-200 bg-amber-50 text-amber-800'
          : 'border-emerald-200 bg-emerald-50 text-emerald-800'
      } ${className}`}
    >
      {mediator ? <Users size={size === 'sm' ? 13 : 11} /> : <ShieldCheck size={size === 'sm' ? 13 : 11} />}
      <span>{label}</span>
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
