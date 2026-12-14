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
import { asRole, markFirstLoginComplete, normalizeRoles, selectRoleAndConfirm, type MeOut } from '@/lib/api/auth';
import { getMySubscriptions } from '@/lib/api/subscriptions';
import type { BackendRole } from '@/lib/api/session';

export const ROLE_HOME: Record<BackendRole, string> = {
  BUYER: '/',
  OWNER: '/owner/dashboard',
  BROKER: '/dealer/dashboard',
};

export const ROLE_PLAN_PAGE: Record<'OWNER' | 'BROKER', string> = {
  OWNER: '/owner/payment',
  BROKER: '/dealer/payment',
};

export class RoleSwitchError extends Error {}

/** Whether the backend reports an active plan for the Owner/Dealer workspace. */
export async function hasActiveWorkspacePlan(role: 'OWNER' | 'BROKER'): Promise<boolean> {
  if (role === 'OWNER') {
    const mine = await getMySubscriptions();
    return !!mine.subscriptions?.OWNER?.subscription;
  }
  const plan = await apiGet<{ has_plan?: boolean }>('/broker/plan');
  return plan?.has_plan === true;
}

/** Where a confirmed role should land: its dashboard, or its plan purchase page. */
export async function resolveWorkspaceDestination(role: BackendRole): Promise<string> {
  if (role === 'BUYER') return ROLE_HOME.BUYER;
  return (await hasActiveWorkspacePlan(role)) ? ROLE_HOME[role] : ROLE_PLAN_PAGE[role];
}

/**
 * Confirm `role` on the backend (`POST /users/me/role` + `GET /auth/me`),
 * resolve the live-plan destination (dashboard if active plan, plan page if
 * unpaid/lapsed, `/` for Buyer), and record first-login payment-prompt
 * tracking only when the plan page is shown for the first time.
 */
export async function activateRoleAndResolveDestination(
  role: BackendRole,
  availableRoles: readonly BackendRole[],
): Promise<{ me: MeOut; destination: string }> {
  if (role !== 'BUYER' && !availableRoles.includes(role)) {
    throw new RoleSwitchError('This role is not available for your account.');
  }
  const me = await selectRoleAndConfirm(role);
  const caps = me.capabilities as { owner?: boolean; dealer?: boolean; switchable_roles?: string[] } | null | undefined;
  const confirmedAllowed =
    role === 'BUYER' ||
    normalizeRoles(me.available_roles).includes(role) ||
    normalizeRoles(caps?.switchable_roles).includes(role) ||
    (role === 'OWNER' && caps?.owner === true) ||
    (role === 'BROKER' && caps?.dealer === true);
  if (!confirmedAllowed || asRole(me.role) !== role) {
    throw new RoleSwitchError('This role is not available for your account.');
  }
  const destination = await resolveWorkspaceDestination(role);
  if (role !== 'BUYER' && destination === ROLE_PLAN_PAGE[role]) {
    const seen = role === 'OWNER' ? me.owner_payment_prompt_seen_at : me.dealer_payment_prompt_seen_at;
    if (!seen) return { me: await markFirstLoginComplete(role), destination };
  }
  return { me, destination };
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
