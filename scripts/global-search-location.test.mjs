import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const ROOT = path.resolve(import.meta.dirname, "..");
const require = createRequire(import.meta.url);
const ts = require(path.join(ROOT, "node_modules/typescript"));

// In-memory TS module loader supporting '@/...' path aliases and extensionless TS imports
const moduleCache = new Map();
function loadTsModule(relOrAbs, extraMocks = {}) {
  const full = path.isAbsolute(relOrAbs) ? relOrAbs : path.join(ROOT, relOrAbs);
  const candidates = [full, `${full}.ts`, `${full}.tsx`, path.join(full, "index.ts")];
  const resolved = candidates.find((c) => fs.existsSync(c));
  if (!resolved) throw new Error(`Cannot resolve TS module: ${relOrAbs}`);
  if (moduleCache.has(resolved)) return moduleCache.get(resolved).exports;

  const src = fs.readFileSync(resolved, "utf8");
  const { outputText } = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      jsx: resolved.endsWith(".tsx") ? ts.JsxEmit.React : ts.JsxEmit.None,
    },
  });
  const mod = { exports: {} };
  moduleCache.set(resolved, mod);
  const localRequire = (spec) => {
    if (Object.prototype.hasOwnProperty.call(extraMocks, spec)) return extraMocks[spec];
    if (spec.startsWith("@/")) {
      return loadTsModule(path.join(ROOT, "src", spec.slice(2)), extraMocks);
    }
    if (spec.startsWith(".")) {
      return loadTsModule(path.resolve(path.dirname(resolved), spec), extraMocks);
    }
    return require(spec);
  };
  const fn = new vm.Script(outputText, { filename: resolved }).runInThisContext;
  const wrapper = `(function (exports, require, module, __filename, __dirname) {\n${outputText}\n})`;
  const compiled = vm.runInThisContext(wrapper, { filename: resolved });
  compiled(mod.exports, localRequire, mod, resolved, path.dirname(resolved));
  return mod.exports;
}

// 1. Property type standardization (all 7 classes)
const propertyTypes = await import(pathToFileURL(path.join(ROOT, "src/lib/propertyTypes.ts")).href);
const EXPECTED_TYPES = [
  "Apartment",
  "Home / Villa",
  "Builder Floor",
  "Plot",
  "Land",
  "Studio Apartment",
  "Commercial",
];
assert.deepEqual([...propertyTypes.STANDARD_PROPERTY_TYPES], EXPECTED_TYPES);
assert.equal(propertyTypes.BACKEND_TYPE_BY_UI["Home / Villa"], "HOME_VILLA");
assert.equal(propertyTypes.BACKEND_TYPE_BY_UI["Builder Floor"], "BUILDER_FLOOR");
assert.equal(propertyTypes.BACKEND_TYPE_BY_UI["Studio Apartment"], "STUDIO_APARTMENT");
assert.equal(propertyTypes.BACKEND_TYPE_BY_UI.Land, "AGRICULTURAL_LAND");
assert.equal(propertyTypes.normalizePropertyTypeUi("HOUSE"), "Home / Villa");
assert.equal(propertyTypes.normalizePropertyTypeUi("VILLA"), "Home / Villa");
assert.equal(propertyTypes.normalizePropertyTypeUi("Flat"), "Apartment");
assert.equal(propertyTypes.normalizePropertyTypeUi("Independent House"), "Home / Villa");
assert.equal(propertyTypes.formatCanonicalTypeLabel("APARTMENT", "Builder Floor"), "Builder Floor");
assert.equal(propertyTypes.formatCanonicalTypeLabel("APARTMENT", "Studio Apartment"), "Studio Apartment");

// 2. Runtime execution of buyerSearchUrl.ts (All-India defaults, all 4 purposes, combined filters, legacy URL stripping)
const buyerSearchUrl = loadTsModule("src/lib/buyerSearchUrl.ts");

const emptyParsed = buyerSearchUrl.parseUrlSearchState(new URLSearchParams(""));
assert.equal(emptyParsed.purpose, "Buy");
assert.equal(emptyParsed.state, "");
assert.equal(emptyParsed.district, "");
assert.equal(emptyParsed.city, "");
assert.equal(emptyParsed.locality, "");
assert.equal(emptyParsed.propertyType, "All property types");

const legacyParsed = buyerSearchUrl.parseUrlSearchState(new URLSearchParams("locality=All+Chennai"));
assert.equal(legacyParsed.locality, "");

for (const purpose of ["Buy", "Rent", "Resale", "Lease"]) {
  const sp = new URLSearchParams(`purpose=${purpose}&state=Tamil+Nadu&district=Chennai&type=Home+%2F+Villa&minPrice=7500000&maxPrice=12500000&furnished=furnished&status=ready&sort=price_asc&page=2`);
  const parsed = buyerSearchUrl.parseUrlSearchState(sp);
  assert.equal(parsed.purpose, purpose);
  assert.equal(parsed.state, "Tamil Nadu");
  assert.equal(parsed.district, "Chennai");
  assert.equal(parsed.propertyType, "Home / Villa");
  assert.deepEqual(parsed.furnishing, ["Fully Furnished"]);
  assert.deepEqual(parsed.badges, ["Ready to Move"]);
  assert.equal(parsed.sort, "price-asc");
  assert.equal(parsed.page, 2);
}

const builtCombo = buyerSearchUrl.buildListingSearchFromUi({
  purpose: "Buy",
  propertyType: "Home / Villa",
  state: "Tamil Nadu",
  district: "Chennai",
  locality: "",
  query: "3 BHK Villa",
  bedrooms: 3,
  budget: "75l-1.25cr",
  badges: ["Ready to Move"],
  furnishing: ["Fully Furnished"],
  sort: "price-asc",
});
assert.equal(builtCombo.deal, "BUY");
assert.equal(builtCombo.property_type, "HOME_VILLA");
assert.equal(builtCombo.state, "Tamil Nadu");
assert.equal(builtCombo.district, "Chennai");
assert.equal(builtCombo.q, "3 BHK Villa");
assert.equal(builtCombo.bedrooms, 3);
assert.equal(builtCombo.min_price_paise, 750000000);
assert.equal(builtCombo.max_price_paise, 1250000000);
assert.equal(builtCombo.construction_status, "READY_TO_MOVE");
assert.equal(builtCombo.furnishing, "FURNISHED");
assert.equal(builtCombo.sort, "price_asc");

const builtEmpty = buyerSearchUrl.buildListingSearchFromUi({
  purpose: "Buy",
  propertyType: "All property types",
  state: "",
  district: "",
  locality: "",
  query: "",
  budget: "any",
  badges: [],
  furnishing: [],
  sort: "recommended",
});
assert.equal(builtEmpty.state, undefined);
assert.equal(builtEmpty.district, undefined);
assert.equal(builtEmpty.city, undefined);
assert.equal(builtEmpty.locality, undefined);
assert.equal(builtEmpty.q, undefined);

// 3. Runtime verification of userLocationStore + privacy + logout clearing
function mkStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}
const listeners = [];
globalThis.window = {
  localStorage: mkStorage(),
  sessionStorage: mkStorage(),
  dispatchEvent: () => {},
  addEventListener: (_e, fn) => listeners.push(fn),
  removeEventListener: () => {},
  setInterval: () => 0,
  clearInterval: () => {},
};
globalThis.localStorage = globalThis.window.localStorage;
globalThis.sessionStorage = globalThis.window.sessionStorage;

const sessionMod = loadTsModule("src/lib/api/session.ts");
const locStore = loadTsModule("src/lib/userLocationStore.ts");
const profileMod = loadTsModule("src/lib/profile.ts");

sessionMod.saveSession({
  token: "tok-u1",
  userId: 101,
  role: "BUYER",
  displayName: "Buyer One",
  expiresAt: Date.now() + 600_000,
});
locStore.setCachedUserLocation({
  user_id: 101,
  locality: "Indiranagar",
  city: "Bengaluru",
  state: "Karnataka",
  country: "India",
  location_source: "GPS",
  permission_status: "GRANTED",
  is_verified: true,
});
assert.equal(locStore.formatShortUserLocation(locStore.getCachedUserLocation()), "Indiranagar, Bengaluru");

// Cross-user isolation in storage
sessionMod.saveSession({
  token: "tok-u2",
  userId: 202,
  role: "BUYER",
  displayName: "Buyer Two",
  expiresAt: Date.now() + 600_000,
});
assert.equal(locStore.getCachedUserLocation(), null);

// Logout clears cached location and skip flag across storages
locStore.markLocationOnboardingSkipped(202);
assert.equal(locStore.isLocationOnboardingSkipped(202), true);
profileMod.clearProfile();
assert.equal(locStore.getCachedUserLocation(), null);
assert.equal(locStore.isLocationOnboardingSkipped(202), false);

// 4. Verify zero Chennai defaults across BuyerSearchPage, FullFiltersModal, SearchPanel, profile.ts
const bspSrc = fs.readFileSync(path.join(ROOT, "src/components/property/BuyerSearchPage.tsx"), "utf8");
assert.ok(!bspSrc.includes("city: 'Chennai'"));
assert.ok(bspSrc.includes("StateDistrictFilter"));
assert.ok(bspSrc.includes("getSearchSuggestions"));
assert.ok(bspSrc.includes("ArrowDown"));

const ffmSrc = fs.readFileSync(path.join(ROOT, "src/components/property/FullFiltersModal.tsx"), "utf8");
assert.ok(!ffmSrc.includes("city: 'Chennai'"));
assert.ok(ffmSrc.includes("StateDistrictFilter"));
assert.ok(ffmSrc.includes("All India"));

const spSrc = fs.readFileSync(path.join(ROOT, "src/components/home/SearchPanel.tsx"), "utf8");
assert.ok(spSrc.includes("getSearchSuggestions"));
assert.ok(spSrc.includes("ArrowDown"));
assert.ok(!spSrc.includes("Search properties in Chennai"));

// 5. Website User Location Capture flow components (native browser prompt, no mandatory onboarding)
const modalSrc = fs.readFileSync(path.join(ROOT, "src/components/location/LocationCaptureModal.tsx"), "utf8");
assert.ok(!modalSrc.includes("Where are you looking from?"));
assert.ok(modalSrc.includes("Select your location"));
assert.ok(modalSrc.includes("Use my current location"));
assert.ok(modalSrc.includes("Enter location manually"));
assert.ok(modalSrc.includes("navigator.geolocation"));

const loginSrc = fs.readFileSync(path.join(ROOT, "src/app/login/page.tsx"), "utf8");
assert.ok(!loginSrc.includes("LocationCaptureContent") && !loginSrc.includes("'location'"));

const nativePromptSrc = fs.readFileSync(path.join(ROOT, "src/components/location/NativeLocationPrompt.tsx"), "utf8");
assert.ok(nativePromptSrc.includes("navigator.geolocation.getCurrentPosition"));
assert.ok(nativePromptSrc.includes("navigator.permissions"));

const homeSrc = fs.readFileSync(path.join(ROOT, "src/app/page.tsx"), "utf8");
assert.ok(homeSrc.includes("<NativeLocationPrompt"));

console.log("ALL Restamp-Website Global Search & Location assertions PASSED (including runtime TS execution).");
