'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  Check,
  ChevronDown,
  Headset,
  Home,
  Loader2,
  type LucideIcon,
  Minus,
  RefreshCw,
  Search,
} from 'lucide-react';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { useSession } from '@/lib/api/session';
import { errorMessage } from '@/lib/api/client';
import { DEALER_ENABLED } from '@/lib/features';
import {
  getBrokerPricing,
  getMySubscriptions,
  listPublicPlans,
  type BrokerPinPricingItem,
  type PublicPlan,
} from '@/lib/api/subscriptions';

/**
 * Public pricing page. Plans are the business's published price list
 * (Buyer, Owner / Seller and Dealer). Prices are in rupees and are final (tax included).
 * Colours come from the existing RESTAMP palette: brand blue #087ed9, sky tints and the
 * navy #0b1622 used on the login screen.
 */

type Tab = 'buyer' | 'owner' | 'dealer';

const ALL_TABS: { id: Tab; label: string; cta: string; icon: LucideIcon; blurb: string }[] = [
  { id: 'buyer', label: 'Buyer', cta: '/plans', icon: Search, blurb: 'Contact property owners directly' },
  { id: 'owner', label: 'Owner', cta: '/login', icon: Home, blurb: 'List your property and get buyer leads' },
  { id: 'dealer', label: 'Dealer', cta: '/login', icon: Briefcase, blurb: 'Work owner listings in your pincodes' },
];
const TABS = DEALER_ENABLED ? ALL_TABS : ALL_TABS.filter((t) => t.id !== 'dealer');

const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

type BuyerPricingCard = {
  code: string;
  name: string;
  leads: string;
  price: number;
  validity: string;
  recommended?: boolean;
};

type OwnerPricingCard = {
  code: string;
  name: string;
  price: number;
  offer: number;
  validity: string;
  posts: string;
  rm: boolean;
  social: boolean;
  recommended?: boolean;
};

type DealerPricingCard = {
  durationDays: number;
  name: string;
  price: number;
  validity: string;
  recommended?: boolean;
};

function mapBuyerPlan(p: PublicPlan): BuyerPricingCard {
  const leads =
    p.lead_limit == null || p.lead_limit < 0
      ? 'Unlimited leads'
      : p.description?.trim() || `${p.lead_limit} leads`;
  const validity = p.duration_days ? `${p.duration_days} days` : 'No expiry';
  return {
    code: p.code,
    name: p.name,
    leads,
    price: Math.round(p.price_paise / 100),
    validity,
    recommended: p.recommended,
  };
}

function mapOwnerPlan(p: PublicPlan): OwnerPricingCard {
  const offer = Math.round(p.price_paise / 100);
  const price = p.mrp_paise != null ? Math.round(p.mrp_paise / 100) : offer;
  const posts =
    p.listing_limit == null || p.listing_limit < 0 ? 'Unlimited' : String(p.listing_limit);
  const features = p.features || [];
  return {
    code: p.code,
    name: p.name,
    price,
    offer,
    validity: p.duration_days ? `${p.duration_days} days` : offer === 0 ? 'No expiry' : 'Until deal closed',
    posts,
    rm: features.some((f) => /relationship manager/i.test(f)),
    social: features.some((f) => /social media/i.test(f)),
    recommended: p.recommended,
  };
}

function mapDealerPlan(item: BrokerPinPricingItem): DealerPricingCard {
  return {
    durationDays: item.duration_days,
    name: `${item.duration_days}-day access`,
    price: Math.round(item.price_per_pin_paise / 100),
    validity: `${item.duration_days} days`,
    recommended: item.duration_days === 60,
  };
}

/* ---------- Plan card pieces ---------- */

// Plan cards: white, large radius; the recommended plan gets a soft tinted background,
// a gradient name, a "Most popular" pill and a dark CTA.
const card = (rec?: boolean) =>
  `relative flex flex-col rounded-[2rem] p-7 sm:p-8 transition duration-200 ${
    rec
      ? 'border-2 border-[#087ed9] bg-gradient-to-b from-sky-50 to-white shadow-2xl shadow-sky-900/10'
      : 'border border-slate-100 bg-white shadow-[0_2px_20px_rgba(15,23,42,0.06)] hover:-translate-y-1 hover:shadow-xl hover:shadow-slate-200/70'
  }`;

const Badge = () => (
  <span className="inline-flex shrink-0 items-center rounded-[100px] bg-[#087ed9] px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-white">
    Most popular
  </span>
);

const PlanName = ({ rec, children }: { rec?: boolean; children: React.ReactNode }) => (
  <div className="flex flex-wrap items-center justify-between gap-3">
    <h2
      className={`text-xl font-bold tracking-tight ${
        rec ? 'text-[#087ed9]' : 'text-slate-900'
      }`}
    >
      {children}
    </h2>
    {rec && <Badge />}
  </div>
);

// Big price with the unit / validity in small text beside it.
const Price = ({ children, unit, validity }: { rec?: boolean; children: React.ReactNode; unit?: string; validity?: string }) => (
  <div className="mt-6 flex items-end gap-3">
    <span className="text-5xl font-extrabold leading-none tracking-tight text-slate-900">{children}</span>
    <span className="pb-0.5 text-xs leading-snug">
      {unit && <span className="block font-semibold text-slate-800">{unit}</span>}
      {validity && <span className="block text-slate-400">valid for {validity}</span>}
    </span>
  </div>
);

const Feature = ({ on, rec, children }: { on: boolean; rec?: boolean; children: React.ReactNode }) => (
  <li className={`flex gap-3 ${on ? (rec ? 'text-slate-800' : 'text-slate-600') : 'text-slate-300 line-through decoration-slate-200'}`}>
    {on ? (
      <Check className={`mt-0.5 h-4 w-4 shrink-0 text-[#087ed9]`} strokeWidth={2.5} />
    ) : (
      <Minus className="mt-0.5 h-4 w-4 shrink-0" />
    )}
    {children}
  </li>
);

const Cta = ({ href, rec, active }: { href: string; rec?: boolean; active?: boolean }) =>
  active ? (
    <span
      aria-disabled="true"
      className="mt-6 inline-flex items-center justify-center gap-2 rounded-[100px] bg-slate-200 py-3.5 text-sm font-bold text-slate-500 cursor-default"
    >
      <Check size={16} /> Active
    </span>
  ) : (
    <Link
      href={href}
      className={`mt-6 inline-flex items-center justify-center gap-2 rounded-[100px] py-3.5 text-sm font-bold transition ${
        rec ? 'bg-[#087ed9] text-white shadow-lg shadow-sky-600/25 hover:bg-[#0070c9]' : 'border border-sky-200 bg-sky-50 text-[#087ed9] hover:border-[#087ed9] hover:bg-[#087ed9] hover:text-white'
      }`}
    >
      Get started <ArrowRight size={16} />
    </Link>
  );

const featureList = () => 'mt-8 flex-1 space-y-4 border-t border-slate-100 pt-6 text-sm';

const CardFooter = () => (
  <p className="mt-6 border-t border-slate-100 pt-5 text-sm text-slate-400">
    Need a custom plan?{' '}
    <Link href="/contact" className="font-semibold text-[#087ed9] hover:underline">
      Explore options &rarr;
    </Link>
  </p>
);

/* ---------- Extra sections (follow the selected tab) ---------- */

const STEPS: Record<Tab, { title: string; text: string }[]> = {
  buyer: [
    {
      title: 'Log in with your email',
      text: 'Sign in with a one-time password (OTP) sent to your email address and add your mobile number if prompted.',
    },
    { title: 'Pick a buyer plan', text: 'Start free, or choose a plan with more leads and a longer validity.' },
    { title: 'Contact owners directly', text: 'Reach property owners in your plan’s lead limit.' },
  ],
  owner: [
    {
      title: 'Log in with your email',
      text: 'Sign in with an email OTP, complete your mobile number where required, and choose Owner.',
    },
    { title: 'Pick an owner plan', text: 'Choose how many properties you want to post and for how long.' },
    { title: 'Post and manage listings', text: 'Add properties and track buyer leads from your Owner Dashboard.' },
  ],
  dealer: [
    {
      title: 'Log in with your email',
      text: 'Sign in with an email OTP, complete your mobile number where required, and choose Dealer.',
    },
    { title: 'Choose your pincodes', text: 'Pick the localities you work in and a 30- or 60-day plan.' },
    { title: 'Work your Sales Hub', text: 'See owner properties and buyer leads in your pincodes from the Dealer Console.' },
  ],
};

const FAQS: { q: string; a: React.ReactNode }[] = [
  {
    q: 'What does my payment cover?',
    a: 'Payments cover Restamp platform services such as listing, visibility and lead access. They are not for any property transaction.',
  },
  { q: 'When does my plan start?', a: 'Your plan starts as soon as it is activated and runs for the validity shown on the plan.' },
  {
    q: 'Can I upgrade my plan?',
    a: DEALER_ENABLED
      ? 'Yes. Owners can pick a higher plan from Plan & Payments in the Owner Dashboard; dealers can add pincodes with Upgrade Locations in the Dealer Console.'
      : 'Yes. Owners can pick a higher plan from Plan & Payments in the Owner Dashboard.',
  },
  { q: 'What happens when my plan expires?', a: 'Paid features stop at the end of the validity. Choose a new plan to continue.' },
  {
    q: 'Can I get a refund?',
    a: (
      <>
        Refunds follow our{' '}
        <Link href="/refund-policy" className="font-semibold text-[#087ed9] hover:underline">
          Refund &amp; Cancellation Policy
        </Link>
        .
      </>
    ),
  },
];

function HowItWorks({ tab }: { tab: Tab }) {
  return (
    <section className="container-site pb-12 sm:pb-16">
      <div className="text-center">
        <p className="eyebrow text-[#087ed9]!">How it works</p>
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Get started in three steps</h2>
      </div>
      <ol className="relative mt-8 grid gap-5 sm:grid-cols-3">
        {/* Connecting line behind the step numbers (desktop) */}
        <span aria-hidden className="absolute left-[16%] right-[16%] top-7 hidden h-0.5 bg-gradient-to-r from-sky-200 via-[#087ed9]/40 to-sky-200 sm:block" />
        {STEPS[tab].map((step, i) => (
          <li key={step.title} className="relative rounded-3xl border border-sky-100 bg-white p-6 text-center shadow-sm">
            <span className="mx-auto -mt-1 flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-[#087ed9] to-[#0369a1] text-lg font-bold text-white shadow-md shadow-sky-900/20 ring-4 ring-white">
              {i + 1}
            </span>
            <h3 className="mt-4 font-semibold text-slate-900">{step.title}</h3>
            <p className="mt-1 text-sm text-slate-600">{step.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

const Yes = () => (
  <span className="mx-auto flex h-6 w-6 items-center justify-center rounded-full bg-emerald-50 text-emerald-600" aria-label="Included">
    <Check className="h-3.5 w-3.5" strokeWidth={3} />
  </span>
);
const No = () => <Minus className="mx-auto h-4 w-4 text-slate-300" aria-label="Not included" />;

function ComparePlans({
  tab,
  buyerPlans,
  ownerPlans,
  dealerPlans,
  loading,
  error,
}: {
  tab: Tab;
  buyerPlans: BuyerPricingCard[];
  ownerPlans: OwnerPricingCard[];
  dealerPlans: DealerPricingCard[];
  loading: boolean;
  error: string;
}) {
  if (loading || error) return null;
  let head: string[];
  let rows: { rec?: boolean; cells: React.ReactNode[] }[];
  if (tab === 'buyer') {
    head = ['Plan', 'Price', 'Validity', 'Leads'];
    rows = buyerPlans.map((p) => ({ rec: p.recommended, cells: [p.name, p.price === 0 ? 'Free' : inr(p.price), p.validity, p.leads] }));
  } else if (tab === 'owner') {
    head = ['Plan', 'Price', 'Validity', 'Property posts', 'Relationship manager', 'Social media promotion'];
    rows = ownerPlans.map((p) => ({
      rec: p.recommended,
      cells: [p.name, p.offer === 0 ? 'Free' : inr(p.offer), p.validity, p.posts, p.rm ? <Yes /> : <No />, p.social ? <Yes /> : <No />],
    }));
  } else {
    head = ['Plan', 'Price per pincode', 'Validity', 'Sales Hub access', 'Buyer leads'];
    rows = dealerPlans.map((p) => ({ rec: p.recommended, cells: [p.name, inr(p.price), p.validity, <Yes />, <Yes />] }));
  }
  if (rows.length === 0) return null;
  return (
    <section className="container-site pb-12 sm:pb-16">
      <div className="text-center">
        <p className="eyebrow text-[#087ed9]!">Compare plans</p>
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Find the right fit</h2>
      </div>
      <div className="mt-8 overflow-x-auto rounded-3xl border border-sky-100 bg-white shadow-sm">
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr className="bg-gradient-to-r from-[#087ed9] to-[#0369a1] text-left text-xs font-semibold uppercase tracking-wider text-white">
              {head.map((h, i) => (
                <th key={h} scope="col" className={`px-5 py-4 ${i > 2 ? 'text-center' : ''}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, ri) => (
              <tr key={ri} className={`border-b border-slate-100 last:border-0 ${r.rec ? 'bg-sky-50/80' : 'even:bg-slate-50/50'}`}>
                {r.cells.map((c, ci) => (
                  <td
                    key={ci}
                    className={`px-5 py-3.5 ${ci === 0 ? 'font-semibold text-slate-900' : 'text-slate-600'} ${ci > 2 ? 'text-center' : ''}`}
                  >
                    {ci === 0 && r.rec ? (
                      <span className="inline-flex items-center gap-2">
                        {c}
                        <span className="rounded-full bg-[#087ed9] px-2 py-0.5 text-[10px] font-semibold text-white">Popular</span>
                      </span>
                    ) : (
                      c
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Faqs() {
  return (
    <section className="container-site pb-12 sm:pb-16">
      <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
        <div className="relative overflow-hidden rounded-3xl bg-[#0b1622] p-7 text-white">
          <span aria-hidden className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-[#087ed9]/40 blur-3xl" />
          <span aria-hidden className="absolute -bottom-12 -left-8 h-36 w-36 rounded-full bg-sky-400/20 blur-3xl" />
          <div className="relative">
            <p className="eyebrow text-sky-300!">FAQs</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight">Questions about plans</h2>
            <p className="mt-2 text-sm text-slate-300">Can’t find what you need? Our team can help you pick a plan.</p>
            <Link
              href="/contact"
              className="mt-6 inline-flex items-center gap-2 rounded-[100px] bg-white px-5 py-2.5 text-sm font-semibold text-[#087ed9] hover:bg-sky-50"
            >
              <Headset size={16} /> Contact us
            </Link>
          </div>
        </div>
        <div className="divide-y divide-slate-100 overflow-hidden rounded-3xl border border-sky-100 bg-white shadow-sm">
          {FAQS.map((f) => (
            <details key={f.q} className="group px-6 py-4 open:bg-sky-50/60">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-slate-900 group-open:text-[#087ed9] [&::-webkit-details-marker]:hidden">
                {f.q}
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sky-50 text-[#087ed9] transition group-open:rotate-180 group-open:bg-[#087ed9] group-open:text-white">
                  <ChevronDown size={16} />
                </span>
              </summary>
              <p className="mt-2 pr-10 text-sm text-slate-600">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function FinalCta({ signedIn }: { signedIn: boolean }) {
  return (
    <section className="container-site pb-14 sm:pb-20">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#087ed9] to-[#0369a1] px-6 py-10 text-center text-white sm:px-12 sm:py-14">
        <span aria-hidden className="absolute -left-16 -top-16 h-56 w-56 rounded-full bg-white/10" />
        <span aria-hidden className="absolute -bottom-20 -right-10 h-64 w-64 rounded-full bg-white/10" />
        <div className="relative">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Ready to get started?</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-sky-100 sm:text-base">
            {DEALER_ENABLED
              ? 'Log in with your email address, choose Buyer, Owner or Dealer, and pick the plan that fits you.'
              : 'Log in with your email address, choose Buyer or Owner, and pick the plan that fits you.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href={signedIn ? '/login?mode=select-role' : '/login'}
              className="inline-flex items-center gap-2 rounded-[100px] bg-white px-6 py-3 text-sm font-semibold text-[#087ed9] hover:bg-sky-50"
            >
              {signedIn ? 'Choose Workspace' : 'Login / Register'} <ArrowRight size={16} />
            </Link>
            <Link
              href="/contact"
              className="inline-flex items-center gap-2 rounded-[100px] border border-white/40 px-6 py-3 text-sm font-semibold text-white hover:bg-white/10"
            >
              Talk to us
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function PricingPage() {
  const { session } = useSession();
  const [tab, setTab] = useState<Tab>('buyer');
  const [buyerPlans, setBuyerPlans] = useState<BuyerPricingCard[]>([]);
  const [ownerPlans, setOwnerPlans] = useState<OwnerPricingCard[]>([]);
  const [dealerPlans, setDealerPlans] = useState<DealerPricingCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [activeBuyerCode, setActiveBuyerCode] = useState<string | null>(null);
  const [activeOwnerCode, setActiveOwnerCode] = useState<string | null>(null);

  useEffect(() => {
    if (!session) {
      setActiveBuyerCode(null);
      setActiveOwnerCode(null);
      return;
    }
    getMySubscriptions()
      .then((res) => {
        const bSub = res.subscriptions?.BUYER?.subscription;
        const bUsage = res.subscriptions?.BUYER?.usage as Record<string, unknown> | undefined;
        setActiveBuyerCode(bSub?.plan?.code || (typeof bUsage?.plan_code === 'string' ? bUsage.plan_code : null));
        setActiveOwnerCode(res.subscriptions?.OWNER?.subscription?.plan?.code ?? null);
      })
      .catch(() => undefined);
  }, [session]);

  const loadPricing = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [buyerItems, ownerItems, brokerPricing] = await Promise.all([
        listPublicPlans('BUYER'),
        listPublicPlans('OWNER'),
        DEALER_ENABLED ? getBrokerPricing() : Promise.resolve({ items: [] as BrokerPinPricingItem[] }),
      ]);
      setBuyerPlans(buyerItems.map(mapBuyerPlan));
      setOwnerPlans(ownerItems.map(mapOwnerPlan));
      setDealerPlans((brokerPricing.items || []).map(mapDealerPlan));
    } catch (err) {
      setBuyerPlans([]);
      setOwnerPlans([]);
      setDealerPlans([]);
      setLoadError(errorMessage(err, 'Could not load current published plan prices. Please try again.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPricing();
  }, [loadPricing]);

  const current = TABS.find((t) => t.id === tab)!;
  const cta =
    tab === 'buyer'
      ? current.cta
      : !session
      ? `/login?role=${tab}`
      : tab === 'owner'
      ? '/owner/payment'
      : '/dealer/payment';

  return (
    <>
      <Header />
      <main className="bg-slate-50">
        {/* Hero: brand-blue band */}
        <section className="relative overflow-hidden bg-gradient-to-br from-[#087ed9] via-[#0574c7] to-[#0369a1] text-white">
          <span aria-hidden className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/10" />
          <span aria-hidden className="absolute -bottom-32 right-1/4 h-72 w-72 rounded-full bg-sky-300/20 blur-2xl" />
          <span aria-hidden className="absolute -left-20 bottom-0 h-56 w-56 rounded-full bg-white/5" />
          <div className="container-site relative py-14 sm:py-20">
            <p className="eyebrow text-sky-100!">Plans &amp; Pricing</p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-5xl">Simple plans for every user</h1>
            <p className="mt-4 max-w-2xl text-sky-50 sm:text-lg">
              Restamp is a real estate platform for property listings and lead generation. Payments on Restamp cover platform services such as listing, visibility, and lead access.
            </p>
            <div className={`mt-8 grid gap-3 ${TABS.length === 2 ? 'sm:grid-cols-2 max-w-2xl' : 'sm:grid-cols-3'}`}>
              {TABS.map(({ id, label, icon: Icon, blurb }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setTab(id);
                    document.getElementById('plans')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="flex items-center gap-3 rounded-2xl bg-white/10 p-4 text-left ring-1 ring-white/20 backdrop-blur-sm transition hover:bg-white/20 cursor-pointer"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#087ed9]">
                    <Icon size={18} />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold">{label} plans</span>
                    <span className="block text-xs text-sky-100">{blurb}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>

        <section id="plans" className="container-site scroll-mt-24 py-12 sm:py-16">
          <div className="flex flex-col items-center text-center">
            <div role="tablist" aria-label="Pricing plans" className="inline-flex max-w-full flex-wrap justify-center rounded-full bg-white p-1.5 shadow-md shadow-sky-100 ring-1 ring-sky-100">
              {TABS.map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    id={`pricing-tab-${t.id}`}
                    aria-controls="pricing-plan-panel"
                    tabIndex={t.id === tab ? 0 : -1}
                    onKeyDown={(event) => {
                      const index = TABS.indexOf(t);
                      const positions: Record<string, number> = {
                        ArrowLeft: (index + TABS.length - 1) % TABS.length,
                        ArrowRight: (index + 1) % TABS.length,
                        Home: 0,
                        End: TABS.length - 1,
                      };
                      const next = positions[event.key];
                      if (typeof next !== 'number') return;
                      event.preventDefault();
                      setTab(TABS[next].id);
                      document.getElementById(`pricing-tab-${TABS[next].id}`)?.focus();
                    }}
                    aria-selected={t.id === tab}
                    onClick={() => setTab(t.id)}
                    className={`inline-flex items-center gap-2 rounded-full px-3 sm:px-5 py-2.5 text-sm font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#076aad] ${
                      t.id === tab ? 'bg-gradient-to-r from-[#087ed9] to-[#0369a1] text-white shadow-sm' : 'text-slate-600 hover:text-[#087ed9]'
                    }`}
                  >
                    <Icon size={16} /> {t.label}
                  </button>
                );
              })}
            </div>
            <p className="mt-4 text-sm text-slate-500">{current.blurb}.</p>
          </div>

          <div id="pricing-plan-panel" role="tabpanel" aria-labelledby={`pricing-tab-${tab}`} tabIndex={0}>
          {loading && (
            <div className="mt-10 flex flex-col items-center justify-center rounded-3xl border border-sky-100 bg-white py-14 text-center shadow-sm">
              <Loader2 className="h-7 w-7 animate-spin text-[#087ed9]" />
              <p className="mt-3 text-sm font-medium text-slate-600">Loading published plans...</p>
            </div>
          )}

          {!loading && loadError && (
            <div className="mx-auto mt-10 max-w-xl rounded-3xl border border-rose-200 bg-rose-50/70 p-6 text-center shadow-sm">
              <AlertTriangle className="mx-auto h-7 w-7 text-rose-600" />
              <h3 className="mt-2 text-base font-bold text-slate-900">Unable to load published pricing</h3>
              <p className="mt-1 text-sm text-rose-700">{loadError}</p>
              <button
                type="button"
                onClick={() => void loadPricing()}
                className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#087ed9] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#076aad] cursor-pointer"
              >
                <RefreshCw size={15} /> Retry
              </button>
            </div>
          )}

          {!loading && !loadError && tab === 'buyer' && (
            buyerPlans.length === 0 ? (
              <div className="mt-10 rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
                No published buyer plans are available right now.
              </div>
            ) : (
            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {buyerPlans.map((p) => (
                <div key={p.code} className={card(p.recommended)}>
                  <PlanName rec={p.recommended}>{p.name}</PlanName>
                  <Price rec={p.recommended} validity={p.validity}>{p.price === 0 ? 'Free' : inr(p.price)}</Price>
                  <Cta href={cta} rec={p.recommended} active={Boolean(activeBuyerCode && p.code === activeBuyerCode)} />
                  <ul className={featureList()}>
                    <Feature on rec={p.recommended}>{p.leads}</Feature>
                    <Feature on rec={p.recommended}>Contact property owners directly</Feature>
                  </ul>
                  <CardFooter />
                </div>
              ))}
            </div>
            )
          )}

          {!loading && !loadError && tab === 'owner' && (
            ownerPlans.length === 0 ? (
              <div className="mt-10 rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
                No published owner plans are available right now.
              </div>
            ) : (
            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {ownerPlans.map((p) => (
                <div key={p.code} className={card(p.recommended)}>
                  <PlanName rec={p.recommended}>{p.name}</PlanName>
                  <Price rec={p.recommended} validity={p.validity}>{p.offer === 0 ? 'Free' : inr(p.offer)}</Price>
                  <Cta href={cta} rec={p.recommended} active={Boolean(activeOwnerCode && p.code === activeOwnerCode)} />
                  <ul className={featureList()}>
                    <Feature on rec={p.recommended}>
                      {p.posts === 'Unlimited' ? 'Unlimited property posts' : `${p.posts} property posts`}
                    </Feature>
                    <Feature on={p.rm} rec={p.recommended}>Relationship manager</Feature>
                    <Feature on={p.social} rec={p.recommended}>Social media promotion</Feature>
                  </ul>
                  <CardFooter />
                </div>
              ))}
            </div>
            )
          )}

          {DEALER_ENABLED && !loading && !loadError && tab === 'dealer' && (
            dealerPlans.length === 0 ? (
              <div className="mt-10 rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
                No published dealer pricing is available right now.
              </div>
            ) : (
            <>
              <div className="mx-auto mt-10 grid max-w-3xl gap-5 sm:grid-cols-2">
                {dealerPlans.map((p) => (
                  <div key={p.durationDays} className={card(p.recommended)}>
                    <PlanName rec={p.recommended}>{p.name}</PlanName>
                    <Price rec={p.recommended} unit="per pincode" validity={p.validity}>
                      {inr(p.price)}
                    </Price>
                    <Cta href={cta} rec={p.recommended} />
                    <ul className={featureList()}>
                      <Feature on rec={p.recommended}>Access to the Sales Hub for each pincode you buy</Feature>
                      <Feature on rec={p.recommended}>Receive buyer leads in your pincodes</Feature>
                    </ul>
                    <CardFooter />
                  </div>
                ))}
              </div>
              <p className="mx-auto mt-6 max-w-3xl rounded-2xl border border-sky-100 bg-sky-50 px-5 py-3 text-center text-sm text-slate-600">
                A dealer plan unlocks the Sales Hub for the pincodes you choose. Dealers work with owner-listed properties and do not post their own.
              </p>
            </>
            )
          )}
          </div>
        </section>

        <HowItWorks tab={tab} />
        <ComparePlans
          tab={tab}
          buyerPlans={buyerPlans}
          ownerPlans={ownerPlans}
          dealerPlans={dealerPlans}
          loading={loading}
          error={loadError}
        />
        <Faqs />
        <FinalCta signedIn={!!session} />
      </main>
      <Footer hideProjects />
    </>
  );
}
