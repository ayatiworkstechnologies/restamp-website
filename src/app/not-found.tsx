import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Building2, Headset, Home, KeyRound, MapPinOff, PlusCircle, Search } from 'lucide-react';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import ListPropertyLink from '@/components/common/ListPropertyLink';
import { OWNER_ADD_PROPERTY_HREF } from '@/lib/listPropertyNav';

export const metadata: Metadata = {
  title: 'Page not found | Restamp',
  robots: { index: false },
};

const quickLinks = [
  { href: '/buy', label: 'Buy a home', sub: 'Flats, villas and plots for sale', icon: Home },
  { href: '/rent', label: 'Rent a home', sub: 'Homes to rent across India', icon: KeyRound },
  { href: '/projects', label: 'New projects', sub: 'Fresh launches from builders', icon: Building2 },
  { href: OWNER_ADD_PROPERTY_HREF, label: 'List your property', sub: 'Owners: post your property', icon: PlusCircle },
];

export default function NotFound() {
  return (
    <>
      <Header />
      <main className="bg-white">
        <section className="container-site flex flex-col items-center py-16 text-center sm:py-24">
          {/* Illustration: faint 404 behind a map pin that is "off the map" */}
          <div className="relative flex h-40 w-full max-w-md items-center justify-center sm:h-48" aria-hidden="true">
            <span className="select-none text-[120px] font-extrabold leading-none tracking-tighter text-sky-100 sm:text-[160px]">
              404
            </span>
            <span className="absolute flex h-20 w-20 items-center justify-center rounded-3xl bg-[#087ed9] text-white shadow-xl shadow-[#087ed9]/25 sm:h-24 sm:w-24">
              <MapPinOff size={40} strokeWidth={1.8} />
            </span>
          </div>

          <p className="eyebrow mt-6">Error 404</p>
          <h1 className="section-title mt-2 max-w-xl">This address isn&apos;t on our map</h1>
          <p className="mt-3 max-w-md text-sm leading-6 text-slate-500 sm:text-base">
            The page may have moved, or the link may be broken. Let&apos;s get you back to finding the right place.
          </p>

          <div className="mt-8 flex w-full flex-col items-center justify-center gap-3 sm:w-auto sm:flex-row">
            <Link
              href="/"
              className="group inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#087ed9] px-6 py-3 text-sm font-bold text-white shadow-md shadow-[#087ed9]/25 transition hover:bg-[#0670c2] sm:w-auto"
            >
              Back to home
              <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
            </Link>
            <Link
              href="/buy"
              className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-slate-200 px-6 py-3 text-sm font-bold text-slate-700 transition hover:border-[#087ed9] hover:text-[#087ed9] sm:w-auto"
            >
              <Search size={16} />
              Search properties
            </Link>
          </div>
        </section>

        {/* Quick links */}
        <section className="container-site pb-16 sm:pb-20">
          <p className="mb-4 text-center text-xs font-semibold uppercase tracking-wider text-slate-400">
            Or jump straight to
          </p>
          <div className="mx-auto grid max-w-4xl grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {quickLinks.map(({ href, label, sub, icon: Icon }) => {
              const cardClass =
                'group flex items-center gap-3 rounded-2xl border border-slate-100 bg-white p-4 text-left transition hover:-translate-y-0.5 hover:border-sky-200 hover:shadow-lg hover:shadow-sky-500/10';
              const inner = (
                <>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-[#087ed9] transition group-hover:bg-[#087ed9] group-hover:text-white">
                    <Icon size={19} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-slate-900 group-hover:text-[#087ed9]">{label}</span>
                    <span className="block text-xs leading-snug text-slate-500">{sub}</span>
                  </span>
                </>
              );
              return href === OWNER_ADD_PROPERTY_HREF ? (
                <ListPropertyLink key={href} className={cardClass}>
                  {inner}
                </ListPropertyLink>
              ) : (
                <Link key={href} href={href} className={cardClass}>
                  {inner}
                </Link>
              );
            })}
          </div>

          <p className="mt-8 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Headset size={16} className="text-slate-400" />
            Still lost?
            <Link href="/help" className="font-semibold text-[#087ed9] hover:underline underline-offset-4">
              Visit the Help Center
            </Link>
          </p>
        </section>
      </main>
      <Footer />
    </>
  );
}
