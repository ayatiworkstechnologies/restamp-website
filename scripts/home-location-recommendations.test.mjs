import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTsModule } from './_tsLoader.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

const rec = loadTsModule('src/lib/homeRecommendations.ts');

// 1. Progressive radii sequence includes 5 -> 10 -> 25 -> 50 -> ...
assert.deepEqual([...rec.RECOMMENDATION_RADII_KM], [5, 10, 25, 50, 100, 250]);

// 2. Deduplication preserves closest-first order
const deduped = rec.dedupeByListingId([
  [{ listing_id: 10 }, { listing_id: 20 }],
  [{ listing_id: 20 }, { listing_id: 30 }],
  [{ listing_id: 10 }, { listing_id: 40 }],
]);
assert.deepEqual(deduped.map((x) => x.listing_id), [10, 20, 30, 40]);

// 3. Denied / unavailable / null coordinates -> general India fetch, no location params
let calls = [];
const generalRes = await rec.fetchRecommendedListingsWithFallback({
  coords: null,
  targetCount: 4,
  fetchPage: async (params) => {
    calls.push(params);
    return [{ listing_id: 101 }, { listing_id: 102 }];
  },
});
assert.equal(generalRes.mode, 'general');
assert.deepEqual(generalRes.items.map((x) => x.listing_id), [101, 102]);
assert.deepEqual(calls, [{}]);

// 4. Coordinates provided -> requests expand_radius: true and deduplicates
calls = [];
const nearbyRes = await rec.fetchRecommendedListingsWithFallback({
  coords: { lat: 13.0827, lng: 80.2707 },
  targetCount: 3,
  fetchPage: async (params) => {
    calls.push(params);
    return [{ listing_id: 1 }, { listing_id: 2 }, { listing_id: 2 }, { listing_id: 3 }];
  },
});
assert.equal(nearbyRes.mode, 'nearby');
assert.deepEqual(nearbyRes.items.map((x) => x.listing_id), [1, 2, 3]);
assert.deepEqual(calls, [{ near_lat: 13.0827, near_lng: 80.2707, expand_radius: true }]);

// 5. Insufficient nearby results -> merges general fallback without duplicates
calls = [];
const mergedRes = await rec.fetchRecommendedListingsWithFallback({
  coords: { lat: 13.0827, lng: 80.2707 },
  targetCount: 4,
  fetchPage: async (params) => {
    calls.push(params);
    if (params.expand_radius) return [{ listing_id: 10 }];
    return [{ listing_id: 10 }, { listing_id: 20 }, { listing_id: 30 }, { listing_id: 40 }];
  },
});
assert.equal(mergedRes.mode, 'nearby');
assert.deepEqual(mergedRes.items.map((x) => x.listing_id), [10, 20, 30, 40]);

// 6. Nearby endpoint error -> gracefully falls back to general India listings
const fallbackRes = await rec.fetchRecommendedListingsWithFallback({
  coords: { lat: 13.0827, lng: 80.2707 },
  targetCount: 3,
  fetchPage: async (params) => {
    if (params.expand_radius) throw new Error('network error');
    return [{ listing_id: 77 }, { listing_id: 88 }];
  },
});
assert.equal(fallbackRes.mode, 'general');
assert.deepEqual(fallbackRes.items.map((x) => x.listing_id), [77, 88]);

// 7. No nearby properties even after expansion -> mode stays 'general'
const emptyNearby = await rec.fetchRecommendedListingsWithFallback({
  coords: { lat: 13.0827, lng: 80.2707 },
  targetCount: 3,
  fetchPage: async (params) => {
    if (params.expand_radius) return [];
    return [{ listing_id: 50 }, { listing_id: 60 }];
  },
});
assert.equal(emptyNearby.mode, 'general');
assert.deepEqual(emptyNearby.items.map((x) => x.listing_id), [50, 60]);

// 8. UI contract checks: 3 List Your Property places on Buyer homepage, Find a Property for Owner, no Set Location in Header
const header = read('src/components/layout/Header.tsx');
assert.ok(header.includes('data-testid="header-find-property-btn"'), 'Owner header shows Find a Property');
assert.ok(header.includes('data-testid="header-list-property-btn"'), 'Buyer header shows List Your Property');
assert.ok(!header.includes('header-location-btn'), 'Set Location removed from Header');
assert.ok(!header.includes('Set location'), 'Set location text removed from Header');
assert.ok(!header.includes('LocationCaptureModal'), 'LocationCaptureModal removed from Header');

const searchPanel = read('src/components/home/SearchPanel.tsx');
assert.ok(searchPanel.includes('data-testid="search-panel-list-property-btn"'), 'Search panel desktop button present');
assert.ok(searchPanel.includes('data-testid="search-panel-list-property-mobile-btn"'), 'Search panel mobile button present');

const home = read('src/app/page.tsx');
assert.ok(home.includes('data-testid="home-hero-list-property-btn"'), 'Hero banner List Your Property button present');
assert.ok(home.includes('<NativeLocationPrompt />'), 'NativeLocationPrompt mounted on homepage');

const nativePrompt = read('src/components/location/NativeLocationPrompt.tsx');
assert.ok(nativePrompt.includes('navigator.geolocation.getCurrentPosition'), 'Uses native geolocation API');
assert.ok(nativePrompt.includes('navigator.permissions'), 'Checks browser permission state');
assert.ok(!nativePrompt.includes('persistSavedUserLocation'), 'Does not permanently save auto-prompted coords');
assert.ok(!nativePrompt.includes('Save location to your account'), 'No custom permission/consent popup');

const featured = read('src/components/home/FeaturedHomesSection.tsx');
assert.ok(featured.includes('fetchRecommendedListingsWithFallback'), 'FeaturedHomesSection uses radius expansion helper');

console.log('home-location-recommendations.test.mjs: ALL PASSED');
