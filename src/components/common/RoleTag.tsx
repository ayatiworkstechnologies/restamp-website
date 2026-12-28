import type { BackendRole } from '@/lib/api/session';
import { roleLabel } from '@/lib/api/auth';

/** Solid role tag: Buyer green, Owner blue. */
const TONE: Record<BackendRole, string> = {
  BUYER: 'bg-[#3db068] uppercase',
  OWNER: 'bg-[#3970db]',
  BROKER: 'bg-slate-600',
};

export default function RoleTag({ role, className = '' }: { role: BackendRole; className?: string }) {
  return (
    <span
      data-testid={`role-tag-${role.toLowerCase()}`}
      className={`inline-flex h-5 shrink-0 items-center rounded-md px-2 text-[11px] font-bold leading-none text-white ${TONE[role]} ${className}`}
    >
      {roleLabel(role)}
    </span>
  );
}
