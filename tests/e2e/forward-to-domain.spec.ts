import { type Page, expect, test } from '@playwright/test';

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
