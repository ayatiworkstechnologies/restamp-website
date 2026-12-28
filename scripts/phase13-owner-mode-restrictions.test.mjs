import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = (rel) => readFileSync(join(ROOT, rel), 'utf8');

let passed = 0;
function test(name, fn) {
  fn();
  console.log(`ok - ${name}`);
  passed += 1;
}

test('guard defines exact Switch-to-Buyer copy and single-flight switching', () => {
  const guard = src('src/lib/buyerActionGuard.ts');
  assert.match(guard, /view_number:\s*'Go as Buyer to view number'/);
  assert.match(
    guard,
    /view_number:\s*'Switch to Buyer mode to view property owner contact numbers\.'/,
  );
  assert.match(guard, /contact:\s*'Switch to Buyer mode'/);
  assert.match(guard, /saved:\s*'Switch to Buyer mode'/);
  assert.match(
    guard,
    /To contact the property owner, view their number, request a site visit or send an enquiry, please switch to Buyer mode\./,
  );
  assert.match(guard, /To save or favourite properties, please switch to Buyer mode\./);
  assert.match(guard, /BUYER_MODE_REQUIRED/);
  assert.match(guard, /let switchInFlight: Promise<boolean> \| null = null;/);
  assert.match(guard, /selectRoleAndConfirm\('BUYER'\)/);
  assert.match(guard, /window\.location\.pathname\.startsWith\('\/owner'\)/);
  assert.match(guard, /window\.location\.assign\('\/'\)/);
});

test('SwitchToBuyerModal is mounted globally in RootLayout', () => {
  const modal = src('src/components/common/SwitchToBuyerModal.tsx');
  assert.match(modal, /title=\{SWITCH_TO_BUYER_TITLES\[prompt\.kind\]\}/);
  assert.match(modal, /body=\{SWITCH_TO_BUYER_MESSAGES\[prompt\.kind\]\}/);
  assert.match(modal, /confirmLabel="Switch to Buyer"/);
  assert.match(modal, /cancelLabel="Cancel"/);
  const layout = src('src/app/layout.tsx');
  assert.match(layout, /<SwitchToBuyerModal \/>/);
});

test('API client parses nested BUYER_MODE_REQUIRED and avoids raw BUYER role required', () => {
  const client = src('src/lib/api/client.ts');
  assert.match(client, /data\.code === 'string'/);
  assert.match(client, /data\.detail\.code === 'string'/);
  assert.match(client, /data\.error\.code === 'string'/);
  assert.match(client, /e\.code === 'BUYER_MODE_REQUIRED' \|\| e\.detail === 'BUYER role required'/);
});

test('buyer.ts never silently switches role when BUYER_MODE_REQUIRED is returned', () => {
  const buyer = src('src/lib/api/buyer.ts');
  assert.match(buyer, /'BUYER_MODE_REQUIRED'/);
  assert.match(buyer, /if \(e\.code === 'BUYER_MODE_REQUIRED'\) throw e;/);
});

test('all Website contact, enquiry, visit, and saved entry points use shared guard', () => {
  const ownerContact = src('src/lib/useOwnerContact.ts');
  assert.match(ownerContact, /blockIfOwnerMode\('view_number'/);
  assert.match(ownerContact, /promptSwitchToBuyer\('view_number'\)/);
  assert.match(ownerContact, /if \(!ownerMode\) return;\s*setPhone\(null\);\s*setOwnListing\(false\);/);
  assert.match(ownerContact, /phone:\s*ownerMode \? null : phone/);
  assert.match(ownerContact, /if \(phone \|\| loading\) return;/);
  assert.match(ownerContact, /isBuyerModeRequiredError\(e\)/);
  assert.match(src('src/lib/buyerEnquiry.ts'), /blockIfOwnerMode\('contact'/);
  assert.match(src('src/lib/buyerEnquiry.ts'), /isBuyerModeRequiredError\(e\)/);
  assert.match(src('src/lib/wishlist.ts'), /blockIfOwnerMode\('saved'/);
  assert.match(src('src/lib/wishlist.ts'), /isBuyerModeRequiredError\(e\)/);
  const details = src('src/components/property/PropertyDetailsView.tsx');
  assert.ok((details.match(/blockIfOwnerMode\('contact'/g) || []).length >= 5);
  assert.match(details, /isBuyerModeRequiredError\(err\)/);
  assert.match(details, /if \(!contact\.initiateCall\(\)\) e\.preventDefault\(\);/);
  const activity = src('src/app/activity/page.tsx');
  assert.ok((activity.match(/blockIfOwnerMode\('contact'/g) || []).length >= 3);
  assert.ok((activity.match(/isBuyerModeRequiredError\(/g) || []).length >= 3);
  assert.match(src('src/app/saved/page.tsx'), /promptSwitchToBuyer\('saved'\)/);
  assert.match(src('src/components/property/PropertyCard.tsx'), /if \(!contact\.initiateCall\(\)\) e\.preventDefault\(\);/);
  assert.match(src('src/components/home/RecentlyAddedSection.tsx'), /if \(!contact\.initiateCall\(\)\) e\.preventDefault\(\);/);
});

test('Admin plan config fixes preserved (mrp, sortOrder, GST-inclusive, /owner/payment)', () => {
  const store = src('src/lib/subscription-store.ts');
  assert.match(store, /"mrp", "billingCycle", "validityDays", "sortOrder"/);
  const editor = src('src/components/subscriptions/plan-editor.tsx');
  assert.match(editor, /GST-inclusive ·/);
  assert.match(editor, /line-through">\{inr\(plan\.mrp\)\}/);
  assert.match(src('src/app/admin-dashboard/subscriptions/plans/page.tsx'), /role === "owner" \? "\/owner\/payment"/);
});

test('Reva AI remains disabled on Website', () => {
  assert.match(src('src/lib/features.ts'), /export const REVA_ENABLED = false;/);
  assert.match(src('src/app/layout.tsx'), /\{REVA_ENABLED && <RevaChatbot \/>\}/);
});

console.log(`ALL ${passed} Website Phase 13 checks passed`);
