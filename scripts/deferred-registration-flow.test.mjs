import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const loginSrc = fs.readFileSync(path.join(ROOT, 'src/app/login/page.tsx'), 'utf8');
const authApiSrc = fs.readFileSync(path.join(ROOT, 'src/lib/api/auth.ts'), 'utf8');

// 1. Neither "Back to home" nor "Administrator Console Login" exists anywhere on /login
assert.ok(!/back to home/i.test(loginSrc), 'Back to home must be completely removed from /login');
assert.ok(!loginSrc.includes('back-to-home-btn'), 'back-to-home-btn must be removed from /login');
assert.ok(!loginSrc.includes('handleBackToHome'), 'handleBackToHome must be removed from /login');
assert.ok(!/administrator console login/i.test(loginSrc), 'Administrator Console Login must be completely removed from /login');
assert.ok(!loginSrc.includes('admin-console-login-link'), 'admin-console-login-link must be removed from /login');
assert.ok(!loginSrc.includes('href="/admin-login"'), 'No rendered /admin-login link may remain on /login');

// 2. Direct /admin-login route remains intact
assert.ok(fs.existsSync(path.join(ROOT, 'src/app/admin-login/page.tsx')), '/admin-login route must remain intact');
assert.ok(fs.existsSync(path.join(ROOT, 'src/app/admin/login/page.tsx')), '/admin/login route must remain intact');

// 3. Deferred account creation contract in auth.ts
assert.ok(authApiSrc.includes('if (res.requires_registration && res.registration_token)'));
assert.ok(authApiSrc.includes("apiPost<CompleteEmailRegistrationOut>(\n    '/auth/email/complete-registration'") ||
  authApiSrc.includes("'/auth/email/complete-registration'"));
const verifyBlock = authApiSrc.match(/if \(res\.requires_registration && res\.registration_token\) \{[\s\S]*?return \{ status: 'needs_registration', pending \};/);
assert.ok(verifyBlock, 'verifyEmailOtp must branch on requires_registration');
assert.ok(!verifyBlock[0].includes('saveSession('), 'verifyEmailOtp must NOT save a session for new emails');
assert.ok(!verifyBlock[0].includes('fetchMe('), 'verifyEmailOtp must NOT fetch /auth/me for uncreated users');
assert.ok(authApiSrc.includes('Date.now() >= parsed.expiresAt'), 'getPendingRegistration must enforce TTL expiry');

// 4. Login page uses completeEmailRegistration for deferred signup and handles 401/409
assert.ok(loginSrc.includes('await completeEmailRegistration('));
assert.ok(loginSrc.includes("err.code === 'REGISTRATION_TOKEN_EXPIRED'"));
assert.ok(loginSrc.includes("err.code === 'PHONE_ALREADY_REGISTERED'"));
assert.ok(loginSrc.includes("window.addEventListener('popstate'"), 'Must handle browser Back cleanly');
assert.ok(loginSrc.includes('getPendingRegistration()'), 'Must restore valid pending registration on refresh');

// 5. Role selection is removed from registration; every new user lands on / with both roles & Free Plans
assert.ok(!loginSrc.includes('role="radiogroup"'), 'Registration must not show a Buyer/Owner role selector');
assert.ok(!loginSrc.includes('Choose your starting role'), 'Registration must not prompt for a starting role');
assert.ok(loginSrc.includes("router.replace('/')"), 'New registration must redirect directly to Buyer Homepage (/)');
assert.ok(!loginSrc.includes('ALL_ROLE_TABS'), 'Unused role tab list must be removed from registration');

console.log('deferred-registration-flow.test.mjs: all assertions passed');
