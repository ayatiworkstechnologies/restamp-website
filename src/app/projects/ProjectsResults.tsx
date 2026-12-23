'use client';

import Link from 'next/link';
import { Building2 } from 'lucide-react';
import FindPropertyLink from '@/components/common/FindPropertyLink';
import { OWNER_ADD_PROPERTY_HREF } from '@/lib/listPropertyNav';

const primaryAction =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#087ed9] px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087ed9]';

const secondaryAction =
  'inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087ed9]';

export default function ProjectsResults({ locality }: { locality?: string; page?: number }) {
  return (
    <section
      className="mt-7 flex min-h-64 flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-5 py-12 text-center shadow-xs sm:mt-9 sm:py-16"
      data-testid="projects-empty-state"
    >
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-50 text-[#087ed9]">
        <Building2 size={24} />
      </div>
      <div role="status" className="max-w-lg">
        <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
          {locality
            ? `No developer projects available in ${locality} right now`
            : 'No developer projects available right now'}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Verified developer projects are coming soon and will appear here once approved project inventory is available. In the meantime, browse verified properties across India.
        </p>
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <FindPropertyLink
          label="Explore Properties"
          showIcon={false}
          unstyled
          className={primaryAction}
          data-testid="projects-explore-properties-btn"
        />
        <Link href={OWNER_ADD_PROPERTY_HREF} className={secondaryAction}>
          Post Your Property
        </Link>
      </div>
    </section>
  );
}
