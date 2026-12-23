// Focused regression tests for QA Phase 2 website fixes:
// - P3-002: 4+ BHK URL encoding & parsing (buyerListingBhk.ts)
// - P2-005: /projects page free of Lovable/migration placeholders
// - P3-007: Unique property SEO metadata & strict PII exclusion
// - P4-004: /pricing STEPS reflect email OTP + mobile number completion
// - Additional: robots.ts and sitemap.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadTsModule } from './_tsLoader.mjs';

const {
  getBuyerBhkRequest,
  matchesBuyerBhk,
  parseBuyerBhkQuery,
  setBuyerBhkQuery,
} = loadTsModule('src/lib/buyerListingBhk.ts');
const {
  FALLBACK_PROPERTY_METADATA,
  buildPropertyMetadata,
} = loadTsModule('src/lib/propertyMetadata.ts');
const robots = loadTsModule('src/app/robots.ts').default;
const { fetchPublicListingIds } = loadTsModule('src/app/sitemap.ts');

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0;

async function check(name, fn) {
  await fn();
  passed += 1;
  console.log(`ok - ${name}`);
}

// --- P3-002: 4+ BHK URL encoding & parsing -----------------------------------

await check('P3-002: parses raw "4+", encoded "4%2B", and legacy space-decoded "4 "', () => {
  assert.deepEqual(parseBuyerBhkQuery(new URLSearchParams('bhk=4%2B').get('bhk')), ['4+']);
  assert.deepEqual(parseBuyerBhkQuery(new URLSearchParams('bhk=4+').get('bhk')), ['4+']);
  assert.deepEqual(parseBuyerBhkQuery('4+'), ['4+']);
  assert.deepEqual(parseBuyerBhkQuery('4'), ['4']);
  assert.deepEqual(parseBuyerBhkQuery('3,4+'), ['3', '4+']);
});

await check('P3-002: serializes 4+ as %2B and maps 4 vs 4+ to bedrooms vs bedrooms_min', () => {
  const params = new URLSearchParams();
  setBuyerBhkQuery(params, ['4+']);
  assert.equal(params.toString(), 'bhk=4%2B');
  assert.deepEqual(getBuyerBhkRequest(['4+']), { bedrooms_min: 4 });
  assert.deepEqual(getBuyerBhkRequest(['4']), { bedrooms: 4 });
  assert.equal(matchesBuyerBhk('4+', 5), true);
  assert.equal(matchesBuyerBhk('4+', 3), false);
  assert.equal(matchesBuyerBhk('4', 4), true);
  assert.equal(matchesBuyerBhk('4', 5), false);
});

// --- P2-005: /projects placeholder removal ----------------------------------

await check('P2-005: /projects page and ProjectsResults contain no Lovable/migration placeholders and no NEW_LAUNCH fabrication', () => {
  const pageSrc = readFileSync(join(root, 'src/app/projects/page.tsx'), 'utf8');
  const resultsSrc = readFileSync(join(root, 'src/app/projects/ProjectsResults.tsx'), 'utf8');
  for (const text of [pageSrc, resultsSrc]) {
    assert.doesNotMatch(text, /lovable|placeholder|coming from backend soon|todo/i);
  }
  assert.doesNotMatch(resultsSrc, /searchListings|NEW_LAUNCH/);
  assert.match(resultsSrc, /No developer projects available right now/);
  assert.match(resultsSrc, /Explore Properties/);
});

// --- P3-007: Unique SEO metadata & strict PII exclusion ---------------------

await check('P3-007: generates unique property metadata and never leaks private fields', () => {
  const detailA = {
    listing_id: 101,
    title: 'Skyline Villa',
    transaction_type: 'BUY',
    property_type: 'VILLA',
    property_subtype: null,
    price_paise: 1500000000,
    price_display: '₹1.50 Cr',
    locality: 'Adyar',
    city: 'Chennai',
    bedrooms: 4,
    description: 'Corner villa near beach.',
    cover_image_url: 'https://res.cloudinary.com/restamp/image/upload/v1/a.jpg',
    contact_phone: '+919999988888',
    contact_email: 'secret-owner@example.com',
    house_no: 'Flat 99Z',
    latitude: 13.0012,
    longitude: 80.2565,
  };
  const detailB = {
    ...detailA,
    listing_id: 102,
    property_type: 'APARTMENT',
    bedrooms: 2,
    locality: 'Velachery',
    price_display: '₹75 L',
  };

  const metaA = buildPropertyMetadata(detailA);
  const metaB = buildPropertyMetadata(detailB);
  assert.notEqual(metaA.title, metaB.title);
  assert.match(String(metaA.title), /4 BHK Villa for Sale in Adyar, Chennai - ₹1\.50 Cr \| Restamp/);
  assert.equal(metaA.openGraph?.images?.[0]?.url, detailA.cover_image_url);
  assert.equal(metaA.twitter?.card, 'summary_large_image');

  const serialized = JSON.stringify(metaA);
  for (const secret of ['+919999988888', 'secret-owner@example.com', 'Flat 99Z', '13.0012', '80.2565']) {
    assert.equal(serialized.includes(secret), false, `Metadata leaked ${secret}`);
  }
  assert.deepEqual(buildPropertyMetadata(null), FALLBACK_PROPERTY_METADATA);
});

// --- P4-004: /pricing email OTP + mobile completion instructions ------------

await check('P4-004: /pricing STEPS reflect email OTP and mobile number completion', () => {
  const pricingSrc = readFileSync(join(root, 'src/app/pricing/page.tsx'), 'utf8');
  assert.doesNotMatch(pricingSrc, /Log in with your mobile/);
  assert.match(pricingSrc, /Log in with your email/);
  assert.match(pricingSrc, /mobile number/);
});

// --- Additional: robots.txt & sitemap.xml -----------------------------------

await check('robots.ts allows /, disallows private routes, and exposes sitemap', () => {
  const r = robots();
  const rule = Array.isArray(r.rules) ? r.rules[0] : r.rules;
  assert.equal(rule.allow, '/');
  assert.ok(Array.isArray(rule.disallow) && rule.disallow.includes('/owner/'));
  assert.ok(Array.isArray(rule.disallow) && rule.disallow.includes('/admin/'));
  assert.ok(Array.isArray(rule.disallow) && rule.disallow.includes('/login'));
  assert.match(String(r.sitemap), /\/sitemap\.xml$/);
});

await check('sitemap.ts paginates /buyer/listings with page_size <= 100 and fails gracefully', async () => {
  const requestedUrls = [];
  const mockFetch = async (url) => {
    requestedUrls.push(String(url));
    if (String(url).includes('page=1')) {
      return new Response(
        JSON.stringify({
          items: [{ listing_id: 10 }, { listing_id: 11 }],
          total: 3,
        }),
        { status: 200 },
      );
    }
    return new Response(
      JSON.stringify({
        items: [{ listing_id: 12 }],
        total: 3,
      }),
      { status: 200 },
    );
  };
  const ids = await fetchPublicListingIds(mockFetch, 'https://api.restamp.in');
  assert.deepEqual(ids, [10, 11, 12]);
  assert.ok(requestedUrls.every((u) => u.includes('page_size=100')));

  const emptyOnFailure = await fetchPublicListingIds(async () => {
    throw new Error('network down');
  }, 'https://api.restamp.in');
  assert.deepEqual(emptyOnFailure, []);
});

// --- P3-005 Phase 2B: Admin moderation UI & Owner moderation status ----------

await check('P3-005 Admin: AdminMediaModeration is wired into admin-dashboard/properties/page.tsx', () => {
  const pageSrc = readFileSync(join(root, 'src/app/admin-dashboard/properties/page.tsx'), 'utf8');
  const modSrc = readFileSync(join(root, 'src/components/properties/admin-media-moderation.tsx'), 'utf8');
  assert.match(pageSrc, /AdminMediaModeration/);
  assert.match(modSrc, /listAdminMedia/);
  assert.match(modSrc, /approveAdminMedia/);
  assert.match(modSrc, /rejectAdminMedia/);
  assert.match(modSrc, /properties\.approve/);
  assert.match(modSrc, /properties\.reject/);
  assert.match(modSrc, /busyIdsRef/);
  assert.match(modSrc, /reason/i);
});

await check('P3-005 Owner: PostPropertyWizard and owner properties dashboard surface moderation_status & reason', () => {
  const wizardSrc = readFileSync(join(root, 'src/components/owner/PostPropertyWizard.tsx'), 'utf8');
  const ownerDashSrc = readFileSync(join(root, 'src/app/owner/dashboard/properties/page.tsx'), 'utf8');
  const coreSrc = readFileSync(join(root, 'src/lib/ownerAddPropertyCore.ts'), 'utf8');
  assert.match(coreSrc, /moderationStatus/);
  assert.match(coreSrc, /moderationReason/);
  assert.match(wizardSrc, /Pending review/);
  assert.match(wizardSrc, /Rejected/);
  assert.match(wizardSrc, /Approved/);
  assert.match(wizardSrc, /moderationReason/);
  assert.match(ownerDashSrc, /moderation_status/);
  assert.match(ownerDashSrc, /moderation_reason/);
});

await check('Dealer Property Access: Website separates AREA_NOT_PURCHASED from Buyer credits and passes ?pincode=', () => {
  const buyerApi = readFileSync(join(root, 'src/lib/api/buyer.ts'), 'utf8');
  const hook = readFileSync(join(root, 'src/lib/useOwnerContact.ts'), 'utf8');
  const card = readFileSync(join(root, 'src/components/property/PropertyCard.tsx'), 'utf8');
  const detail = readFileSync(join(root, 'src/components/property/PropertyDetailsView.tsx'), 'utf8');
  const enq = readFileSync(join(root, 'src/components/property/DealerEnquirySection.tsx'), 'utf8');
  assert.match(buyerApi, /isDealerAreaNotPurchased/);
  assert.match(buyerApi, /!isDealerAreaNotPurchased\(e\)/);
  assert.match(hook, /\/dealer\/payment\?pincode=/);
  for (const src of [card, detail, enq]) {
    assert.match(src, /Area Not Purchased/);
    assert.match(src, /Purchase This Area/);
  }
});

await check('Dealer PIN Preselection: matches valid PIN, ignores missing/unknown/unselectable PINs', async () => {
  const { findMatchingPinGroupIds } = await import('../src/lib/dealerPinPreselect.ts');
  const groups = [
    { id: 10, pincode: '600040', selectable: true },
    { id: 11, pincode: '600020', selectable: false, is_active_subscription: true },
    { id: 12, pincode: '600017', selectable: true },
  ];
  assert.deepEqual(findMatchingPinGroupIds(groups, '600040'), [10]);
  assert.deepEqual(findMatchingPinGroupIds(groups, '600 017'), [12]);
  assert.deepEqual(findMatchingPinGroupIds(groups, null), []);
  assert.deepEqual(findMatchingPinGroupIds(groups, ''), []);
  assert.deepEqual(findMatchingPinGroupIds(groups, '600999'), []);
  assert.deepEqual(findMatchingPinGroupIds(groups, '600020'), []);

  const paymentPage = readFileSync(join(root, 'src/app/dealer/payment/page.tsx'), 'utf8');
  assert.match(paymentPage, /appliedPincodeRef/);
  assert.match(paymentPage, /findMatchingPinGroupIds/);
  assert.match(paymentPage, /params\.get\('pincode'\)/);
});

await check('Manual Admin Verification: no auto-verify countdowns, Admin Approve/Reject wired, Owner displays rejection_reason', async () => {
  const { verifyCountdown } = await import('../src/lib/auto-verify.ts');
  assert.equal(verifyCountdown(new Date().toISOString()), 'Awaiting Admin Review');
  const adminProps = readFileSync(join(root, 'src/app/admin-dashboard/properties/page.tsx'), 'utf8');
  const adminHome = readFileSync(join(root, 'src/app/admin-dashboard/page.tsx'), 'utf8');
  const header = readFileSync(join(root, 'src/components/properties/property-header.tsx'), 'utf8');
  const modal = readFileSync(join(root, 'src/components/properties/property-detail-modal.tsx'), 'utf8');
  const ownerProps = readFileSync(join(root, 'src/app/owner/dashboard/properties/page.tsx'), 'utf8');
  for (const src of [adminProps, adminHome, header]) {
    assert.doesNotMatch(src, /automatically.*5 minutes|auto-verifying/i);
  }
  assert.match(modal, /\bApprove\b/);
  assert.match(modal, /\bReject\b/);
  assert.match(ownerProps, /l\.rejection_reason/);
});

await check('CCAvenue-only Payment Enforcement: no bypass/Razorpay checkout remains in paid plan flows', async () => {
  const plansPage = readFileSync(join(root, 'src/app/plans/page.tsx'), 'utf8');
  const ownerPay = readFileSync(join(root, 'src/app/owner/payment/page.tsx'), 'utf8');
  const dealerPay = readFileSync(join(root, 'src/app/dealer/payment/page.tsx'), 'utf8');
  const subsApi = readFileSync(join(root, 'src/lib/api/subscriptions.ts'), 'utf8');

  assert.doesNotMatch(plansPage, /\bbypassActivate\b/);
  assert.match(plansPage, /startCCAvenueCheckout/);
  assert.doesNotMatch(ownerPay, /\bactivateOwnerPlan\b/);
  assert.match(ownerPay, /startCCAvenueCheckout/);
  assert.doesNotMatch(dealerPay, /\bhandleProcessPayment\b/);
  assert.match(dealerPay, /startCCAvenueCheckout/);

  assert.match(subsApi, /bypassActivate[\s\S]*?throw new Error\('Bypass/i);
  assert.match(subsApi, /bypassDealerPins[\s\S]*?throw new Error\('Bypass/i);
  assert.match(subsApi, /completePlanActivation[\s\S]*?throw new Error\('Bypass and Razorpay/i);
  assert.match(subsApi, /completeDealerPinActivation[\s\S]*?throw new Error\('Bypass and Razorpay/i);
});

await check('Published Pricing: /pricing fetches live Buyer, Owner, and Dealer plans with no hardcoded price lists', () => {
  const pricingSrc = readFileSync(join(root, 'src/app/pricing/page.tsx'), 'utf8');
  assert.match(pricingSrc, /listPublicPlans\('BUYER'\)/);
  assert.match(pricingSrc, /listPublicPlans\('OWNER'\)/);
  assert.match(pricingSrc, /getBrokerPricing\(\)/);
  assert.doesNotMatch(pricingSrc, /const\s+(buyerPlans|ownerPlans|dealerPlans)\s*=\s*\[/);
  assert.match(pricingSrc, /Unable to load published pricing/);
  assert.match(pricingSrc, /Retry/);
});

await check('Dealer PIN Pricing Admin & Public: Admin draft/publish wired and public/checkout use /broker/pricing', () => {
  const adminPlansSrc = readFileSync(join(root, 'src/app/admin-dashboard/subscriptions/plans/page.tsx'), 'utf8');
  const pinCardSrc = readFileSync(join(root, 'src/components/subscriptions/dealer-pin-pricing-card.tsx'), 'utf8');
  const dealerPaySrc = readFileSync(join(root, 'src/app/dealer/payment/page.tsx'), 'utf8');
  assert.match(adminPlansSrc, /DealerPinPricingCard/);
  assert.match(pinCardSrc, /getAdminAgentPricing/);
  assert.match(pinCardSrc, /saveAdminAgentPricingDraft/);
  assert.match(pinCardSrc, /publishAdminAgentPricing/);
  assert.match(pinCardSrc, /discardAdminAgentPricingDraft/);
  assert.match(dealerPaySrc, /getBrokerPricing/);
});

console.log(`qa-phase2-fixes.test.mjs: ${passed} checks passed`);
