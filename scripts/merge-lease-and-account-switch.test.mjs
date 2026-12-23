import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTsModule } from './_tsLoader.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

// 1. Lease pricing rules
const leasePricing = loadTsModule('src/lib/leasePricing.ts');
assert.equal(leasePricing.LEASE_AMOUNT_LABEL, 'Lease Amount');
assert.equal(leasePricing.isLeaseDeal('LEASE'), true);
assert.equal(leasePricing.isLeaseDeal('Lease'), true);
assert.equal(leasePricing.isLeaseDeal('RENT'), false);
assert.equal(leasePricing.isMonthlyRentDeal('RENT'), true);
assert.equal(leasePricing.isMonthlyRentDeal('LEASE'), false);
assert.equal(leasePricing.pricePeriodFor('LEASE'), 'TOTAL');
assert.equal(leasePricing.pricePeriodFor('BUY'), 'TOTAL');
assert.equal(leasePricing.pricePeriodFor('RESALE'), 'TOTAL');
assert.equal(leasePricing.pricePeriodFor('RENT'), 'MONTHLY');
assert.equal(leasePricing.leaseSafePriceDisplay('₹10,00,000 /mo', 'LEASE'), '₹10,00,000');
assert.equal(leasePricing.leaseSafePriceDisplay('₹10,00,000 /month', 'Lease'), '₹10,00,000');
assert.equal(leasePricing.leaseSafePriceDisplay('₹25,000 /mo', 'RENT'), '₹25,000 /mo');

// 2. Lease budget URL presets
const buyerSearchUrl = loadTsModule('src/lib/buyerSearchUrl.ts');
assert.equal(buyerSearchUrl.matchBudgetPreset('Lease', undefined, 500000), 'lease-under-5l');
assert.equal(buyerSearchUrl.matchBudgetPreset('Lease', 500000, 1000000), 'lease-5l-10l');
assert.equal(buyerSearchUrl.matchBudgetPreset('Lease', 1000000, 2500000), 'lease-10l-25l');
assert.equal(buyerSearchUrl.matchBudgetPreset('Lease', 2500000, undefined), 'lease-above-25l');
assert.deepEqual(buyerSearchUrl.budgetBoundsRupees('lease-5l-10l'), { min: 500000, max: 1000000 });
assert.equal(buyerSearchUrl.matchBudgetPreset('Rent', undefined, 25000), 'under-25k');

// 3. Owner Add Property Core Lease behavior
const core = loadTsModule('src/lib/ownerAddPropertyCore.ts');
assert.equal(core.getStepFullLabel(4, 'Lease'), 'Lease & Deposit');
assert.equal(core.getStepFullLabel(4, 'Rent'), 'Rent & Deposit');
assert.equal(core.getStepFullLabel(4, 'Resale'), 'Price & Terms');
assert.ok(core.LEASE_DURATIONS.includes('10 Years'));
assert.equal(core.durationToMonths('10 Years'), 120);

const leaseForm = core.createEmptyAddPropertyForm();
leaseForm.lookingTo = 'Lease';
leaseForm.rent = '1000000';
leaseForm.agreementDuration = '10 Years';
const leasePayload = core.buildAddPropertyPayload(leaseForm);
assert.equal(leasePayload.transaction_type, 'LEASE');
assert.equal(leasePayload.price_period, 'TOTAL');
assert.equal(leasePayload.rent_terms?.agreement_months, 120);

const rentForm = core.createEmptyAddPropertyForm();
rentForm.lookingTo = 'Rent';
rentForm.rent = '25000';
const rentPayload = core.buildAddPropertyPayload(rentForm);
assert.equal(rentPayload.transaction_type, 'RENT');
assert.equal(rentPayload.price_period, 'MONTHLY');

// 4. Buyer / Owner only (no Dealer exposed in merged customer-facing UI)
const faq = read('src/components/home/HomeFaqSection.tsx');
assert.equal(/\bdealer\b|\bbroker\b/i.test(faq), false, 'HomeFaqSection must not mention Dealer/Broker');
assert.equal((faq.match(/\bq:\s*'/g) || []).length, 6, 'HomeFaqSection must have 6 questions');

const accountSwitch = read('src/components/layout/AccountTypeSwitch.tsx');
assert.ok(accountSwitch.includes('DEALER_ENABLED'), 'AccountTypeSwitch must gate on DEALER_ENABLED');
assert.ok(accountSwitch.includes("['BUYER', 'OWNER']"), 'AccountTypeSwitch ORDER must exclude BROKER when disabled');

assert.equal(
  fs.existsSync(path.join(root, 'src/components/profile/SwitchRoleDialog.tsx')),
  false,
  'Unused SwitchRoleDialog.tsx should be removed',
);
assert.equal(
  fs.existsSync(path.join(root, 'src/components/home/ListPropertyLink.tsx')),
  false,
  'Duplicate src/components/home/ListPropertyLink.tsx must not exist',
);

const header = read('src/components/layout/Header.tsx');
assert.ok(header.includes('href="/"'), 'Header logo must link directly to /');
assert.ok(header.includes('header-scrolled'), 'Header must toggle brand-blue scroll state');
assert.ok(header.includes('header-change-account-type-'), 'Header dropdown must support direct account type switch');
assert.ok(header.includes('drawer-change-account-type-'), 'Header drawer must support direct account type switch');
assert.ok(header.includes("DEALER_ENABLED || activeBackendRole !== 'BROKER'"), 'Header badge must hide Dealer when disabled');
assert.ok(header.includes('NotificationBell'), 'Header must preserve real backend NotificationBell');
assert.ok(header.includes('header-find-property-btn'), 'Owner header must show Find a Property button');
assert.ok(header.includes('header-list-property-btn'), 'Buyer/Guest header must show List Your Property button');
assert.ok(!header.includes('header-location-btn'), 'Set Location button must be removed from header');
assert.ok(header.includes('>Free<'), 'Header List Your Property button must include FREE badge');

const notifBell = read('src/components/common/notification-bell.tsx');
assert.ok(notifBell.includes('header-popover'), 'NotificationBell dropdown must stay white on scrolled header');
assert.ok(notifBell.includes('useNotificationSync'), 'NotificationBell must preserve real backend sync');

const details = read('src/components/property/PropertyDetailsView.tsx');
assert.ok(details.includes('sidePhotoSlots'), 'PropertyDetailsView must collapse empty side photo slots');
assert.ok(!details.includes('>No photo</div>\n                );\n              })}'), 'Empty side photo placeholders removed');
assert.ok(details.includes('autoComplete="off"'), 'PropertyDetailsView #detail-search must have autoComplete="off"');

const ownerLayout = read('src/app/owner/dashboard/layout.tsx');
assert.ok(ownerLayout.includes('dashboard-find-property-btn'), 'Owner Dashboard must include Find a Property button');
assert.ok(ownerLayout.includes('dashboard-account-type-indicator'), 'Owner Dashboard must include Owner badge');

const notFound = read('src/app/not-found.tsx');
assert.ok(notFound.includes('ListPropertyLink'), '404 page should use shared ListPropertyLink');
assert.ok(notFound.includes('/buy') && notFound.includes('/rent') && notFound.includes('/projects'), '404 quick links present');

const homepage = read('src/app/page.tsx');
assert.ok(homepage.includes('bg-white'), 'Homepage main should use white background');
assert.ok(homepage.includes('HomeFaqSection'), 'Homepage should render HomeFaqSection');
assert.ok(!/owner and dealer portal/i.test(homepage), 'Homepage HERO_ALT must not mention dealer portal');

console.log('merge-lease-and-account-switch.test.mjs PASSED');
