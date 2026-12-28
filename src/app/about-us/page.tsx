import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import ListPropertyLink from '@/components/common/ListPropertyLink';
import FindPropertyLink from '@/components/common/FindPropertyLink';
import { Home, ShieldCheck, Search } from 'lucide-react';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { LEGAL } from '@/lib/legal-entity';

export const metadata: Metadata = {
  title: 'About Us | Restamp',
  description: 'RESTAMP provides property information, property listing and lead-generation services across India.',
};

const values = [
  { icon: Search, title: 'Easy discovery', text: 'Search verified homes, plots and commercial spaces to buy or rent, with clear prices and details.' },
  { icon: Home, title: 'Built for Owners', text: 'List your property in minutes and get enquiries and visit requests directly from serious buyers.' },
  { icon: ShieldCheck, title: 'Trust and safety', text: 'OTP-verified accounts, listing review and secure payments for platform services keep the marketplace reliable.' },
];

export default function AboutUsPage() {
  return (
    <>
      <Header />
      <main className="bg-slate-50">
        <section className="relative isolate flex min-h-[380px] items-end overflow-hidden bg-[#06294a] sm:min-h-[460px] sm:items-center">
          <Image
            src="/images/hero-bg.jpg"
            alt=""
            fill
            priority
            sizes="100vw"
            className="-z-20 object-cover object-[70%_50%]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-gradient-to-t from-[#06294a] via-[#06294a]/80 to-[#06294a]/20 sm:bg-gradient-to-r sm:via-[#06294a]/75 sm:to-transparent"
          />
          <div className="container-site w-full py-10 sm:py-16">
            <p className="text-sm font-semibold text-sky-200">About us</p>
            <h1 className="mt-2 max-w-xl text-[32px] font-extrabold leading-[1.12] tracking-[-0.03em] text-white sm:text-5xl">
              Making property simple for everyone
            </h1>
            <p className="mt-4 max-w-xl leading-relaxed text-white/90">
              RESTAMP is a real estate marketplace that connects property Owners and Buyers through our website and mobile app.
              We help people find the right property, and help owners reach the right buyers, with less hassle.
            </p>
          </div>
        </section>

        <section className="border-b border-slate-100 bg-white">
          <div className="container-site py-8 sm:py-10">
            <p className="max-w-3xl leading-relaxed text-slate-600">
              Our platform provides property information, property listing and lead-generation services. We help users discover properties and connect with relevant property owners and advertisers. We do not directly engage in buying, selling, renting or leasing properties.
            </p>
          </div>
        </section>

        <section className="container-site py-10 sm:py-14">
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {values.map(({ icon: Icon, title, text }) => (
              <div key={title} className="rounded-2xl border border-slate-100 bg-white p-6">
                <Icon className="h-6 w-6 text-[#087ed9]" aria-hidden />
                <h2 className="mt-4 font-semibold text-slate-900">{title}</h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">{text}</p>
              </div>
            ))}
          </div>

          <div className="mt-10 rounded-2xl border border-slate-100 bg-white p-6 sm:p-10 text-[15px] leading-7 text-slate-600">
            <h2 className="text-lg font-semibold text-slate-900">Our mission</h2>
            <p className="mt-2">
              To bring transparency and speed to property discovery in India, so every enquiry starts with accurate information and a
              direct connection between users and property owners or advertisers.
            </p>
            <h2 className="mt-6 text-lg font-semibold text-slate-900">Company</h2>
            <p className="mt-2">
              {LEGAL.legalName}, {LEGAL.address}. Email{' '}
              <a className="text-[#087ed9]" href={`mailto:${LEGAL.supportEmail}`}>{LEGAL.supportEmail}</a> or visit our{' '}
              <Link className="text-[#087ed9]" href="/contact-us">Contact page</Link>.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <FindPropertyLink />
              <ListPropertyLink className="rounded-full border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700">List Your Property</ListPropertyLink>
              <Link href="/pricing" className="rounded-full border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700">See plans &amp; pricing</Link>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
