import assert from 'node:assert/strict';
import { loadTsModule } from './_tsLoader.mjs';

const {
  buildAddPropertyPayload,
  buildUpdatePropertyPayload,
  collectFormSnapshot,
  createEmptyAddPropertyForm,
  normalizeDraftSnapshot,
  toEditForm,
  validateAddPropertyStep,
} = loadTsModule('src/lib/ownerAddPropertyCore.ts');
const {
  contactActionLabel,
  contactPartyTitle,
  contactRoleLabel,
  formatPostedByBadge,
  MEDIATOR_DISCLOSURE_TEXT,
  POSTED_AS_OPTIONS,
} = loadTsModule('src/lib/propertyClassification.ts');

let passed = 0;
const check = (name, fn) => {
  fn();
  passed += 1;
  console.log(`ok - ${name}`);
};

function createValidStep1Form(postedAs) {
  const form = createEmptyAddPropertyForm();
  form.postedAs = postedAs;
  form.lookingTo = 'Rent';
  form.category = 'Residential';
  form.propertyType = 'Apartment';
  form.bhk = '3 BHK';
  form.contactPhone = '+91 98765 43210';
  return form;
}

check('create mode requires mandatory postedAs selection on Step 1', () => {
  const form = createEmptyAddPropertyForm();
  form.propertyType = 'Apartment';
  form.bhk = '2 BHK';
  form.contactPhone = '+91 98765 43210';

  const errs = validateAddPropertyStep(1, form, { isEditing: false });
  assert.equal(errs.postedAs, 'Please select whether you are posting as Owner or Mediator');

  form.postedAs = 'MEDIATOR';
  const okErrs = validateAddPropertyStep(1, form, { isEditing: false });
  assert.equal(okErrs.postedAs, undefined);
});

check('switching OWNER and MEDIATOR preserves prefilled contactPhone in payload', () => {
  const form = createValidStep1Form('OWNER');
  form.location.locality = 'Adyar';
  form.location.city = 'Chennai';
  form.location.district = 'Chennai';
  form.location.state = 'Tamil Nadu';
  form.location.pincode = '600020';
  form.carpetArea = '1200';
  form.totalFloors = '4';
  form.floorOn = '2';
  form.rent = '25000';

  assert.equal(buildAddPropertyPayload(form).posted_as, 'OWNER');
  form.postedAs = 'MEDIATOR';
  const mediatorPayload = buildAddPropertyPayload(form);
  assert.equal(mediatorPayload.posted_as, 'MEDIATOR');
  assert.equal(mediatorPayload.contact_phone, '+91 98765 43210');
});

check('update payload never includes posted_as (immutable after creation)', () => {
  const form = toEditForm({
    listing_id: 42,
    posted_as: 'MEDIATOR',
    title: '3 BHK Home',
    transaction_type: 'BUY',
    property_type: 'VILLA',
    price_paise: 850000000,
    price_period: 'TOTAL',
    price_display: '₹85 L',
    construction_status: 'READY_TO_MOVE',
    verification_status: 'VERIFIED',
    listing_status: 'AVAILABLE',
    description: null,
    locality: 'Anna Nagar',
    city: 'Chennai',
    pincode: '600040',
    address_line: null,
    bedrooms: 3,
    bathrooms: 3,
    area_value: 1500,
    area_unit: 'sqft',
    contact_phone: '+919123456789',
    cover_image_url: null,
  });

  assert.equal(form.postedAs, 'MEDIATOR');
  assert.equal(form.contactPhone, '+919123456789');
  const updateErrs = validateAddPropertyStep(1, form, { isEditing: true });
  assert.equal(updateErrs.postedAs, undefined);

  const patch = buildUpdatePropertyPayload(form);
  assert.equal('posted_as' in patch, false);
  assert.equal(patch.contact_phone, '+919123456789');
});

check('draft snapshot saves and restores postedAs alongside phone', () => {
  const form = createValidStep1Form('MEDIATOR');
  const snapshot = collectFormSnapshot(form);
  const restored = normalizeDraftSnapshot({ form: snapshot, step: 2 });
  assert.ok(restored);
  assert.equal(restored.step, 2);
  assert.equal(restored.form.postedAs, 'MEDIATOR');
  assert.equal(restored.form.contactPhone, '+91 98765 43210');

  const mobileRestored = normalizeDraftSnapshot({
    currentStep: 3,
    posted_as: 'OWNER',
    propertyType: 'Villa',
    phoneNumber: '+919000011111',
  });
  assert.ok(mobileRestored);
  assert.equal(mobileRestored.form.postedAs, 'OWNER');
  assert.equal(mobileRestored.form.contactPhone, '+919000011111');
});

check('classification badges and labels match business specification', () => {
  assert.equal(POSTED_AS_OPTIONS.length, 2);
  assert.equal(formatPostedByBadge('OWNER'), 'POSTED BY OWNER');
  assert.equal(formatPostedByBadge('MEDIATOR'), 'POSTED BY MEDIATOR');
  assert.equal(contactRoleLabel('OWNER'), 'Owner');
  assert.equal(contactRoleLabel('MEDIATOR'), 'Mediator');
  assert.equal(contactPartyTitle('OWNER'), 'Owner Details');
  assert.equal(contactPartyTitle('MEDIATOR'), 'Mediator Details');
  assert.equal(contactActionLabel('OWNER'), 'Contact Owner');
  assert.equal(contactActionLabel('MEDIATOR'), 'Contact Mediator');
  assert.match(MEDIATOR_DISCLOSURE_TEXT, /Listed by a Mediator on behalf of the owner/i);
});

console.log(`posted-as-classification.test.mjs: ${passed} checks passed`);
