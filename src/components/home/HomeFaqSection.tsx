import Link from 'next/link';
import { ArrowRight, ChevronDown } from 'lucide-react';

// Homepage FAQ (Buyer & Owner focused). Keep in sync with Help Center (/help).
const FAQS: { q: string; a: string }[] = [
  {
    q: 'What does Restamp do?',
    a: 'Restamp provides property information, property listing and lead-generation services. We help buyers discover properties across India and connect directly with property owners. We do not directly buy, sell, rent or lease properties.',
  },
  {
    q: 'How do I contact a property owner?',
    a: 'Open any property and use "Contact" or "Send enquiry". The owner receives your request and can call you back. Log in first so your enquiry is saved under My Activity.',
  },
  {
    q: 'Are listings verified?',
    a: 'Listings marked "Verified" have been checked by our team. Always visit the property and verify documents yourself before paying any money.',
  },
  {
    q: 'How do I post my property?',
    a: 'Choose "List Your Property", log in with your mobile number or email, pick a plan and follow the step-by-step form. Your listing goes live after a quick review.',
  },
  {
    q: 'What does Posted by Owner vs Posted by Mediator mean?',
    a: 'Every listing shows whether it was posted directly by the property owner or by a mediator on the owner’s behalf, so buyers always have clear transparency before enquiring.',
  },
  {
    q: 'How do I save a property?',
    a: 'Tap the heart icon on a property card. Your saved homes appear under Saved Homes in your account.',
  },
];

const faqJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: FAQS.map((f) => ({
    '@type': 'Question',
    name: f.q,
    acceptedAnswer: { '@type': 'Answer', text: f.a },
  })),
};

export default function HomeFaqSection() {
  return (
    <section id="faq" className="container-site pb-20">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-14">
        <div>
          <p className="eyebrow">FAQs</p>
          <h2 className="section-title mt-2">Frequently asked questions</h2>
          <p className="mt-3 text-sm text-slate-500 sm:text-base">
            Quick answers about finding, listing and contacting owners on Restamp.
          </p>
          <Link
            href="/help"
            className="group mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#087ed9] hover:text-[#0670c2]"
          >
            Visit the Help Center
            <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" />
          </Link>
        </div>

        <div className="divide-y divide-slate-100 rounded-2xl border border-slate-100 bg-white px-5 sm:px-7">
          {FAQS.map((f) => (
            <details key={f.q} className="group py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-slate-800 hover:text-[#087ed9] sm:text-[15px] [&::-webkit-details-marker]:hidden">
                {f.q}
                <ChevronDown size={17} className="shrink-0 text-slate-400 transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-2 text-sm leading-6 text-slate-600">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
