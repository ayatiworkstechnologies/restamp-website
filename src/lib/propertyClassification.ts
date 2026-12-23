/**
 * Shared property posting classification helpers for Restamp Website.
 * Classification is per listing ("OWNER" | "MEDIATOR") under the existing OWNER role.
 */

export type PostedAs = 'OWNER' | 'MEDIATOR';

export const MEDIATOR_DISCLOSURE_TEXT =
  'Listed by a Mediator on behalf of the owner. Confirm any applicable brokerage terms directly.';

export const POSTED_AS_OPTIONS: readonly {
  value: PostedAs;
  title: string;
  badge: string;
  description: string;
}[] = [
  {
    value: 'OWNER',
    title: 'OWNER',
    badge: 'POSTED BY OWNER',
    description: 'I am the actual owner of this property.',
  },
  {
    value: 'MEDIATOR',
    title: 'MEDIATOR',
    badge: 'POSTED BY MEDIATOR',
    description: 'I am posting this property on behalf of the owner.',
  },
] as const;

export function normalizePostedAs(value: unknown, fallback: PostedAs = 'OWNER'): PostedAs {
  const upper = String(value ?? '').trim().toUpperCase();
  if (upper === 'MEDIATOR') return 'MEDIATOR';
  if (upper === 'OWNER') return 'OWNER';
  return fallback;
}

export function isMediatorListing(postedAs: unknown): boolean {
  return String(postedAs ?? '').trim().toUpperCase() === 'MEDIATOR';
}

export function formatPostedByBadge(postedAs: unknown): 'POSTED BY OWNER' | 'POSTED BY MEDIATOR' {
  return isMediatorListing(postedAs) ? 'POSTED BY MEDIATOR' : 'POSTED BY OWNER';
}

export function contactRoleLabel(postedAs: unknown): 'Owner' | 'Mediator' {
  return isMediatorListing(postedAs) ? 'Mediator' : 'Owner';
}

export function contactPartyTitle(postedAs: unknown): 'Owner Details' | 'Mediator Details' {
  return isMediatorListing(postedAs) ? 'Mediator Details' : 'Owner Details';
}

export function contactActionLabel(postedAs: unknown): 'Contact Owner' | 'Contact Mediator' {
  return isMediatorListing(postedAs) ? 'Contact Mediator' : 'Contact Owner';
}
