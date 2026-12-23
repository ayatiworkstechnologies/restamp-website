// Focused regression tests for src/lib/ownerAddPropertyCore.ts (property age
// band + area handling). Plain Node: run with
//   node scripts/owner-add-property-core.test.mjs
// Node 22 strips the module's type-only imports/annotations natively.
import assert from 'node:assert/strict';
import { loadTsModule } from './_tsLoader.mjs';

const {
  COMMERCIAL_TYPES,
  PROPERTY_AGE_OPTIONS,
  RESIDENTIAL_TYPES,
  areaFieldError,
  buildAddPropertyPayload,
  buildUpdatePropertyPayload,
  createEmptyAddPropertyForm,
  isValidOwnerPhone,
  normalizePropertyAgeLabel,
  parseWholeArea,
  toEditForm,
  validateAddPropertyStep,
} = loadTsModule('src/lib/ownerAddPropertyCore.ts');

const CANONICAL = ['0–1 Year', '1–5 Years', '5–10 Years', '10+ Years'];
let passed = 0;
const check = (name, fn) => {
  fn();
  passed += 1;
  console.log(`ok - ${name}`);
};

function sellForm(overrides = {}) {
  const form = createEmptyAddPropertyForm();
  Object.assign(form, {
    lookingTo: 'Sell',
    category: 'Residential',
    propertyType: 'Villa',
    bedrooms: '3',
    bathrooms: '3',
    carpetArea: '2300',
    builtUpArea: '300',
    superBuiltUpArea: '900',
    totalFloors: '3',
    floorOn: '2',
    rent: '9888772',
    description: 'Spacious villa close to the main road.',
    ...overrides,
  });
  form.location = {
    ...form.location,
    state: 'Tamil Nadu',
    stateCode: 'TN',
    district: 'Chennai',
    city: 'Chennai',
    locality: 'Velachery',
    pincode: '600042',
  };
  return form;
}

function listingDetail(overrides = {}) {
  return {
    listing_id: 1,
    title: '3 BHK Villa',
    transaction_type: 'BUY',
    property_type: 'VILLA',
    property_subtype: 'Villa',
    price_paise: 988877200,
    price_period: 'TOTAL',
    construction_status: 'UNDER_CONSTRUCTION',
    locality: 'Velachery',
    city: 'Chennai',
    district: 'Chennai',
    state: 'Tamil Nadu',
    state_code: 'TN',
    pincode: '600042',
    area_value: 2300,
    built_up_area: 300,
    super_built_up_area: 900,
    total_floors: 3,
    floor_on: '2',
    property_age_band: '5–10 Years',
    amenities: [],
    property_features: [],
    other_rooms: [],
    photos: [],
    images: [],
    rent_terms: null,
    ...overrides,
  };
}

// --- property age band -----------------------------------------------------

check('payload emits the canonical label for every age option', () => {
  assert.deepEqual([...PROPERTY_AGE_OPTIONS], CANONICAL);
  for (const label of CANONICAL) {
    assert.equal(buildAddPropertyPayload(sellForm({ propertyAge: label })).property_age_band, label);
  }
});

check('the reported failing value 5_10 is never sent as a code', () => {
  const payload = buildAddPropertyPayload(sellForm({ propertyAge: '5–10 Years' }));
  assert.equal(payload.property_age_band, '5–10 Years');
  assert.notEqual(payload.property_age_band, '5_10');
});

check('hyphen spellings and legacy codes normalise to canonical labels', () => {
  const cases = {
    '0-1 Year': '0–1 Year', '1-5 Years': '1–5 Years', '5-10 Years': '5–10 Years',
    '0_1': '0–1 Year', '1_5': '1–5 Years', '5_10': '5–10 Years', '10_PLUS': '10+ Years',
  };
  for (const [input, expected] of Object.entries(cases)) {
    assert.equal(normalizePropertyAgeLabel(input), expected, input);
  }
});

check('empty age sends null; unknown non-empty age is passed through, never dropped', () => {
  assert.equal(buildAddPropertyPayload(sellForm({ propertyAge: '' })).property_age_band, null);
  assert.equal(normalizePropertyAgeLabel(null), '');
  assert.equal(normalizePropertyAgeLabel('Brand new'), 'Brand new');
});

check('edit form is populated from the backend canonical value', () => {
  for (const label of CANONICAL) {
    const form = toEditForm(listingDetail({ property_age_band: label }));
    assert.equal(form.propertyAge, label);
    assert.ok(PROPERTY_AGE_OPTIONS.includes(form.propertyAge), 'chip must show as selected');
  }
  assert.equal(toEditForm(listingDetail({ property_age_band: null })).propertyAge, '');
});

check('editing and saving preserves the stored property age', () => {
  for (const label of CANONICAL) {
    const form = toEditForm(listingDetail({ property_age_band: label }));
    assert.equal(buildUpdatePropertyPayload(form).property_age_band, label);
  }
});

// --- areas (backend integer fields) -----------------------------------------

check('whole-number areas are sent unchanged as integers', () => {
  const p = buildAddPropertyPayload(sellForm());
  assert.equal(p.area_value, 2300);
  assert.equal(p.built_up_area, 300);
  assert.equal(p.super_built_up_area, 900);
  for (const v of [p.area_value, p.built_up_area, p.super_built_up_area]) assert.ok(Number.isInteger(v));
});

check('decimal areas are rejected by validation with an explicit message', () => {
  const errors = validateAddPropertyStep(3, sellForm({ carpetArea: '2300.5', builtUpArea: '300.25', superBuiltUpArea: '900.9' }));
  assert.match(errors.carpetArea, /whole sq\.ft/);
  assert.match(errors.builtUpArea, /whole sq\.ft/);
  assert.match(errors.superBuiltUpArea, /whole sq\.ft/);
  assert.equal(validateAddPropertyStep(3, sellForm()).carpetArea, undefined);
});

check('decimal areas are never rounded into the payload', () => {
  assert.equal(parseWholeArea('300.5'), null);
  assert.equal(parseWholeArea('300'), 300);
  assert.equal(parseWholeArea(''), null);
  assert.equal(parseWholeArea('0'), null);
  const p = buildAddPropertyPayload(sellForm({ builtUpArea: '300.5' }));
  assert.equal(p.built_up_area, null);
});

check('area validation keeps the existing required / range rules', () => {
  assert.match(areaFieldError('', 'carpet area', true), /valid carpet area/);
  assert.equal(areaFieldError('', 'built-up area', false), null);
  assert.match(areaFieldError('0', 'built-up area', false), /valid built-up area/);
  assert.match(areaFieldError('abc', 'built-up area', false), /valid built-up area/);
  assert.match(areaFieldError('4294967296', 'built-up area', false), /valid built-up area/);
});

// --- contract audit additions -----------------------------------------------

check('isValidOwnerPhone rejects +91 numbers whose 10-digit core starts with 0-5', () => {
  assert.equal(isValidOwnerPhone('9876543210'), true);
  assert.equal(isValidOwnerPhone('+919876543210'), true);
  assert.equal(isValidOwnerPhone('+14155552671'), true);
  assert.equal(isValidOwnerPhone('+911234567890'), false);
  assert.equal(isValidOwnerPhone('911234567890'), false);
  assert.equal(isValidOwnerPhone('1234567890'), false);
});

check('address and location field limits are validated explicitly without silent truncation', () => {
  const form = sellForm();
  form.location.houseNo = 'H'.repeat(101);
  form.location.societyName = 'S'.repeat(256);
  form.location.subLocality = 'U'.repeat(256);
  form.location.locality = 'L'.repeat(256);
  form.location.district = 'D'.repeat(256);
  form.location.state = 'T'.repeat(101);
  form.location.landmark = 'M'.repeat(256);
  const errors = validateAddPropertyStep(2, form, { isEditing: true });
  assert.match(errors.houseNo, /100/);
  assert.match(errors.societyName, /255/);
  assert.match(errors.subLocality, /255/);
  assert.match(errors.locality, /255/);
  assert.match(errors.district, /255/);
  assert.match(errors.state, /100/);
  assert.match(errors.landmark, /255/);
  assert.match(errors.addressLine, /500/);

  const combinedOnly = sellForm();
  combinedOnly.location.houseNo = 'H'.repeat(100);
  combinedOnly.location.societyName = 'S'.repeat(255);
  combinedOnly.location.subLocality = 'U'.repeat(255);
  const combinedErrors = validateAddPropertyStep(2, combinedOnly, { isEditing: true });
  assert.equal(combinedErrors.houseNo, undefined);
  assert.equal(combinedErrors.societyName, undefined);
  assert.equal(combinedErrors.subLocality, undefined);
  assert.match(combinedErrors.addressLine, /500/);
  // buildAddPropertyPayload does not silently chop off locality/city/state
  const p = buildAddPropertyPayload(combinedOnly);
  assert.ok(p.address_line.endsWith('Velachery, Chennai, Tamil Nadu'));
});

check('coveredParking and openParking are explicitly validated (0..99), never silently clamped', () => {
  const form = sellForm({ coveredParking: 100, openParking: -1 });
  form.photos = [{ id: '1', category: 'Living Room', previewUrl: 'https://t.test/1.jpg', isCover: true }];
  const errors = validateAddPropertyStep(5, form);
  assert.match(errors.coveredParking, /0 and 99/);
  assert.match(errors.openParking, /0 and 99/);
  const p = buildAddPropertyPayload(form);
  assert.equal(p.covered_parking, 100);
  assert.equal(p.open_parking, -1);
});

check('all residential and commercial property types map to valid backend enums', () => {
  const allowed = new Set(['APARTMENT', 'VILLA', 'HOUSE', 'COMMERCIAL', 'PLOT', 'AGRICULTURAL_LAND']);
  for (const pt of RESIDENTIAL_TYPES) {
    const p = buildAddPropertyPayload(sellForm({ category: 'Residential', propertyType: pt }));
    assert.ok(allowed.has(p.property_type), `invalid residential enum for ${pt}: ${p.property_type}`);
  }
  for (const pt of COMMERCIAL_TYPES) {
    const p = buildAddPropertyPayload(sellForm({ category: 'Commercial', propertyType: pt }));
    assert.equal(p.property_type, 'COMMERCIAL');
    assert.equal(p.property_subtype, pt);
  }
});

check('BUY/Resale always sends rent_terms: null; RENT/Lease sends populated rent_terms', () => {
  for (const lookingTo of ['New', 'Resale']) {
    const form = sellForm({
      lookingTo,
      securityDeposit: '50000',
      maintenance: '2000',
      maintenanceFreq: 'Monthly',
    });
    const p = buildAddPropertyPayload(form);
    assert.equal(p.rent_terms, null);
    assert.equal(p.price_period, 'TOTAL');
  }
  for (const lookingTo of ['Rent', 'Lease']) {
    const form = sellForm({
      lookingTo,
      securityDeposit: '50000',
      maintenance: '2000',
      maintenanceFreq: 'Monthly',
      availableFrom: 'Within 2 Months',
      tenantPref: 'Family',
      lockInPeriod: '6 Months',
      agreementDuration: '11 Months',
      negotiable: 'Yes',
    });
    const p = buildAddPropertyPayload(form);
    assert.equal(p.price_period, lookingTo === 'Rent' ? 'MONTHLY' : 'TOTAL');
    assert.deepEqual(p.rent_terms, {
      security_deposit_rupees: 50000,
      maintenance_rupees: 2000,
      maintenance_period: 'Monthly',
      is_negotiable: true,
      available_from: 'Within 2 Months',
      tenant_preference: 'Family',
      lock_in_months: 6,
      agreement_months: 11,
    });
  }
});

check('legacy listing without coordinates omits latitude/longitude on PATCH', () => {
  const form = toEditForm(listingDetail({ latitude: null, longitude: null }));
  assert.equal(validateAddPropertyStep(2, form, { isEditing: true }).mapLocation, undefined);
  const p = buildUpdatePropertyPayload(form);
  assert.equal('latitude' in p, false);
  assert.equal('longitude' in p, false);
});

check('editing residential listing with bedrooms=0 preserves 0 without requiring BHK change', () => {
  const form = toEditForm(listingDetail({ property_type: 'APARTMENT', property_subtype: 'Studio Apartment', bedrooms: 0 }));
  assert.equal(form.bedrooms, '0');
  assert.equal(form.bhk, '');
  const errs = validateAddPropertyStep(1, form, { isEditing: true });
  assert.equal(errs.bhk, undefined);
  const p = buildUpdatePropertyPayload(form);
  assert.equal(p.bedrooms, 0);
});

console.log(`owner-add-property-core.test.mjs: ${passed} checks passed`);
