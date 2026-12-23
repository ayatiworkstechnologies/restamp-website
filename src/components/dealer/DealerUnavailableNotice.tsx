'use client';

import Link from 'next/link';
import { ShieldAlert, Home, UserRound } from 'lucide-react';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { DEALER_UNAVAILABLE_MESSAGE } from '@/lib/features';

type Props = {
  /** Render inside an existing page shell without duplicating Header/Footer. */
  embedded?: boolean;
};

export default function DealerUnavailableNotice({ embedded = false }: Props) {
  const card = (
    <div
      data-testid="dealer-unavailable-notice"
      className="mx-auto max-w-lg w-full rounded-3xl border border-amber-200 bg-white p-8 text-center shadow-sm space-y-4"
    >
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-50 text-amber-600">
        <ShieldAlert size={26} />
      </div>
      <h1 className="text-xl font-extrabold text-slate-900">Dealer Services Unavailable</h1>
      <p className="text-sm leading-relaxed text-slate-600">{DEALER_UNAVAILABLE_MESSAGE}</p>
      <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-xl bg-[#087ed9] px-5 h-11 text-xs font-bold text-white hover:bg-[#0070c9] transition"
        >
          <Home size={15} />
          Back to Home
        </Link>
        <Link
          href="/profile"
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 h-11 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
        >
          <UserRound size={15} />
          My Profile
        </Link>
      </div>
    </div>
  );

  if (embedded) return card;

  return (
    <>
      <Header />
      <main className="min-h-[70vh] bg-slate-50 py-16 px-4 flex items-center justify-center">
        {card}
      </main>
      <Footer />
    </>
  );
}
