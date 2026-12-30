import { type Page, expect, test } from '@playwright/test';
import { createHash } from 'node:crypto';

import {
  ADMINISTRATION_PASS_WORD,
  ADMINISTRATION_USER_NAME,
  PASS_WORD,
  USER_NAME,
} from './config';

const CALLBACK = 'http://localhost:3118/callback';
const VERIFIER = 'a-code-verifier-of-at-least-43-characters-0123456789';

/** Registers an assistant and returns the address it opens for the user, as an assistant finds it */
async function authorizationUrl(page: Page, name = 'Test assistant') {
  const metadata = await page.request.get(
    '/.well-known/oauth-authorization-server',
  );
  const { authorization_endpoint, registration_endpoint } =
    (await metadata.json()) as Record<string, string>;
  const registration = await page.request.post(
    new URL(registration_endpoint).pathname,
    { data: { client_name: name, redirect_uris: [CALLBACK] } },
  );
  const { client_id } = (await registration.json()) as { client_id: string };
  const params = new URLSearchParams({
    response_type: 'code',
    client_id,
    redirect_uri: CALLBACK,
    code_challenge: createHash('sha256').update(VERIFIER).digest('base64url'),
    code_challenge_method: 'S256',
    state: 'a/b+c&d=e',
  });
  return {
    clientId: client_id,
    url: `${new URL(authorization_endpoint).pathname}?${params}`,
  };
}

test.beforeEach(async ({ page }) => {
  // stands for the assistant
  await page.route(`${CALLBACK}?*`, (route) =>
    route.fulfill({ body: 'connected' }),
  );
});

test.describe('signed out', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('connects an assistant after the login', async ({ page }) => {
    const { url, clientId } = await authorizationUrl(page);
    await page.goto(url);
    await page.getByLabel('Benutzername').fill(USER_NAME);
    await page.getByLabel('Passwort').fill(PASS_WORD);
    await page.getByTestId('login-button').click();

    await expect(page.getByText('„Test assistant“')).toBeVisible();
    await page.getByRole('button', { name: 'Erlauben' }).click();

    await expect(page).toHaveURL(/^http:\/\/localhost:3118\/callback\?code=/);
    const answer = new URL(page.url()).searchParams;
    expect(answer.get('state')).toBe('a/b+c&d=e');

    const tokens = await page.request.post('/api/oauth/token', {
      form: {
        grant_type: 'authorization_code',
        client_id: clientId,
        redirect_uri: CALLBACK,
        code: answer.get('code')!,
        code_verifier: VERIFIER,
      },
    });
    expect(tokens.status()).toBe(200);
  });
});

test('lets the administration disconnect the assistant of a user', async ({
  page,
}) => {
  // other tests connect assistants at the same time, so this one is found by its name
  const name = `Assistant ${Date.now()}`;
  const { url, clientId } = await authorizationUrl(page, name);
  await page.goto(url);
  await page.getByRole('button', { name: 'Erlauben' }).click();
  await expect(page).toHaveURL(/^http:\/\/localhost:3118\/callback\?code=/);
  const tokens = await page.request.post('/api/oauth/token', {
    form: {
      grant_type: 'authorization_code',
      client_id: clientId,
      redirect_uri: CALLBACK,
      code: new URL(page.url()).searchParams.get('code')!,
      code_verifier: VERIFIER,
    },
  });
  const { access_token } = (await tokens.json()) as { access_token: string };
  const requestStatus = async () => {
    const response = await page.request.post('/api/mcp', {
      headers: {
        Authorization: `Bearer ${access_token}`,
        Accept: 'application/json, text/event-stream',
      },
      data: { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
    });
    return response.status();
  };
  expect(await requestStatus()).toBe(200);

  // the user does not see the assistants, only the administration
  await page.goto('/debug');
  await expect(page.getByRole('alert')).toContainText(
    'nur für die Administration',
  );
  await expect(page.getByRole('tab', { name: 'KI-Assistenten' })).toBeHidden();
  await page.context().clearCookies();
  await page.goto('/login');
  await page.getByLabel('Benutzername').fill(ADMINISTRATION_USER_NAME);
  await page.getByLabel('Passwort').fill(ADMINISTRATION_PASS_WORD);
  await page.getByTestId('login-button').click();
  await page.getByRole('button', { name: 'Debug' }).click();
  await page.getByRole('tab', { name: 'KI-Assistenten' }).click();
  const row = page
    .getByTestId('assistant-connection')
    .filter({ hasText: name });
  await expect(row).toBeVisible();
  for (const width of [320, 375]) {
    await page.setViewportSize({ width, height: 667 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    // the assistants of other tests can push the row below the screen
    const button = row.getByRole('button', { name: 'Trennen' });
    await button.scrollIntoViewIfNeeded();
    await expect(button).toBeInViewport({ ratio: 1 });
  }

  await row.getByRole('button', { name: 'Trennen' }).click();
  await page.getByTestId('confirm-dialog-button-confirm').click();

  await expect(row).toBeHidden();
  expect(await requestStatus()).toBe(401);
});

test('lets the user decide whether the assistant may change data', async ({
  page,
}) => {
  const scopeFor = async (choose: () => Promise<void>) => {
    const { url, clientId } = await authorizationUrl(page);
    // the address must not decide for the user
    await page.goto(`${url}&allowWrite=true&scope=read+write`);
    await choose();
    await page.getByRole('button', { name: 'Erlauben' }).click();
    await expect(page).toHaveURL(/callback\?code=/);
    const tokens = await page.request.post('/api/oauth/token', {
      form: {
        grant_type: 'authorization_code',
        client_id: clientId,
        redirect_uri: CALLBACK,
        code: new URL(page.url()).searchParams.get('code')!,
        code_verifier: VERIFIER,
      },
    });
    return ((await tokens.json()) as { scope: string }).scope;
  };

  expect(
    await scopeFor(() => expect(page.getByLabel('Nur lesen')).toBeChecked()),
  ).toBe('read');
  expect(
    await scopeFor(() => page.getByLabel('Lesen und ändern').check()),
  ).toBe('read write');
});

test('returns to the assistant without access when cancelled', async ({
  page,
}) => {
  await page.goto((await authorizationUrl(page)).url);
  await page.getByRole('link', { name: 'Abbrechen' }).click();

  await expect(page).toHaveURL(/callback\?error=access_denied/);
});

test('explains an invalid request', async ({ page }) => {
  await page.goto('/oauth/authorize?client_id=unknown');
  await expect(page.getByRole('alert')).toContainText('ungültig');
  await expect(page.getByRole('button', { name: 'Erlauben' })).toBeHidden();
});

for (const width of [320, 375]) {
  test(`fits a phone of ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 667 });
    await page.goto((await authorizationUrl(page)).url);
    await page.getByLabel('Lesen und ändern').check();
    await expect(page.getByRole('button', { name: 'Erlauben' })).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}
