import type { AgentLocationGroup } from './agentLocations';

export function normalizePreselectPin(raw: string | null | undefined): string {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.length === 6 ? digits : '';
}

function isGroupSelectable(g: AgentLocationGroup): boolean {
  if (g.selectable === false) return false;
  if (g.is_active_subscription === true) return false;
  if (String(g.subscription_status || '').toUpperCase() === 'ACTIVE') return false;
  return true;
}

/**
 * Return selectable PIN-group IDs matching `rawPincode`.
 * Returns [] when `rawPincode` is missing, malformed, or not found among selectable groups.
 */
export function findMatchingPinGroupIds(
  groups: readonly AgentLocationGroup[],
  rawPincode: string | null | undefined,
): number[] {
  const target = normalizePreselectPin(rawPincode);
  if (!target) return [];
  return groups
    .filter(
      (g) =>
        isGroupSelectable(g) &&
        g.id != null &&
        normalizePreselectPin(g.pincode) === target,
    )
    .map((g) => g.id as number);
}
