import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, 'src', rel), 'utf8');

// Runtime execution of shared destination resolver
const { resolveListPropertyHref, OWNER_ADD_PROPERTY_HREF, OWNER_ONBOARDING_PLAN_HREF, LOGIN_FOR_ADD_PROPERTY_HREF } =
  await import('../src/lib/listPropertyNav.ts');

assert.equal(resolveListPropertyHref(null), OWNER_ADD_PROPERTY_HREF);
assert.equal(resolveListPropertyHref(undefined), OWNER_ADD_PROPERTY_HREF);
assert.equal(
  LOGIN_FOR_ADD_PROPERTY_HREF,
  '/login?role=owner&next=%2Fowner%2Fdashboard%2Fadd-property',
  'Logged-out visitor redirect constant must preserve add-property destination through login'
);
assert.equal(
  resolveListPropertyHref({ role: 'OWNER', availableRoles: ['OWNER'] }),
  OWNER_ADD_PROPERTY_HREF,
  'Logged-in entitled Owner must go directly to /owner/dashboard/add-property'
);
assert.equal(
  resolveListPropertyHref({ role: 'OWNER', availableRoles: ['BUYER', 'OWNER'] }),
  OWNER_ADD_PROPERTY_HREF,
  'Dual-role user active as Owner must go directly to /owner/dashboard/add-property'
);
assert.equal(
  resolveListPropertyHref({ role: 'BUYER', availableRoles: ['BUYER'] }),
  OWNER_ADD_PROPERTY_HREF,
  'All List Your Property CTAs must target /owner/dashboard/add-property (entitlement guarded by layout/backend)'
);
assert.equal(
  resolveListPropertyHref({ role: 'BUYER', availableRoles: ['BUYER', 'OWNER'] }),
  OWNER_ADD_PROPERTY_HREF,
  'Dual-role user currently in Buyer mode must target /owner/dashboard/add-property directly (no /sell screen)'
);
assert.equal(
  resolveListPropertyHref({ role: null, availableRoles: [] }),
  OWNER_ADD_PROPERTY_HREF,
  'Every CTA resolves to the single centralized /owner/dashboard/add-property destination'
);

// 1. Logo navigation fix across shared header & Owner Studio sidebar
const headerSrc = read('components/layout/Header.tsx');
assert.ok(
  !headerSrc.includes("href={isOwnerSession ? '/owner/dashboard' : '/'}"),
  'Header logo must no longer send Owners to /owner/dashboard'
);
assert.ok(
  /\{\/\* Brand Logo \*\/\}\s*<Link\s+href="\/"/.test(headerSrc),
  'Header brand logo must always link directly to /'
);
assert.ok(headerSrc.includes("{ label: 'Dashboard', href: '/owner/dashboard' }"), 'Owner Dashboard nav link preserved');

const ownerDashLayout = read('app/owner/dashboard/layout.tsx');
assert.ok(/<Link href="\/"[\s\S]{0,120}restamp-logo\.svg/.test(ownerDashLayout), 'Owner Studio sidebar logo stays /');
assert.ok(
  ownerDashLayout.includes('/login?role=owner&next='),
  'OwnerDashboardLayout must preserve intended add-property path when redirecting guests to login'
);
assert.ok(
  ownerDashLayout.includes("if (!avail.includes('OWNER'))"),
  'OwnerDashboardLayout must preserve backend OWNER entitlement check'
);
assert.ok(
  ownerDashLayout.includes("selectRoleAndConfirm('OWNER')"),
  'OwnerDashboardLayout must switch authorized dual-role Buyers to OWNER directly'
);

const loginSrc = read('app/login/page.tsx');
assert.ok(
  loginSrc.includes("chosenRole === 'OWNER' && next.startsWith('/owner/dashboard')"),
  'Login role selection must honor safe /owner/dashboard next redirects for entitled Owners'
);
assert.ok(
  loginSrc.includes("targetRole === 'OWNER' && next.startsWith('/owner/dashboard')"),
  'Login OTP verification must honor safe /owner/dashboard next redirects for entitled Owners'
);

const adminSidebar = read('components/dashboard/sidebar.tsx');
assert.ok(adminSidebar.includes('href="/admin-dashboard"'), 'Admin Console logo stays /admin-dashboard');

// 2. Zero remaining customer-facing CTAs or redirects pointing to /sell or /post-property
for (const rel of [
  'lib/listPropertyNav.ts',
  'components/common/ListPropertyLink.tsx',
  'components/layout/Header.tsx',
  'app/page.tsx',
  'app/not-found.tsx',
  'app/rent/page.tsx',
  'app/resale/page.tsx',
  'app/projects/ProjectsResults.tsx',
  'components/home/SearchPanel.tsx',
  'components/layout/Footer.tsx',
  'app/about-us/page.tsx',
  'components/reva/reva-data.ts',
  'app/owner/dashboard/layout.tsx',
  'app/owner/dashboard/page.tsx',
  'app/owner/dashboard/properties/page.tsx',
  'app/owner/dashboard/profile/page.tsx',
  'app/profile/page.tsx',
]) {
  const src = read(rel);
  assert.ok(!src.includes("'/sell"), `${rel} must not reference '/sell...'`);
  assert.ok(!src.includes('"/sell'), `${rel} must not reference "/sell..."`);
  assert.ok(!src.includes("'/post-property"), `${rel} must not reference '/post-property...'`);
  assert.ok(!src.includes('"/post-property'), `${rel} must not reference "/post-property..."`);
  if (rel !== 'lib/listPropertyNav.ts') {
    const codeOnly = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    assert.ok(
      !codeOnly.includes("'/owner/dashboard/add-property'") &&
        !codeOnly.includes('"/owner/dashboard/add-property"') &&
        !codeOnly.includes('`/owner/dashboard/add-property'),
      `${rel} must use OWNER_ADD_PROPERTY_HREF or ListPropertyLink instead of hardcoding /owner/dashboard/add-property`
    );
  }
}

// 3. Header Owner CTAs: mega-menus + nav + dropdown use OWNER_ADD_PROPERTY_HREF; top-right/drawer show Find a Property -> /
const ownerCtaCount = (headerSrc.match(/href=\{OWNER_ADD_PROPERTY_HREF\}/g) || []).length;
assert.equal(ownerCtaCount, 4, 'All 3 Owner mega-menu CTAs + user dropdown Add Property must use OWNER_ADD_PROPERTY_HREF');
assert.ok(headerSrc.includes("{ label: 'Add Property', href: OWNER_ADD_PROPERTY_HREF }"), 'Owner header nav must use OWNER_ADD_PROPERTY_HREF');
assert.ok(headerSrc.includes('data-testid="header-find-property-btn"'), 'Owner top-right header must display Find a Property');
assert.ok(headerSrc.includes('data-testid="drawer-find-property-btn"'), 'Owner mobile drawer must display Find a Property');
assert.ok(!headerSrc.includes('header-location-btn'), 'Set Location button must be removed from Header');
assert.ok(!headerSrc.includes('LocationCaptureModal'), 'Manual LocationCaptureModal must be removed from Header');
assert.ok(headerSrc.includes('<ListPropertyLink'), 'Header must render ListPropertyLink for Buyer/Guest replacing Set Location');

// 4. Shared ListPropertyLink used on Homepage, SearchPanel, Footer, About Us, and 404
assert.ok(read('app/page.tsx').includes('<ListPropertyLink'));
assert.ok(read('components/home/SearchPanel.tsx').includes('<ListPropertyLink'));
assert.ok(read('components/layout/Footer.tsx').includes('<ListPropertyLink'));
assert.ok(read('app/about-us/page.tsx').includes('<ListPropertyLink'));
assert.ok(read('app/not-found.tsx').includes('<ListPropertyLink'));
assert.ok(read('components/reva/reva-data.ts').includes('OwnerAdd: OWNER_ADD_PROPERTY_HREF'));
assert.ok(read('components/common/ListPropertyLink.tsx').includes('href={OWNER_ADD_PROPERTY_HREF}'));

// 5. FindPropertyLink must switch OWNER -> BUYER via useAccountTypeSwitch before navigating to /
const findPropSrc = read('components/common/FindPropertyLink.tsx');
assert.ok(findPropSrc.includes('useAccountTypeSwitch'), 'FindPropertyLink must reuse useAccountTypeSwitch');
assert.ok(findPropSrc.includes("activeRole === 'OWNER'"), 'FindPropertyLink must detect active OWNER role');
assert.ok(findPropSrc.includes("switchTo('BUYER'"), 'FindPropertyLink must switch OWNER to BUYER before navigating');
assert.ok(findPropSrc.includes('e.preventDefault()'), 'FindPropertyLink must block immediate URL change while switching');
assert.ok(findPropSrc.includes('bg-[#087ed9]'), 'FindPropertyLink must keep standardized blue design');
assert.ok(headerSrc.includes('onSwitched={closeMenu}'), 'Mobile drawer FindPropertyLink must close drawer after confirmed switch');

// 6. /projects Explore Properties must reuse FindPropertyLink (no duplicate role-switch logic)
const projectsResultsSrc = read('app/projects/ProjectsResults.tsx');
assert.ok(projectsResultsSrc.includes('<FindPropertyLink'), 'ProjectsResults must reuse FindPropertyLink');
assert.ok(projectsResultsSrc.includes('label="Explore Properties"'), 'Explore Properties label must be preserved');
assert.ok(projectsResultsSrc.includes('showIcon={false}'), 'Explore Properties must keep iconless resting appearance');
assert.ok(projectsResultsSrc.includes('unstyled'), 'Explore Properties must preserve its existing primaryAction styling');

// 7. useAccountTypeSwitch must guard against same-tick duplicate clicks via a ref
const switchHookSrc = read('components/layout/AccountTypeSwitch.tsx');
assert.ok(switchHookSrc.includes('busyRef'), 'useAccountTypeSwitch must use a synchronous ref guard against duplicate clicks');

console.log('logo-and-list-property-nav.test.mjs: all assertions passed');
