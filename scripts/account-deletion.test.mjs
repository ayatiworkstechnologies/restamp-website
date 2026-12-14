// Regression & contract checks for Website Account Deletion (/account-deletion & /profile).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

const pageSrc = read('src/app/account-deletion/page.tsx');
assert.doesNotMatch(pageSrc, /redirect\s*\(/, 'Account deletion page must NOT redirect to privacy-policy');
assert.match(pageSrc, /AccountDeletionClient/, 'Must render interactive AccountDeletionClient');
assert.match(pageSrc, /Restamp/, 'Must reference Restamp');
assert.match(pageSrc, /bundleId/, 'Must display Android package identifier');
assert.match(pageSrc, /Indian tax, GST, and accounting laws/, 'Must state accurate tax & GST retention disclosure without unverified legal claims');
assert.doesNotMatch(pageSrc, /8 years|3 years/, 'Must not publish unverified 8-year / 3-year legal mandates');

const clientSrc = read('src/components/legal/AccountDeletionClient.tsx');
assert.match(clientSrc, /requestExternalAccountDeletion/);
assert.match(clientSrc, /confirmExternalAccountDeletion/);
assert.match(clientSrc, /getAccountDeletionStatus/);
assert.match(clientSrc, /inFlightRef/);
assert.match(clientSrc, /DELETE/);

const profileSrc = read('src/app/profile/page.tsx');
assert.match(profileSrc, /DeleteAccountDialog/);
assert.match(profileSrc, /delete-account-btn/);
assert.match(profileSrc, /emailVerified/, 'Profile must gate DeleteAccountDialog on verified email status');
assert.match(profileSrc, /requestEmailVerificationChange/, 'Profile must support adding/verifying email via backend API');
assert.doesNotMatch(profileSrc, /router\.replace\(resolvePendingPaymentPage\(/, 'Profile must not redirect unpaid users away from Delete Account');
assert.doesNotMatch(profileSrc, /if \(!me\.profile_completed\)\s*\{\s*router\.replace/, 'Profile must not redirect incomplete-onboarding users away from Delete Account');

const dialogSrc = read('src/components/profile/DeleteAccountDialog.tsx');
assert.match(dialogSrc, /requestAuthenticatedAccountDeletion/);
assert.match(dialogSrc, /confirmAuthenticatedAccountDeletion/);
assert.match(dialogSrc, /completeDeletedAccountLocalSession/);
assert.match(dialogSrc, /inFlightRef/);

const apiClientSrc = read('src/lib/api/client.ts');
assert.match(apiClientSrc, /\/auth\/delete-account\/confirm/, 'SKIP_REFRESH_PATHS must include /auth/delete-account/confirm');

const sitemapSrc = read('src/app/sitemap.ts');
assert.match(sitemapSrc, /\/account-deletion/, 'sitemap.ts must list /account-deletion');

const privacySrc = read('src/app/privacy-policy/page.tsx');
assert.match(privacySrc, /href="\/account-deletion"/, 'Privacy policy must link to /account-deletion');

console.log('account-deletion.test.mjs: all assertions passed');
