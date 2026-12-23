/**
 * Profile "Switch Role": change the account's workspace role and decide where
 * to go, using only backend state.
 *
 * - Role change: POST /users/me/role, then GET /auth/me (selectRoleAndConfirm),
 *   which also refreshes the session. The switch is accepted only if the
 *   backend lists the role as available AND reports it as the current role.
 * - Entitlement (never localStorage):
 *     OWNER  -> GET /subscriptions/me: subscriptions.OWNER.subscription is the
 *               active, unexpired, unsuspended Owner plan (or null)
 *     BROKER -> GET /broker/plan: has_plan (the backend's own "open the dealer
 *               dashboard?" check)
 * - Destinations: Buyer -> Buyer Home (/); entitled Owner/Dealer -> their
 *   dashboard; otherwise the existing plan purchase page (/owner/payment,
 *   /dealer/payment).
 *
 * Eligibility and first-login tracking are separate:
 * - The destination depends ONLY on the live plan check above. The first-login
 *   timestamp (owner_/dealer_payment_prompt_seen_at) never grants dashboard
 *   access: no active plan -> plan page, even when the timestamp exists.
 * - The timestamp is recorded (one-way; the backend sets it only while NULL,
 *   never resets it) only when this switch sends the user to the plan page and
 *   it is still unset. An active-plan switch never writes it.
 */
import { apiGet } from '@/lib/api/client';
import { asRole, normalizeRoles, selectRoleAndConfirm, type MeOut } from '@/lib/api/auth';
import { getMySubscriptions } from '@/lib/api/subscriptions';
import { DEALER_ENABLED, DEALER_UNAVAILABLE_MESSAGE } from '@/lib/features';
import type { BackendRole } from '@/lib/api/session';

export const ROLE_HOME: Record<BackendRole, string> = {
  BUYER: '/',
  OWNER: '/owner/dashboard',
  BROKER: '/dealer/dashboard',
};

export const ROLE_PLAN_PAGE: Record<BackendRole, string> = {
  BUYER: '/plans',
  OWNER: '/owner/payment',
  BROKER: '/dealer/payment',
};

export class RoleSwitchError extends Error {}

export function resolvePendingPaymentPage(pendingRole: string | null | undefined): string {
  const norm = asRole(pendingRole);
  return norm ? ROLE_PLAN_PAGE[norm] : '/plans';
}

/**
 * Returning user login/revisit destination strictly from backend entitlements:
 * - No purchased role yet -> pending role's plan/payment page.
 * - One or more entitled roles -> active entitled role's dashboard directly.
 */
export function resolveAuthenticatedEntryDestination(me: MeOut): string {
  const avail = normalizeRoles(me.available_roles);
  if (avail.length === 0) {
    return resolvePendingPaymentPage(me.pending_role);
  }
  const active = asRole(me.role);
  const target = active && avail.includes(active) ? active : avail[0];
  return ROLE_HOME[target];
}

/** Whether the backend reports an active plan for the Owner/Dealer workspace. */
export async function hasActiveWorkspacePlan(role: 'OWNER' | 'BROKER'): Promise<boolean> {
  if (role === 'OWNER') {
    const mine = await getMySubscriptions();
    return !!mine.subscriptions?.OWNER?.subscription;
  }
  const plan = await apiGet<{ has_plan?: boolean }>('/broker/plan');
  return plan?.has_plan === true;
}

/** Where an entitled role should land: always its workspace dashboard. */
export async function resolveWorkspaceDestination(role: BackendRole): Promise<string> {
  return ROLE_HOME[role];
}

/**
 * Confirm `role` on the backend (`POST /users/me/role` + `GET /auth/me`) ONLY when
 * entitled, and navigate directly to that role's dashboard.
 */
export async function activateRoleAndResolveDestination(
  role: BackendRole,
  availableRoles: readonly BackendRole[],
): Promise<{ me: MeOut; destination: string }> {
  if (role === 'BROKER' && !DEALER_ENABLED) {
    throw new RoleSwitchError(DEALER_UNAVAILABLE_MESSAGE);
  }
  if (!availableRoles.includes(role)) {
    throw new RoleSwitchError('This role is not available for your account.');
  }
  const me = await selectRoleAndConfirm(role);
  const caps = me.capabilities as { owner?: boolean; dealer?: boolean; buyer?: boolean; switchable_roles?: string[] } | null | undefined;
  const confirmedAllowed =
    normalizeRoles(me.available_roles).includes(role) ||
    normalizeRoles(caps?.switchable_roles).includes(role) ||
    (role === 'BUYER' && caps?.buyer === true) ||
    (role === 'OWNER' && caps?.owner === true) ||
    (role === 'BROKER' && caps?.dealer === true);
  if (!confirmedAllowed || asRole(me.role) !== role) {
    throw new RoleSwitchError('This role is not available for your account.');
  }
  return { me, destination: ROLE_HOME[role] };
}

/**
 * Switch to `role` (must be one of the backend's available roles and not the
 * current one) and resolve the destination. Throws RoleSwitchError for an
 * unavailable/redundant role; API errors propagate as ApiError.
 */
export async function switchWorkspaceRole(
  role: BackendRole,
  availableRoles: readonly BackendRole[],
  currentRole: BackendRole | null,
): Promise<{ me: MeOut; destination: string }> {
  if (role === currentRole) throw new RoleSwitchError('You are already in this role.');
  return activateRoleAndResolveDestination(role, availableRoles);
}

/**
 * Roles the account can switch between (profile page and header switch control).
 * Prefers the backend capabilities from GET /auth/me; falls back to the session roles.
 * Dealer (BROKER) is excluded while DEALER_ENABLED is false.
 */
export function resolveProfileSwitchRoles(
  me: Pick<MeOut, 'available_roles' | 'capabilities'> | null | undefined,
  fallbackRoles: readonly BackendRole[],
): BackendRole[] {
  const caps = me?.capabilities as
    | { owner?: boolean; dealer?: boolean; buyer?: boolean; switchable_roles?: string[] }
    | null
    | undefined;
  if (Array.isArray(caps?.switchable_roles)) {
    const normalized = normalizeRoles(caps.switchable_roles);
    return DEALER_ENABLED ? normalized : normalized.filter((r) => r !== 'BROKER');
  }
  if (me) {
    const out = normalizeRoles(me.available_roles);
    if (caps?.buyer === true && !out.includes('BUYER')) out.unshift('BUYER');
    if (caps?.owner === true && !out.includes('OWNER')) out.push('OWNER');
    if (DEALER_ENABLED && caps?.dealer === true && !out.includes('BROKER')) out.push('BROKER');
    return DEALER_ENABLED ? out : out.filter((r) => r !== 'BROKER');
  }
  return DEALER_ENABLED ? [...fallbackRoles] : fallbackRoles.filter((r) => r !== 'BROKER');
}
