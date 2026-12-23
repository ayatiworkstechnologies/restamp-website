import type { Session } from '@/lib/api/session';

export const OWNER_ADD_PROPERTY_HREF = '/owner/dashboard/add-property';
export const OWNER_ONBOARDING_PLAN_HREF = '/owner/payment';
export const LOGIN_FOR_ADD_PROPERTY_HREF =
  `/login?role=owner&next=${encodeURIComponent(OWNER_ADD_PROPERTY_HREF)}`;

/**
 * Shared destination resolver for every property-posting CTA across the website.
 *
 * Every button/link always targets `/owner/dashboard/add-property` directly.
 * Authentication and backend OWNER entitlement checks are enforced by the
 * destination layout guard without intermediate `/sell` screens, silent DB
 * role mutations, or unauthorized subscription grants.
 */
export function resolveListPropertyHref(
  _session?: Pick<Session, 'role' | 'availableRoles'> | null | undefined,
): string {
  return OWNER_ADD_PROPERTY_HREF;
}
