import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const modalSrc = fs.readFileSync(path.join(ROOT, 'src/components/subscriptions/PlanConfirmationModal.tsx'), 'utf8');
const buyerSrc = fs.readFileSync(path.join(ROOT, 'src/app/plans/page.tsx'), 'utf8');
const ownerSrc = fs.readFileSync(path.join(ROOT, 'src/app/owner/payment/page.tsx'), 'utf8');

// 1. Reusable floating modal design, accessibility & scroll lock
assert.ok(modalSrc.includes('role="dialog"'), 'Modal must expose role="dialog"');
assert.ok(modalSrc.includes('aria-modal="true"'), 'Modal must expose aria-modal="true"');
assert.ok(modalSrc.includes("document.body.style.overflow = 'hidden'"), 'Modal must lock body scroll while open');
assert.ok(modalSrc.includes('document.body.style.overflow = prevOverflow'), 'Modal must restore body scroll on close');
assert.ok(modalSrc.includes("e.key === 'Escape' && !busy"), 'Escape key must close modal when not busy');
assert.ok(modalSrc.includes('onClick={() => {\n        if (!busy) onClose();\n      }}') || /onClick=\{\(\) => \{\s*if \(!busy\) onClose\(\);\s*\}\}/.test(modalSrc), 'Clicking backdrop must close modal');
assert.ok(modalSrc.includes('onClick={(e) => e.stopPropagation()}'), 'Clicking inside modal must not close it');
assert.ok(modalSrc.includes('data-testid="plan-modal-close-btn"'), 'Modal must have top-right close button');
assert.ok(modalSrc.includes('data-testid="plan-modal-cancel-btn"'), 'Modal must have Cancel button');
assert.ok(modalSrc.includes("'Activate Free Plan'"), 'Free plan modal must show Activate Free Plan');
assert.ok(modalSrc.includes("'Proceed to Payment'"), 'Paid plan modal must show Proceed to Payment');
assert.ok(modalSrc.includes("Free (₹0)"), 'Free plan price must display Free (₹0)');
assert.ok(!modalSrc.includes('activateFreePlan'), 'Modal itself must NOT trigger activation API');
assert.ok(!modalSrc.includes('startCCAvenueCheckout'), 'Modal itself must NOT trigger checkout API');
assert.ok(modalSrc.includes('disabled={busy}'), 'Buttons must disable while submitting');
assert.ok(modalSrc.includes('mrpRupees'), 'Modal must render MRP when available');
assert.ok(modalSrc.includes('billingCycleLabel'), 'Modal must render billing cycle label');
assert.ok(modalSrc.includes('plan.features.map'), 'Modal must render Admin features dynamically');

// 2. Buyer /plans page uses shared modal (no inline embedded confirmation box)
assert.ok(buyerSrc.includes('<PlanConfirmationModal'), '/plans must render PlanConfirmationModal');
assert.ok(buyerSrc.includes('open={Boolean(selected)}'), 'Buyer modal starts closed until user selects a plan');
assert.ok(!buyerSrc.includes('Confirm {selected.name}'), 'Old embedded Buyer confirmation box must be removed');
assert.ok(buyerSrc.includes('confirmInFlightRef'), 'Buyer confirm must guard against duplicate clicks');
assert.ok(buyerSrc.includes("await activateFreePlan('BUYER', selected.code)"), 'Buyer free confirm reuses backend API');
assert.ok(buyerSrc.includes('await startCCAvenueCheckout('), 'Buyer paid confirm reuses CCAvenue checkout');
assert.ok(buyerSrc.includes('disabled={isCurrent}'), 'Buyer Current plan stays disabled');
assert.ok(buyerSrc.includes('data-testid="buyer-skip-payment-btn"'), 'Buyer Skip for Now preserved');
const buyerChoose = buyerSrc.match(/const choose = [\s\S]*?\n  \};/);
assert.ok(buyerChoose, 'Buyer choose handler must exist');
assert.ok(!buyerChoose[0].includes('activateFreePlan'), 'Opening Buyer modal must NOT activate free plan');
assert.ok(!buyerChoose[0].includes('startCCAvenueCheckout'), 'Opening Buyer modal must NOT start checkout');

// 3. Owner /owner/payment page uses shared modal (no embedded right-hand summary box)
assert.ok(ownerSrc.includes('<PlanConfirmationModal'), '/owner/payment must render PlanConfirmationModal');
assert.ok(ownerSrc.includes('open={Boolean(selectedPlan)}'), 'Owner modal starts closed until user selects a plan');
assert.ok(!ownerSrc.includes('lg:col-span-4'), 'Old embedded Owner right-hand payment box must be removed');
assert.ok(ownerSrc.includes('isSubmittingRef'), 'Owner confirm must guard against duplicate clicks');
assert.ok(ownerSrc.includes("await activateFreePlan('OWNER', selectedPlan.id)"), 'Owner free confirm reuses backend API');
assert.ok(ownerSrc.includes('await startCCAvenueCheckout('), 'Owner paid confirm reuses CCAvenue checkout');
assert.ok(ownerSrc.includes('isCurrent') && ownerSrc.includes("? 'Active'"), 'Owner Active plan stays greyed out/disabled');
assert.ok(ownerSrc.includes('data-testid="owner-skip-payment-btn"'), 'Owner Skip for Now preserved');
assert.ok(ownerSrc.includes('!isReturningOwner'), 'Onboarding pill check preserved for returning owners');
const ownerOpen = ownerSrc.match(/const openModal = [\s\S]*?\n  \};/);
assert.ok(ownerOpen, 'Owner openModal handler must exist');
assert.ok(!ownerOpen[0].includes('activateFreePlan'), 'Opening Owner modal must NOT activate free plan');
assert.ok(!ownerOpen[0].includes('startCCAvenueCheckout'), 'Opening Owner modal must NOT start checkout');

// 4. No hardcoded plan codes or prices in either page or modal
for (const [name, src] of [['modal', modalSrc], ['buyer', buyerSrc], ['owner', ownerSrc]]) {
  assert.ok(!src.includes('RESTAMP_OWNER_FREE'), `${name} must not hardcode RESTAMP_OWNER_FREE`);
  assert.ok(!src.includes('RESTAMP_BUYER_FREE'), `${name} must not hardcode RESTAMP_BUYER_FREE`);
}

console.log('plan-confirmation-modal.test.mjs: all assertions passed');
