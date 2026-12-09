"use client";

import { AdminShell } from "@/components/dashboard/admin-shell";
import { AgentLocationsPanel } from "@/components/dashboard/agent-locations-panel";
import { useActor } from "@/components/subscriptions/ui";

/**
 * Admin locations: Location Master (import, verify, reject and publish
 * locality/PIN records powering the 112 Dealer PIN-code groups).
 */
export default function LocationsPage() {
  const { canManage } = useActor();
  return (
    <AdminShell section="Management" title="Locations">
      <AgentLocationsPanel canManage={canManage} />
    </AdminShell>
  );
}
