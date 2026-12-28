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

test('guard exports exact OWN_PROPERTY_ACTION_BLOCKED code and dialog copy', () => {
  const guard = src('src/lib/buyerActionGuard.ts');
  assert.match(guard, /OWN_PROPERTY_ACTION_BLOCKED_CODE = 'OWN_PROPERTY_ACTION_BLOCKED'/);
  assert.match(guard, /You cannot view the contact number of your own property\./);
  assert.match(guard, /You cannot enquire about your own property\./);
  assert.match(guard, /You cannot request a site visit for your own property\./);
  assert.match(guard, /You cannot save your own property\./);
  assert.match(guard, /Buyer actions are unavailable on your own property\./);
  assert.match(guard, /Boolean\(property\?\.ownListing\)/);
  assert.doesNotMatch(guard, /isOwnProperty[\s\S]{0,120}(phone|ownerName|builderName)/);
});

test('OwnPropertyModal has simple OK button and is mounted globally in RootLayout', () => {
  const modal = src('src/components/common/OwnPropertyModal.tsx');
  assert.match(modal, /OWN_PROPERTY_DIALOG_COPY/);
  assert.match(modal, />\s*OK\s*<\/button>/);
  assert.match(src('src/app/layout.tsx'), /<OwnPropertyModal \/>/);
});

test('listing API sends optional auth token in browser and maps ownListing boolean', () => {
  const buyer = src('src/lib/api/buyer.ts');
  assert.match(buyer, /own_listing\?: boolean;/);
  assert.match(buyer, /function hasClientSession\(\): boolean/);
  assert.match(buyer, /auth: hasClientSession\(\)/);
  assert.match(buyer, /getListing = \(id: number\) =>\s*apiGet<ListingDetail>\(`\/buyer\/listings\/\$\{id\}`, undefined, hasClientSession\(\)\)/);
  assert.match(buyer, /getSimilarListings = \(id: number, limit = 3\) =>\s*apiGet<ListingCard\[\]>\(`\/buyer\/listings\/\$\{id\}\/similar`, \{ limit \}, hasClientSession\(\)\)/);
  assert.match(src('src/lib/api/mappers.ts'), /ownListing: Boolean\(c\.own_listing\)/);
  assert.match(src('src/data/properties.ts'), /ownListing\?: boolean;/);
});

test('API client errorMessage surfaces OWN_PROPERTY_ACTION_BLOCKED cleanly', () => {
  const client = src('src/lib/api/client.ts');
  assert.match(client, /e\.code === 'OWN_PROPERTY_ACTION_BLOCKED'/);
});

test('useOwnerContact blocks own property before owner-mode, API, and plan redirect', () => {
  const contact = src('src/lib/useOwnerContact.ts');
  const ownIdx = contact.indexOf("if (blockIfOwnProperty(property, 'view_number')) return;");
  const ownerIdx = contact.indexOf("if (blockIfOwnerMode('view_number', active)) return;");
  const revealIdx = contact.indexOf('await revealContact(property.id)');
  assert.ok(ownIdx > 0 && ownerIdx > ownIdx && revealIdx > ownerIdx);
  const catchOwnIdx = contact.indexOf('if (isOwnPropertyBlockedError(e))');
  const catchPlanIdx = contact.indexOf('if (isBuyerPlanRequired(e))');
  assert.ok(catchOwnIdx > 0 && catchPlanIdx > catchOwnIdx);
  assert.match(contact, /if \(blockIfOwnProperty\(property, 'view_number'\)\) return false;/);
});

test('buyerEnquiry, wishlist, PropertyDetailsView, and activity enforce own-property checks', () => {
  const enquiry = src('src/lib/buyerEnquiry.ts');
  assert.ok(
    enquiry.indexOf("blockIfOwnProperty(property, 'enquire')") <
      enquiry.indexOf('await sendEnquiry('),
  );
  assert.match(enquiry, /isOwnPropertyBlockedError\(e\)/);

  const wishlist = src('src/lib/wishlist.ts');
  assert.ok(
    wishlist.indexOf("blockIfOwnProperty(property, 'saved')") <
      wishlist.indexOf('await saveListing('),
  );
  assert.match(wishlist, /isOwnPropertyBlockedError\(e\)/);

  const details = src('src/components/property/PropertyDetailsView.tsx');
  assert.ok((details.match(/blockIfOwnProperty\(effectiveProperty,/g) || []).length >= 5);
  assert.match(details, /isOwnPropertyBlockedError\(err\)/);
  assert.match(details, /getListing\(property\.id\)/);

  const activity = src('src/app/activity/page.tsx');
  assert.ok((activity.match(/isOwnPropertyBlockedError\(/g) || []).length >= 3);
});

test('property visibility and feeds do not filter out ownListing properties', () => {
  const search = src('src/components/property/BuyerSearchPage.tsx');
  assert.doesNotMatch(search, /\.filter\([^)]*ownListing/);
  const card = src('src/components/property/PropertyCard.tsx');
  assert.doesNotMatch(card, /if\s*\([^)]*ownListing\)\s*return\s*null/);
});

console.log(`ALL ${passed} Website own-property restriction checks passed`);
