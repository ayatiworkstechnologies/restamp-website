import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readSrc = (rel) => fs.readFileSync(path.join(ROOT, 'src', rel), 'utf8');

// 1. Dealer and Owner payment pages must NOT render onboarding bypass controls
const dealerPaySrc = readSrc('app/dealer/payment/page.tsx');
assert.ok(!dealerPaySrc.includes('Back to Role Selection'), 'Dealer payment must not have Back to Role Selection');
assert.ok(!dealerPaySrc.includes('Skip for now'), 'Dealer payment must not have Skip for now');
assert.ok(!dealerPaySrc.includes('dealer-payment-back-btn'));
assert.ok(!dealerPaySrc.includes('dealer-payment-skip-btn'));
assert.ok(dealerPaySrc.includes('!isReturningDealer'), 'Initial onboarding stepper must stay hidden for returning users');

const ownerPaySrc = readSrc('app/owner/payment/page.tsx');
assert.ok(!ownerPaySrc.includes('Skip for now'), 'Owner payment must not have Skip for now');
assert.ok(!ownerPaySrc.includes('owner-payment-skip-btn'));
assert.ok(ownerPaySrc.includes('!isReturningOwner'), 'Initial onboarding pill must stay hidden for returning users');

// 2. Login page routes first-time onboarding straight to payment (never select-role bounce)
// and returning users straight to their active dashboard.
const loginSrc = readSrc('app/login/page.tsx');
assert.ok(loginSrc.includes('resolvePendingPaymentPage'), 'New onboarding must route to pending role payment page');
assert.ok(loginSrc.includes('resolveAuthenticatedEntryDestination'), 'Returning login must route via backend entitlements');
assert.ok(!loginSrc.includes("setStep('select-role')"), 'Returning/onboarding login must not bounce to initial role selector');

// 3. Dashboard layouts strictly gate on backend available_roles (no prompt-seen bypass)
const ownerLayoutSrc = readSrc('app/owner/dashboard/layout.tsx');
assert.ok(ownerLayoutSrc.includes("!avail.includes('OWNER')"));
assert.ok(!ownerLayoutSrc.includes('markFirstLoginComplete'));

const dealerLayoutSrc = readSrc('app/dealer/dashboard/layout.tsx');
assert.ok(dealerLayoutSrc.includes("!avail.includes('BROKER')"));
assert.ok(!dealerLayoutSrc.includes('markFirstLoginComplete'));

// 4. Profile Switch Role never hardcodes BUYER onto unentitled Owner/Dealer accounts
const profileSrc = readSrc('app/profile/page.tsx');
assert.ok(!profileSrc.includes("if (!parsed.includes('BUYER')) parsed.unshift('BUYER')"));
assert.ok(!profileSrc.includes("const out: BackendRole[] = ['BUYER']"));

// 5. CCAvenue checkout & Dealer status checks never force pre-purchase role switches
const subsSrc = readSrc('lib/api/subscriptions.ts');
assert.ok(!subsSrc.includes("withRole(role, () => apiPost<CCAvenueCheckoutOut>('/payments/cca-avenue/checkout'"));

const dealerPlanSrc = readSrc('lib/dealerPlan.ts');
assert.ok(!dealerPlanSrc.includes("withRole('BROKER', () => apiGet<BrokerPlanStatus>('/broker/plan'))"));

// 6. CCAvenue result page syncs /auth/me before continuing to workspace
const resultSrc = readSrc('app/payments/cca-avenue/result/page.tsx');
assert.ok(resultSrc.includes('await fetchMe()'));

console.log('onboarding-role-flow.test.mjs: all assertions passed');
