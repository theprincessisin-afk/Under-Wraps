import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright-core';

const origin = process.env.UNDER_WRAPS_TEST_ORIGIN || 'http://127.0.0.1:3017';
assert.equal(new URL(origin).hostname, '127.0.0.1', 'Use an isolated loopback app');
const configSource = await (await fetch(new URL('/src/lib/firebase.ts', origin))).text();
assert.match(configSource, /"VITE_USE_FIREBASE_EMULATORS":\s*"true"/, 'Run Vite with VITE_USE_FIREBASE_EMULATORS=true');
const authModule = configSource.match(/from\s*["']([^"']*firebase_auth\.js[^"']*)["']/)?.[1];
assert.ok(authModule, 'Use a Vite development server with optimized Firebase modules');
const endpoint = 'http://127.0.0.1:9099';
const project = 'demo-under-wraps';
const password = 'Synthetic-fixture-password-1';
const suffix = randomUUID().slice(0, 8);

async function authRequest(action, payload) {
  const response = await fetch(`${endpoint}/identitytoolkit.googleapis.com/v1/accounts:${action}?key=demo-under-wraps-api-key`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
  });
  const body = await response.json();
  assert.ok(response.ok, `Auth emulator ${action}: ${body.error?.message ?? response.status}`);
  return body;
}

async function syntheticAccount(role) {
  const email = `${role}-${suffix}@example.invalid`;
  const { idToken, localId: uid } = await authRequest('signUp', { email, password, returnSecureToken: true });
  await authRequest('sendOobCode', { requestType: 'VERIFY_EMAIL', idToken });
  const response = await fetch(`${endpoint}/emulator/v1/projects/${project}/oobCodes`);
  assert.ok(response.ok);
  const { oobCodes } = await response.json();
  const code = oobCodes.find((entry) => entry.email === email);
  assert.ok(code?.oobCode);
  await authRequest('update', { oobCode: code.oobCode });
  return { email, uid };
}

const [owner, collaborator, recipient] = await Promise.all(
  ['owner', 'collaborator', 'recipient'].map(syntheticAccount),
);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  args: ['--no-proxy-server'],
  chromiumSandbox: process.env.CHROMIUM_DISABLE_SANDBOX !== 'true',
  env: {
    ...process.env,
    XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME || '/tmp',
    XDG_CACHE_HOME: process.env.XDG_CACHE_HOME || '/tmp',
  },
});

async function pageFor(user, viewport = { width: 1100, height: 850 }) {
  const context = await browser.newContext({ serviceWorkers: 'block', viewport });
  await context.route('**/*', (route) => {
    const target = new URL(route.request().url());
    return target.hostname === '127.0.0.1' ? route.continue() : route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  await page.goto(origin, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Continue with Google' }).waitFor();
  await signIn(page, user);
  return page;
}

async function signIn(page, user) {
  await page.evaluate(async ({ authModule, email, password }) => {
    const [{ auth }, { signInWithEmailAndPassword }] = await Promise.all([
      import('/src/lib/firebase.ts'), import(authModule),
    ]);
    await signInWithEmailAndPassword(auth, email, password);
  }, { authModule, email: user.email, password });
  await page.getByRole('button', { name: 'Sharing', exact: true }).waitFor();
}

async function sharing(page) {
  await page.getByRole('button', { name: 'Sharing', exact: true }).click();
  await page.getByRole('heading', { name: 'Sharing', exact: true }).waitFor();
}
async function selectCircle(page, name) {
  await page.getByRole('button', { name, exact: true }).click();
  await page.getByRole('heading', { name: 'Shared ideas', exact: true }).waitFor();
}

try {
  const ownerPage = await pageFor(owner);
  const memberPage = await pageFor(collaborator, { width: 390, height: 850 });
  const recipientPage = await pageFor(recipient);
  await Promise.all([sharing(ownerPage), sharing(memberPage), sharing(recipientPage)]);

  const circleName = `Celebration ${suffix}`;
  await ownerPage.getByLabel('Circle name').fill(circleName);
  await ownerPage.getByText('Advanced recipient options', { exact: true }).click();
  await ownerPage.getByLabel('Or registered recipient account ID').fill(recipient.uid);
  await ownerPage.getByRole('button', { name: 'Create circle' }).click();
  await ownerPage.getByRole('heading', { name: 'Shared ideas', exact: true }).waitFor();
  const gift = `Test shared idea ${suffix}`;
  await ownerPage.getByLabel('Gift idea', { exact: true }).fill(gift);
  await ownerPage.getByRole('button', { name: 'Share idea', exact: true }).click();
  await ownerPage.getByRole('button', { name: gift, exact: true }).waitFor();

  await ownerPage.getByLabel('Invite their Google email').fill(collaborator.email);
  await ownerPage.getByRole('button', { name: 'Invite to circle' }).click();
  await ownerPage.getByText('Invitation created.', { exact: true }).waitFor();
  const inviteLink = await ownerPage.getByLabel('Shareable link').inputValue();
  await memberPage.goto(inviteLink, { waitUntil: 'domcontentloaded' });
  await memberPage.getByRole('button', { name: 'Accept', exact: true }).click();
  await memberPage.getByText('Invitation accepted.', { exact: true }).waitFor();

  await memberPage.getByRole('button', { name: 'Circles', exact: true }).click();
  await selectCircle(memberPage, circleName);
  await memberPage.getByRole('button', { name: gift, exact: true }).click();
  await memberPage.getByLabel('Comment', { exact: true }).fill('Synthetic private discussion');
  await memberPage.getByRole('button', { name: 'Post comment', exact: true }).click();
  await memberPage.getByText('Synthetic private discussion', { exact: true }).waitFor();
  await memberPage.getByRole('button', { name: 'Start joint purchase', exact: true }).click();
  await memberPage.getByText('Joint purchase opened.', { exact: true }).waitFor();
  await memberPage.getByLabel(/Your private contribution/).fill('42');
  await memberPage.getByRole('button', { name: 'Add to private shopping', exact: true }).click();
  await memberPage.getByText('Added to your private shopping list.', { exact: true }).waitFor();
  await memberPage.getByRole('button', { name: 'Shopping', exact: true }).click();
  await memberPage.getByText(gift, { exact: true }).waitFor();
  await memberPage.getByText('NZ$42.00', { exact: true }).first().waitFor();
  assert.ok(await memberPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));

  await ownerPage.getByRole('button', { name: gift, exact: true }).click();
  await ownerPage.getByText('Synthetic private discussion', { exact: true }).waitFor();
  await ownerPage.getByRole('button', { name: 'Remove comment', exact: true }).click();
  await ownerPage.getByText('Comment removed.', { exact: true }).waitFor();
  await ownerPage.getByText('Synthetic private discussion', { exact: true }).waitFor({ state: 'detached' });
  await ownerPage.getByRole('button', { name: 'Share access request link' }).click();
  const requestLink = await ownerPage.getByLabel('Shareable link').inputValue();
  await recipientPage.goto(requestLink, { waitUntil: 'domcontentloaded' });
  await recipientPage.getByRole('button', { name: 'Request access', exact: true }).click();
  await recipientPage.getByRole('alert').waitFor();
  await recipientPage.getByText('No circles yet.', { exact: true }).waitFor();
  console.log('PASS invite link, automatic historical access, discussion, moderation, surprise exclusion and private joint contribution');

  await ownerPage.getByRole('button', { name: 'People', exact: true }).click();
  await ownerPage.getByRole('button', { name: 'Add person', exact: true }).click();
  await ownerPage.locator('#person-name').fill('Fictional collaborator');
  await ownerPage.locator('form').filter({ has: ownerPage.locator('#person-name') }).locator('button[type=submit]').click();
  await ownerPage.locator('#person-name').waitFor({ state: 'detached' });
  await sharing(ownerPage);
  await ownerPage.getByRole('button', { name: 'Invitations', exact: true }).click();
  await ownerPage.locator('select[name=person]').selectOption({ label: 'Fictional collaborator' });
  await ownerPage.getByLabel('Their Google email', { exact: true }).fill(collaborator.email);
  await ownerPage.getByRole('button', { name: 'Invite to register' }).click();
  await ownerPage.getByText('Invitation created.', { exact: true }).waitFor();
  await memberPage.goto(await ownerPage.getByLabel('Shareable link').inputValue(), { waitUntil: 'domcontentloaded' });
  await memberPage.getByRole('button', { name: 'Accept', exact: true }).click();
  await memberPage.getByText('Invitation accepted.', { exact: true }).waitFor();

  await ownerPage.getByRole('button', { name: 'Wishlists', exact: true }).click();
  const wish = `Synthetic wishlist item ${suffix}`;
  await ownerPage.getByLabel('Wishlist idea', { exact: true }).fill(wish);
  await ownerPage.getByRole('button', { name: 'Add to wishlist', exact: true }).click();
  await ownerPage.getByText(wish, { exact: true }).waitFor();
  await ownerPage.getByRole('combobox', { name: /Share with/ }).selectOption({ label: 'Fictional collaborator' });
  await ownerPage.getByRole('button', { name: 'Share item', exact: true }).click();
  await ownerPage.getByText('Item shared.', { exact: true }).waitFor();
  const wishLink = await ownerPage.getByLabel('Shareable link').inputValue();
  await memberPage.goto(wishLink, { waitUntil: 'domcontentloaded' });
  await memberPage.getByText(wish, { exact: true }).waitFor();
  await ownerPage.getByRole('button', { name: 'Revoke access', exact: true }).click();
  await ownerPage.getByText('Shared copy removed.', { exact: true }).waitFor();
  await memberPage.getByText('There are no items shared with you.', { exact: true }).waitFor();
  console.log('PASS linked placeholder, choose person, wishlist share link and live revocation');

  await memberPage.getByRole('button', { name: 'Search workspace', exact: true }).click();
  await memberPage.getByRole('searchbox', { name: 'Search', exact: true }).fill('test shared');
  await memberPage.getByRole('button', { name: new RegExp(gift) }).click();
  await memberPage.getByText(gift, { exact: true }).waitFor();
  assert.ok(await memberPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  console.log('PASS combined mobile search opens the private shopping result');

  await sharing(memberPage);
  await selectCircle(memberPage, circleName);
  await memberPage.getByRole('button', { name: gift, exact: true }).click();
  await memberPage.getByRole('heading', { name: gift, exact: true }).waitFor();
  await ownerPage.getByRole('button', { name: 'Circles', exact: true }).click();
  await selectCircle(ownerPage, circleName);
  await ownerPage.getByText('Circle members (2)', { exact: true }).click();
  await ownerPage.getByRole('button', { name: 'Revoke', exact: true }).click();
  await memberPage.getByRole('heading', { name: gift, exact: true }).waitFor({ state: 'detached' });
  await memberPage.getByRole('button', { name: circleName, exact: true }).waitFor({ state: 'detached' });
  await memberPage.setViewportSize({ width: 320, height: 700 });
  await memberPage.getByRole('button', { name: 'Home', exact: true }).click();
  await memberPage.getByLabel('Capture a product link').waitFor();
  assert.ok(await memberPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  console.log('PASS active circle revocation clears the view and Home fits a 320 px screen');

  await ownerPage.getByRole('button', { name: 'Events', exact: true }).click();
  await ownerPage.getByRole('button', { name: 'New event', exact: true }).click();
  const eventName = `Synthetic annual event ${suffix}`;
  await ownerPage.locator('#col-name').fill(eventName);
  await ownerPage.locator('#col-date').fill('2026-12-25');
  await ownerPage.locator('form').filter({ has: ownerPage.locator('#col-name') }).locator('button[type=submit]').click();
  await ownerPage.getByRole('heading', { name: eventName, exact: true }).waitFor();
  await ownerPage.getByRole('button', { name: 'Reuse list', exact: true }).click();
  assert.ok(await ownerPage.locator('#col-date').inputValue());
  await ownerPage.locator('form').filter({ has: ownerPage.locator('#col-name') }).locator('button[type=submit]').click();
  await ownerPage.getByRole('heading', { name: eventName + ' (Next)', exact: true }).waitFor();
  await ownerPage.getByRole('button', { name: 'Shopping', exact: true }).click();
  await ownerPage.getByText('Budgets', { exact: true }).click();
  await ownerPage.getByLabel('Budget name', { exact: true }).fill('Synthetic event budget');
  await ownerPage.getByLabel('Limit', { exact: true }).fill('120');
  await ownerPage.locator('select[name=collection]').selectOption({ label: eventName });
  await ownerPage.getByRole('button', { name: 'Add budget', exact: true }).click();
  await ownerPage.getByRole('heading', { name: /Synthetic event budget/ }).waitFor();

  const capture = new URL(origin);
  const merchant = 'https://merchant.example.invalid/products/test-ceramic-mug';
  const deniedMerchant = 'https://blocked.example.invalid/product';
  let publishMetadata;
  const ready = new Promise((resolve) => { publishMetadata = resolve; });
  await ownerPage.route(merchant, async (route) => {
    await ready;
    await route.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'text/html',
      body: '<script type="application/ld+json">' + JSON.stringify({
        '@type': 'Product', name: 'Test ceramic mug', category: 'Kitchenware', description: 'Handmade stoneware',
        image: '/mug.jpg', offers: { price: '32.50', priceCurrency: 'NZD', availability: 'InStock', seller: { name: 'Test merchant' } },
      }) + '</script>' });
  });
  capture.searchParams.set('captureUrl', merchant);
  await ownerPage.goto(capture.href, { waitUntil: 'domcontentloaded' });
  await ownerPage.locator('#gift-name').waitFor();
  await ownerPage.locator('#gift-name').fill('My renamed mug');
  publishMetadata();
  await ownerPage.getByText(/Product details added/).waitFor();
  assert.equal(await ownerPage.locator('#gift-name').inputValue(), 'My renamed mug');
  assert.equal(await ownerPage.locator('#gift-retailer').inputValue(), 'Test merchant');
  assert.equal(await ownerPage.locator('#gift-photo').inputValue(), 'https://merchant.example.invalid/mug.jpg');
  assert.equal(await ownerPage.locator('#gift-price').inputValue(), '32.5');
  assert.equal(await ownerPage.locator('#gift-currency').inputValue(), 'NZD');
  assert.equal(await ownerPage.getByLabel('Product category', { exact: true }).inputValue(), 'Kitchenware');
  assert.equal(await ownerPage.getByLabel('Availability', { exact: true }).inputValue(), 'In stock');
  assert.equal(new URL(ownerPage.url()).searchParams.has('captureUrl'), false);
  await ownerPage.getByRole('button', { name: 'Save to inbox', exact: true }).click();
  await ownerPage.locator('#gift-name').waitFor({ state: 'detached' });
  await ownerPage.getByRole('button', { name: 'Ideas', exact: true }).click();
  await ownerPage.getByText('My renamed mug', { exact: true }).waitFor();

  await ownerPage.getByRole('button', { name: 'Add gift', exact: true }).first().click();
  await ownerPage.getByLabel('Product URL', { exact: true }).fill(deniedMerchant);
  await ownerPage.getByText(/Could not read product details/).waitFor();
  assert.equal(await ownerPage.locator('#gift-name').inputValue(), '');
  assert.equal(await ownerPage.getByLabel('Product URL', { exact: true }).inputValue(), deniedMerchant);
  await ownerPage.getByRole('button', { name: 'Save to inbox', exact: true }).click();
  await ownerPage.getByText(deniedMerchant, { exact: true }).waitFor();
  console.log('PASS event reuse, budget, URL metadata, manual edit preservation and link-only fallback');

  await ownerPage.getByRole('button', { name: 'People', exact: true }).click();
  await ownerPage.getByText('Myself', { exact: true }).waitFor();
  await ownerPage.getByRole('button', { name: 'Share my information', exact: true }).click();
  await ownerPage.getByLabel('New family group').fill('Fictional household');
  await ownerPage.getByRole('button', { name: 'Create group', exact: true }).click();
  await ownerPage.getByRole('button', { name: 'Create family invitation link', exact: true }).waitFor();
  await ownerPage.getByRole('button', { name: 'Save shared fields', exact: true }).click();
  await ownerPage.getByText('Selected fields shared with this family group.', { exact: true }).waitFor();
  await ownerPage.getByRole('button', { name: 'Create family invitation link', exact: true }).click();
  const familyLink = await ownerPage.getByLabel('Invitation link', { exact: true }).inputValue();
  await memberPage.goto(familyLink, { waitUntil: 'domcontentloaded' });
  await memberPage.getByRole('button', { name: 'Send request', exact: true }).click();
  await memberPage.getByText(/Request submitted/).waitFor();
  const group = ownerPage.getByRole('combobox', { name: /Family group/ });
  await group.selectOption('');
  await group.selectOption({ label: 'Fictional household' });
  await ownerPage.getByRole('button', { name: 'Approve viewer', exact: true }).click();
  await ownerPage.getByText('Viewer access granted.', { exact: true }).waitFor();
  await memberPage.getByRole('button', { name: 'Close', exact: true }).click();
  await memberPage.getByRole('button', { name: 'Family groups and connections', exact: true }).click();
  await memberPage.getByRole('combobox', { name: /Family group/ }).selectOption({ label: 'Fictional household' });
  await memberPage.getByRole('heading', { name: 'Myself', exact: true }).waitFor();
  assert.equal(await memberPage.getByText('Edit permitted fields', { exact: true }).count(), 0);
  console.log('PASS Myself, shareable family invitation and viewer-only profile');

  await ownerPage.getByRole('button', { name: 'Settings', exact: true }).click();
  await ownerPage.getByRole('button', { name: 'Sign out', exact: true }).click();
  await ownerPage.getByRole('button', { name: 'Continue with Google', exact: true }).waitFor();
  await signIn(ownerPage, recipient);
  await sharing(ownerPage);
  await ownerPage.getByText('No circles yet.', { exact: true }).waitFor();
  assert.equal(await ownerPage.getByText(circleName, { exact: true }).count(), 0);
  console.log('PASS account switch clears the previous account’s circles');
} finally {
  await browser.close();
}
