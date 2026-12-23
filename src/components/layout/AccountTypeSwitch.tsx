"use client";

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { errorMessage } from '@/lib/api/client';
import { fetchMe } from '@/lib/api/auth';
import { type BackendRole, useSession } from '@/lib/api/session';
import { DEALER_ENABLED } from '@/lib/features';
import { resolveProfileSwitchRoles, RoleSwitchError, switchWorkspaceRole } from '@/lib/roleSwitch';
import { toast } from '@/lib/notify';

const ORDER: BackendRole[] = DEALER_ENABLED ? ['BUYER', 'OWNER', 'BROKER'] : ['BUYER', 'OWNER'];

/**
 * "Change account type" logic (no popup): the account types this account can
 * switch to, and a switchTo() that changes the type straight away and opens
 * that account type's page. Customer-facing switching is Buyer ↔ Owner only
 * while DEALER_ENABLED is false.
 */
export function useAccountTypeSwitch() {
  const router = useRouter();
  const { session } = useSession();
  const [busy, setBusy] = useState<BackendRole | null>(null);
  const busyRef = useRef(false);
  // Switchable account types from GET /auth/me (capabilities); null until loaded.
  const [meRoles, setMeRoles] = useState<BackendRole[] | null>(null);

  const userId = session?.userId ?? null;
  const current = session?.role ?? null;
  const sessionRoles = session?.availableRoles ?? [];

  useEffect(() => {
    if (!userId) {
      setMeRoles(null);
      return;
    }
    let cancelled = false;
    fetchMe()
      .then((me) => {
        if (!cancelled) setMeRoles(resolveProfileSwitchRoles(me, []));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [userId, current]);

  const roles = meRoles ?? resolveProfileSwitchRoles(null, sessionRoles);
  /** Account types the user can switch to (excludes the one in use now). */
  const others = ORDER.filter((r) => roles.includes(r) && r !== current);

  const switchTo = async (target: BackendRole, onSwitched?: () => void) => {
    if (busyRef.current || busy || !current || target === current) return;
    if (target === 'BROKER' && !DEALER_ENABLED) return;
    busyRef.current = true;
    setBusy(target);
    try {
      const { destination } = await switchWorkspaceRole(target, roles, current);
      onSwitched?.();
      router.push(destination);
    } catch (e) {
      toast.error(e instanceof RoleSwitchError ? e.message : errorMessage(e, 'Could not switch account type right now.'));
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  };

  return { current, others, busy, switchTo };
}
