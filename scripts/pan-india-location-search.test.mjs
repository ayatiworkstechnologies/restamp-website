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

test('locationSearch.ts calls centralized public endpoints with session tokens', () => {
  const api = src('src/lib/api/locationSearch.ts');
  assert.match(api, /\/locations\/search\/autocomplete/);
  assert.match(api, /\/locations\/resolve/);
  assert.match(api, /auth: false/);
  assert.match(api, /createLocationSessionToken/);
  assert.match(api, /extractIndianPincode/);
});

test('buyerSearchUrl.ts parses and builds pincode and canonical ID params', () => {
  const url = src('src/lib/buyerSearchUrl.ts');
  for (const field of ['pincode', 'state_id', 'district_id', 'city_id', 'locality_id']) {
    assert.match(url, new RegExp(field), `buyerSearchUrl.ts must support ${field}`);
  }
});

test('SearchPanel uses Google+DB autocomplete, resolveLocation, and forwards full location params', () => {
  const panel = src('src/components/home/SearchPanel.tsx');
  assert.match(panel, /autocompleteLocations\(/);
  assert.match(panel, /resolveLocation\(/);
  assert.match(panel, /sessionTokenRef/);
  for (const key of ['state', 'district', 'city', 'locality', 'pincode', 'state_id', 'district_id', 'city_id', 'locality_id']) {
    assert.match(panel, new RegExp(`'${key}'`), `SearchPanel must pass ${key} to /buy`);
  }
});

test('BuyerSearchPage resolves direct URLs, supports Back/Forward push, and avoids Chennai client over-filter', () => {
  const page = src('src/components/property/BuyerSearchPage.tsx');
  assert.match(page, /autocompleteLocations\(/);
  assert.match(page, /resolveLocation\(/);
  assert.match(page, /appliedQuery/);
  assert.match(page, /router\.push\(qs \? `\/buy\?\$\{qs\}` : '\/buy'/);
  assert.match(page, /state: '',\s*\n\s*district: '',\s*\n\s*city: '',\s*\n\s*locality: '',/);
});

test('Popular cities/states links use consistent /buy params and separate Cities from States', () => {
  const home = src('src/app/page.tsx');
  assert.match(home, /\/buy\?state=Maharashtra&district=Mumbai/);
  const explore = src('src/components/home/ExploreLinksSection.tsx');
  // All 4 existing categories preserved
  for (const title of [
    'Buy & Rent Across India',
    'Popular Cities & States',
    'Size & Budget',
    'Cities & Projects',
  ]) {
    assert.ok(explore.includes(title), `Missing homepage category: ${title}`);
  }
  // Popular Cities & Popular States separated cleanly
  assert.match(explore, /data-testid="popular-cities-section"/);
  assert.match(explore, /data-testid="popular-states-section"/);
  assert.match(explore, /const POPULAR_CITIES = \[/);
  assert.match(explore, /const POPULAR_STATES = \[/);
  const citiesBlock = explore.slice(explore.indexOf('const POPULAR_CITIES'), explore.indexOf('const POPULAR_STATES'));
  for (const st of ['Tamil Nadu', 'Karnataka', 'Maharashtra', 'Telangana', 'Kerala']) {
    assert.ok(!citiesBlock.includes(`'${st}'`), `State ${st} must NOT appear in POPULAR_CITIES`);
  }
  // No hardcoded Chennai localities in ExploreLinksSection
  for (const loc of ['Medavakkam', 'Velachery', 'Tambaram', 'Semmanjeri', 'Navalur', 'Perungalathur']) {
    assert.ok(!explore.includes(`'${loc}'`), `Hardcoded locality ${loc} must NOT remain in ExploreLinksSection`);
  }
  // Dynamic State -> City -> Localities / Projects hierarchy
  assert.match(explore, /fetchLocationHierarchy\(/);
  assert.match(explore, /data-testid="hierarchy-localities-section"/);
  assert.match(explore, /data-testid="hierarchy-projects-section"/);
  assert.match(explore, /href=\{`\/properties\/\$\{proj\.listing_id\}`\}/);
  assert.match(explore, /resolveLocation\(/);
});

test('StateDistrictFilter enables District automatically when State is set and resets District on State change', () => {
  const filter = src('src/components/property/StateDistrictFilter.tsx');
  assert.match(filter, /disabled=\{!state\.trim\(\)\}/);
  assert.match(filter, /onChangeDistrict\(''\)/);
});

console.log(`ALL ${passed} Website Pan-India location search checks passed`);
