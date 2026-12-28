import { type Page, expect, test } from '@playwright/test';

import { PASS_WORD, USER_NAME } from './config';

const PUBLIC_URL = 'https://car-repair.example';

// these tests open the app signed out by IP address, in a browser that remembers the domain from an earlier login
test.use({ storageState: { cookies: [], origins: [] } });

let ipUrl: string;

test.beforeEach(async ({ page, baseURL }) => {
  ipUrl = baseURL!.replace('localhost', '127.0.0.1');
  await page.addInitScript(
    (publicUrl) => localStorage.setItem('public-url', publicUrl),
    PUBLIC_URL,
  );
});

// the page may still load data when a test ends, which must not fail it
test.afterEach(({ page }) => page.unrouteAll({ behavior: 'ignoreErrors' }));

/** Serves the domain from the test server, as if the app ran there with a valid certificate */
async function serveDomain(page: Page) {
  await page.route(`${PUBLIC_URL}/**`, async (route) => {
    const url = route.request().url().replace(PUBLIC_URL, ipUrl);
    await route.fulfill({ response: await route.fetch({ url }) });
  });
}

test('the login page by IP address forwards to the login on the domain', async ({
  page,
}) => {
  await serveDomain(page);
  await page.goto(`${ipUrl}/cars`);

  await expect(page).toHaveURL(
    `${PUBLIC_URL}/login?from=%2Fcars&forwarded=true`,
  );
  await expect(page.getByRole('alert')).toContainText('car-repair.example');
});

test('asks to update the bookmark after the login on the domain', async ({
  page,
}) => {
  await serveDomain(page);
  await page.goto(`${ipUrl}/cars`);
  await expect(page).toHaveURL(/forwarded=true/);

  await page.getByLabel('Benutzername').fill(USER_NAME);
  await page.getByLabel('Passwort').fill(PASS_WORD);
  await page.getByTestId('login-button').click();

  await expect(page).toHaveURL(`${PUBLIC_URL}/cars`);
  await expect(page.getByRole('alert')).toContainText('Lesezeichen');
});

test('asks to update the bookmark when still signed in on the domain', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await serveDomain(page);
  await page.goto(`${PUBLIC_URL}/login`);
  await page.getByLabel('Benutzername').fill(USER_NAME);
  await page.getByLabel('Passwort').fill(PASS_WORD);
  await page.getByTestId('login-button').click();
  await expect(page).toHaveURL(`${PUBLIC_URL}/documents`);
  await expect(page.getByRole('alert')).toBeHidden();
  // serveDomain fetches from the IP address, which signs in there too
  await page.context().clearCookies({ domain: '127.0.0.1' });

  await page.goto(`${ipUrl}/cars`);

  await expect(page).toHaveURL(`${PUBLIC_URL}/cars`);
  const hint = page.getByRole('alert');
  await expect(hint).toContainText('Lesezeichen');
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);

  await hint.getByRole('button').click();
  await expect(hint).toBeHidden();
});

test('the login page stays on the IP address when the domain does not work', async ({
  page,
}) => {
  await page.route(`${PUBLIC_URL}/**`, (route) => route.abort());
  const check = page.waitForEvent('requestfailed', (request) =>
    request.url().startsWith(PUBLIC_URL),
  );
  await page.goto(`${ipUrl}/cars`);
  await check;

  await page.getByLabel('Benutzername').fill('someone');
  await expect(page).toHaveURL(`${ipUrl}/login?from=%2Fcars`);
});

test('the login page stays on the IP address when the user already types', async ({
  page,
}) => {
  let answer = () => {};
  const typed = new Promise<void>((resolve) => (answer = resolve));
  await page.route(`${PUBLIC_URL}/**`, async (route) => {
    await typed;
    const url = route.request().url().replace(PUBLIC_URL, ipUrl);
    await route.fulfill({ response: await route.fetch({ url }) });
  });
  const check = page.waitForEvent('requestfinished', (request) =>
    request.url().startsWith(PUBLIC_URL),
  );
  await page.goto(`${ipUrl}/login`);
  await page.getByLabel('Benutzername').press('a');
  answer();
  await check;

  await page.getByLabel('Passwort').fill('secret');
  await expect(page).toHaveURL(`${ipUrl}/login`);
  await expect(page.getByLabel('Benutzername')).toHaveValue('a');
});
