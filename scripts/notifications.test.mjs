import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, 'src', rel), 'utf8');

function transpile(rel) {
  const src = read(rel);
  return ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: rel,
  }).outputText;
}

function loadWithMocks(rel, mocks) {
  const code = transpile(rel);
  const mod = { exports: {} };
  const req = (spec) => {
    if (Object.prototype.hasOwnProperty.call(mocks, spec)) return mocks[spec];
    throw new Error(`Unexpected import in ${rel}: ${spec}`);
  };
  const fn = new Function('require', 'module', 'exports', code);
  fn(req, mod, mod.exports);
  return mod.exports;
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

class FakeApiError extends Error {
  constructor(kind, status, message) {
    super(message);
    this.kind = kind;
    this.status = status;
  }
}

// ---------------------------------------------------------------------------
// 1. Runtime tests for src/lib/api/notifications.ts
// ---------------------------------------------------------------------------
const apiCalls = [];
let mockApiImpl = async () => ({});

const clientMock = {
  apiRequest: (url, opts) => {
    apiCalls.push({ url, opts });
    return mockApiImpl(url, opts);
  },
  isApiError: (e, kind) => e instanceof FakeApiError && (kind === undefined || e.kind === kind),
  errorMessage: (e, fallback) => (e && e.message ? e.message : fallback),
};

const api = loadWithMocks('lib/api/notifications.ts', {
  './client': clientMock,
});

// Audience derivation (never Dealer/BROKER)
assert.deepEqual(api.audiencesForRole('BUYER'), ['BUYER', 'ACCOUNT']);
assert.deepEqual(api.audiencesForRole('OWNER'), ['OWNER', 'ACCOUNT']);
assert.deepEqual(api.audiencesForRole('BROKER'), ['ACCOUNT'], 'Dealer/BROKER must not expose customer Broker notifications');
assert.deepEqual(api.audiencesForRole(null), ['ACCOUNT']);
assert.deepEqual(api.audiencesForRole(undefined), ['ACCOUNT']);

// Repeated ?audience= query serialization (never comma-joined)
const buyerQs = api.buildNotificationQuery(['BUYER', 'ACCOUNT'], { page: 2, page_size: 20, category: 'VISITS', unread_only: 'true' });
assert.equal(buyerQs, '?audience=BUYER&audience=ACCOUNT&page=2&page_size=20&category=VISITS&unread_only=true');
assert.ok(!buyerQs.includes('%2C') && !buyerQs.includes(','), 'audiences must never be comma-joined');

const ownerQs = api.buildNotificationQuery(['OWNER', 'ACCOUNT']);
assert.equal(ownerQs, '?audience=OWNER&audience=ACCOUNT');

// Target mapper + role authorization guard
assert.equal(api.resolveNotificationHref({ target: { kind: 'OWNER_LEAD', id: 1 }, type: 'X', audience: 'OWNER' }, ['OWNER']), '/owner/dashboard/leads');
assert.equal(api.resolveNotificationHref({ target: { kind: 'OWNER_LEAD', id: 1 }, type: 'X', audience: 'OWNER' }, ['BUYER']), null, 'Buyer must not navigate to Owner leads');
assert.equal(api.resolveNotificationHref({ target: { kind: 'OWNER_VISIT', id: 2 }, type: 'X', audience: 'OWNER' }, ['OWNER']), '/owner/dashboard/visits');
assert.equal(api.resolveNotificationHref({ target: { kind: 'OWNER_VISIT', id: 2 }, type: 'X', audience: 'OWNER' }, ['BUYER']), null);
assert.equal(api.resolveNotificationHref({ target: { kind: 'OWNER_LISTING', id: 3 }, type: 'X', audience: 'OWNER' }, ['OWNER']), '/owner/dashboard/properties');
assert.equal(api.resolveNotificationHref({ target: { kind: 'OWNER_LISTING', id: 3 }, type: 'X', audience: 'OWNER' }, ['BUYER']), null);
assert.equal(api.resolveNotificationHref({ target: { kind: 'BUYER_ENQUIRY', id: 4 }, type: 'X', audience: 'BUYER' }, ['BUYER']), '/activity');
assert.equal(api.resolveNotificationHref({ target: { kind: 'BUYER_ENQUIRY', id: 4 }, type: 'X', audience: 'BUYER' }, ['OWNER']), null);
assert.equal(api.resolveNotificationHref({ target: { kind: 'BUYER_VISIT', id: 5 }, type: 'X', audience: 'BUYER' }, ['BUYER']), '/activity');
assert.equal(api.resolveNotificationHref({ target: { kind: 'BUYER_VISIT', id: 5 }, type: 'X', audience: 'BUYER' }, ['OWNER']), null);
assert.equal(api.resolveNotificationHref({ target: { kind: 'NONE', id: null }, type: 'ACCOUNT_REACTIVATED', audience: 'BUYER' }, ['BUYER']), '/profile');
assert.equal(api.resolveNotificationHref({ target: { kind: 'NONE', id: null }, type: 'INFO', audience: 'ACCOUNT' }, ['OWNER']), '/profile');
assert.equal(api.resolveNotificationHref({ target: { kind: 'NONE', id: null }, type: 'INFO', audience: 'BUYER' }, ['BUYER']), null);

// Endpoint contracts (URL, HTTP method, auth: true, page_size clamping)
apiCalls.length = 0;
await api.fetchNotifications({ audiences: ['BUYER', 'ACCOUNT'], category: 'PROPERTIES', unreadOnly: true, page: 0, pageSize: 500 });
assert.equal(apiCalls[0].url, '/notifications?audience=BUYER&audience=ACCOUNT&category=PROPERTIES&unread_only=true&page=1&page_size=100');
assert.equal(apiCalls[0].opts.auth, true);

await api.fetchNotificationUnreadCount(['OWNER', 'ACCOUNT']);
assert.equal(apiCalls[1].url, '/notifications/unread-count?audience=OWNER&audience=ACCOUNT');
assert.equal(apiCalls[1].opts.auth, true);

await api.markNotificationRead(42);
assert.equal(apiCalls[2].url, '/notifications/42/read');
assert.equal(apiCalls[2].opts.method, 'POST');
assert.equal(apiCalls[2].opts.auth, true);

await api.markAllNotificationsRead(['BUYER', 'ACCOUNT']);
assert.equal(apiCalls[3].url, '/notifications/read-all?audience=BUYER&audience=ACCOUNT');
assert.equal(apiCalls[3].opts.method, 'POST');
assert.equal(apiCalls[3].opts.auth, true);

await api.deleteNotification(42);
assert.equal(apiCalls[4].url, '/notifications/42');
assert.equal(apiCalls[4].opts.method, 'DELETE');
assert.equal(apiCalls[4].opts.auth, true);

assert.throws(() => api.markNotificationRead(-1), /Invalid notification id/);
assert.throws(() => api.deleteNotification(0), /Invalid notification id/);

// Confirm every resolved destination route actually exists in src/app/
for (const routeFile of [
  'app/owner/dashboard/leads/page.tsx',
  'app/owner/dashboard/visits/page.tsx',
  'app/owner/dashboard/properties/page.tsx',
  'app/activity/page.tsx',
  'app/profile/page.tsx',
  'app/notifications/page.tsx',
]) {
  assert.ok(fs.existsSync(path.join(ROOT, 'src', routeFile)), `Route file must exist: ${routeFile}`);
}

// ---------------------------------------------------------------------------
// 2. Runtime tests for src/lib/notificationsStore.ts
// ---------------------------------------------------------------------------
const store = loadWithMocks('lib/notificationsStore.ts', {
  react: { useEffect: () => {}, useState: (init) => [typeof init === 'function' ? init() : init, () => {}] },
  '@/lib/api/notifications': api,
  '@/lib/api/client': clientMock,
});

const makeItem = (id, overrides = {}) => ({
  id,
  type: 'BUYER_ENQUIRY_REPLIED',
  category: 'PROPERTIES',
  audience: 'BUYER',
  title: `Title ${id}`,
  body: `Body ${id}`,
  entity_type: 'ENQUIRY',
  entity_id: id,
  property_listing_id: 100 + id,
  cover_image_url: null,
  target: { kind: 'BUYER_ENQUIRY', id },
  is_read: false,
  read_at: null,
  created_at: new Date().toISOString(),
  ...overrides,
});

// Session binding + dedup concurrent unread-count requests
apiCalls.length = 0;
assert.equal(store.setNotificationSession({ userId: 10, role: 'BUYER' }), true);
assert.equal(store.setNotificationSession({ userId: 10, role: 'BUYER' }), false);

const unreadDef = deferred();
mockApiImpl = (url) => {
  if (url.startsWith('/notifications/unread-count')) return unreadDef.promise;
  return Promise.resolve({});
};
const u1 = store.refreshNotificationUnreadCount();
const u2 = store.refreshNotificationUnreadCount();
assert.equal(apiCalls.filter((c) => c.url.startsWith('/notifications/unread-count')).length, 1, 'Concurrent unread-count requests must be deduplicated');
unreadDef.resolve({ unread_count: 5 });
await Promise.all([u1, u2]);
assert.equal(store.getNotificationsState().unreadCount, 5);

// Stale in-flight response dropped after role switch (Buyer -> Owner)
const staleList = deferred();
mockApiImpl = (url) => {
  if (url.startsWith('/notifications?audience=BUYER')) return staleList.promise;
  if (url.startsWith('/notifications?audience=OWNER')) {
    return Promise.resolve({
      items: [makeItem(901, { audience: 'OWNER', target: { kind: 'OWNER_LEAD', id: 901 } })],
      page: 1,
      page_size: 20,
      total: 1,
      unread_count: 1,
    });
  }
  return Promise.resolve({ unread_count: 1 });
};

const buyerListPromise = store.refreshNotificationList();
assert.equal(store.setNotificationSession({ userId: 10, role: 'OWNER' }), true);
assert.deepEqual(store.getNotificationsState().items, [], 'Switching role must immediately clear previous items');
assert.equal(store.getNotificationsState().unreadCount, 0, 'Switching role must immediately clear previous unread count');
assert.deepEqual(store.getNotificationsState().audiences, ['OWNER', 'ACCOUNT']);

await store.refreshNotificationList();
assert.equal(store.getNotificationsState().items[0].id, 901);

staleList.resolve({ items: [makeItem(1)], page: 1, page_size: 20, total: 1, unread_count: 99 });
await buyerListPromise;
assert.equal(store.getNotificationsState().items[0].id, 901, 'Stale Buyer response must never overwrite Owner notifications');
assert.equal(store.getNotificationsState().unreadCount, 1, 'Stale Buyer unread count must be discarded');

// Mark read + mark all read + delete + load more + dedup per ID
apiCalls.length = 0;
mockApiImpl = async (url, opts) => {
  if (url === '/notifications/901/read' && opts?.method === 'POST') {
    return makeItem(901, { audience: 'OWNER', is_read: true, read_at: new Date().toISOString() });
  }
  if (url.startsWith('/notifications/unread-count')) return { unread_count: 0 };
  if (url.startsWith('/notifications/read-all') && opts?.method === 'POST') return { updated: 1, unread_count: 0 };
  if (url === '/notifications/901' && opts?.method === 'DELETE') return undefined; // 204 No Content
  return { items: [], page: 1, page_size: 20, total: 0, unread_count: 0 };
};

const updated = await store.markNotificationAsRead(901);
assert.equal(updated.is_read, true);
assert.equal(store.getNotificationsState().items[0].is_read, true);
assert.equal(store.getNotificationsState().unreadCount, 0);

// Already-read item does not trigger duplicate POST
const before = apiCalls.length;
await store.markNotificationAsRead(901);
assert.equal(apiCalls.length, before, 'Marking an already-read notification must not call API again');

await store.markAllNotificationsAsRead();
assert.equal(store.getNotificationsState().unreadCount, 0);

const deleted = await store.deleteNotificationItem(901);
assert.equal(deleted, true);
assert.deepEqual(store.getNotificationsState().items, []);

// Error surface (never silent fake fallback)
mockApiImpl = async () => {
  throw new FakeApiError('retry', 500, 'Server temporarily down');
};
await store.refreshNotificationList();
assert.equal(store.getNotificationsState().error, 'Server temporarily down');

// 401 clears notification session cleanly
mockApiImpl = async () => {
  throw new FakeApiError('login', 401, 'Unauthorized');
};
await store.refreshNotificationList();
assert.equal(store.getNotificationsState().sessionKey, null);
assert.deepEqual(store.getNotificationsState().items, []);

// ---------------------------------------------------------------------------
// 3. Static checks across UI & isolation from legacy localStorage
// ---------------------------------------------------------------------------
const apiSrc = read('lib/api/notifications.ts');
const storeSrc = read('lib/notificationsStore.ts');
const bellSrc = read('components/common/notification-bell.tsx');
const pageSrc = read('app/notifications/page.tsx');
const headerSrc = read('components/layout/Header.tsx');

const stripComments = (src) =>
  src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

for (const [name, src] of [
  ['lib/api/notifications.ts', apiSrc],
  ['lib/notificationsStore.ts', storeSrc],
  ['components/common/notification-bell.tsx', bellSrc],
  ['app/notifications/page.tsx', pageSrc],
]) {
  const code = stripComments(src);
  assert.ok(!/\blocalStorage\b/.test(code), `${name} must never use localStorage`);
  assert.ok(!code.includes('restamp_notifications_v1'), `${name} must not reference legacy localStorage keys`);
  assert.ok(!code.includes('restamp_notification_rules_v1'), `${name} must not reference legacy localStorage keys`);
  assert.ok(!code.includes('restamp_notifications_read_v1'), `${name} must not reference legacy localStorage keys`);
}

// Polling interval & visibility-aware listeners
assert.ok(storeSrc.includes('UNREAD_POLL_INTERVAL_MS = 30_000'));
assert.ok(storeSrc.includes("document.visibilityState === 'visible'"));
assert.ok(storeSrc.includes("addEventListener('visibilitychange'"));
assert.ok(storeSrc.includes("addEventListener('focus'"));

// Bell UI behaviors
assert.ok(bellSrc.includes('data-testid="notification-unread-badge"'));
assert.ok(bellSrc.includes("bg-rose-600"), 'Unread badge must be red');
assert.ok(bellSrc.includes('data-testid="notification-dropdown"'));
assert.ok(bellSrc.includes('href="/notifications"'));
assert.ok(bellSrc.includes("e.key === 'Escape'"), 'Dropdown must close on Escape');
assert.ok(bellSrc.includes("document.addEventListener('mousedown'"), 'Dropdown must close on outside click');
assert.ok(bellSrc.includes('Retry'), 'Dropdown must expose retry on error');

// Header renders NotificationBell inside non-hidden flex container (desktop + mobile)
assert.ok(headerSrc.includes('{profile && <NotificationBell profile={profile} />}'));

// Dedicated page covers categories, read filters, load more, retry, sign-in prompt
for (const token of ["'PROPERTIES'", "'VISITS'", "'SYSTEM'", "'UNREAD'", "'READ'", 'Load more', 'Mark all read', 'Retry', 'loginHref']) {
  assert.ok(pageSrc.includes(token), `notifications/page.tsx must include ${token}`);
}

console.log('notifications.test.mjs: all assertions passed');
