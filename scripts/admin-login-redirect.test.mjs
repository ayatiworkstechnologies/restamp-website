import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadTsModule } from './_tsLoader.mjs';

const { sanitizeAdminRedirect } = loadTsModule('src/lib/adminRedirect.ts');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// External & unsafe redirect inputs must fall back to /admin
for (const bad of [
  null,
  undefined,
  '',
  '   ',
  'https://external.com',
  'http://external.com/admin',
  '//external.com',
  '//external.com/admin',
  '/\\external.com',
  '\\external.com',
  '/admin\\evil',
  'javascript:alert(1)',
  'data:text/html,<script>alert(1)</script>',
  'admin-dashboard',
  '/admin\r\nLocation: https://evil.com',
  '/admin/login',
  '/admin-login',
  '/admin/login?redirect=/admin',
]) {
  assert.equal(sanitizeAdminRedirect(bad), '/admin', `Expected /admin for unsafe input: ${JSON.stringify(bad)}`);
}

// Safe internal relative paths must be preserved
assert.equal(sanitizeAdminRedirect('/admin'), '/admin');
assert.equal(sanitizeAdminRedirect('/admin-dashboard'), '/admin-dashboard');
assert.equal(
  sanitizeAdminRedirect('/admin-dashboard/subscriptions/payments?tab=invoices#latest'),
  '/admin-dashboard/subscriptions/payments?tab=invoices#latest',
);
assert.equal(sanitizeAdminRedirect('  /admin-dashboard/properties  '), '/admin-dashboard/properties');

// Both /admin/login and /admin-login share the guarded form
const adminLoginSrc = readFileSync(join(root, 'src/app/admin/login/page.tsx'), 'utf8');
const adminLoginAliasSrc = readFileSync(join(root, 'src/app/admin-login/page.tsx'), 'utf8');
assert.ok(adminLoginSrc.includes('sanitizeAdminRedirect(searchParams.get(\'redirect\'))'));
assert.ok(!adminLoginSrc.includes("searchParams.get('redirect') || '/admin'"));
assert.ok(adminLoginAliasSrc.includes("from '../admin/login/page'"));

// LocationCaptureModal must not expose developer/localhost instructions to users
const locSrc = readFileSync(join(root, 'src/components/location/LocationCaptureModal.tsx'), 'utf8');
for (const forbidden of ['127.0.0.1', 'localhost', 'NEXT_PUBLIC_API_URL', 'restart next dev', 'restart the dev server']) {
  assert.equal(locSrc.includes(forbidden), false, `LocationCaptureModal still contains ${forbidden}`);
}

// .env.example must point to production API URL
const envEx = readFileSync(join(root, '.env.example'), 'utf8');
assert.match(envEx, /^NEXT_PUBLIC_API_URL=https:\/\/api\.restamp\.in\s*$/m);

console.log('admin-login-redirect.test.mjs: all assertions passed');
