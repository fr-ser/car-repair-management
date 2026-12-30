import { Page, expect, test } from '@playwright/test';

import { ADMINISTRATION_PASS_WORD, ADMINISTRATION_USER_NAME } from './config';

// only the administration sees the debug page, so these tests sign in as it instead of the workshop user
test.use({ storageState: { cookies: [], origins: [] } });

const pageLoad = {
  userName: 'administration-with-a-long-name',
  deviceType: 'mobile',
  os: 'Android 10',
  browser: 'Samsung Internet for Android 29.0',
  screenWidth: 412,
  screenHeight: 915,
  windowWidth: 412,
  windowHeight: 780,
  pixelRatio: 2.625,
  touchPoints: 5,
  userAgent:
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) ' +
    'SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36',
  createdAt: '2026-01-01T08:00:00.000Z',
  updatedAt: '2026-02-01T08:00:00.000Z',
  lastAssistantUse: {
    clientName: 'Assistant with a rather long name',
    lastUsedAt: '2026-02-01T09:00:00.000Z',
  },
};

async function openDebugPage(page: Page) {
  await page.goto('login');
  await page.getByLabel('Benutzername').fill(ADMINISTRATION_USER_NAME);
  await page.getByLabel('Passwort').fill(ADMINISTRATION_PASS_WORD);
  await page.getByTestId('login-button').click();
  await expect(page.getByTestId('login-button')).not.toBeVisible();

  await page.goto('debug');
}

test('the activity tab opens first and fits on smaller screens', async ({
  page,
}) => {
  await page.route('**/api/database-overview/last-page-loads', (route) =>
    route.fulfill({ json: [pageLoad] }),
  );
  await page.route('**/api/database-overview', (route) =>
    route.fulfill({
      json: [
        {
          table: 'Document',
          count: 123456,
          lastUpdatedAt: '2026-02-02T08:00:00.000Z',
        },
      ],
    }),
  );
  await openDebugPage(page);
  await expect(page.getByRole('tab', { name: 'Aktivität' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  const users = page.getByTestId('user-activity');
  const database = page.getByTestId('database-overview');
  await expect(users).toContainText(pageLoad.userName);
  await expect(database).toContainText('123.456');

  // the first iPhone SE, the reference phone (the later iPhone SE), a tablet
  // and the narrowest screen that shows the users in columns
  for (const width of [320, 375, 700, 900]) {
    await page.setViewportSize({ width, height: 800 });
    for (const table of [users, database]) {
      const overflow = await table.evaluate(
        (element) =>
          element.getBoundingClientRect().right -
          document.documentElement.clientWidth,
      );
      expect(overflow, `width ${width}`).toBeLessThanOrEqual(0);
    }
    await expect(users, `width ${width}`).toContainText(
      'Handy, Android 10, Samsung Internet for Android 29.0',
    );
    await expect(users, `width ${width}`).toContainText('412×780');
    await expect(users, `width ${width}`).toContainText(
      pageLoad.lastAssistantUse.clientName,
    );
  }
});

test('the plain text of fail2ban wraps on smaller screens', async ({
  page,
}) => {
  await page.route('**/api/fail2ban/status', (route) =>
    route.fulfill({
      json: {
        state: 'running',
        jails: [
          {
            name: 'sshd',
            status:
              '|  `- Journal matches:\t_SYSTEMD_UNIT=sshd.service + _COMM=sshd\n' +
              '2001:db8:1111:2222:3333:4444:5555:6666 \t2026-12-17 10:20:01 + 7200 = 2026-12-17 12:20:01',
            settings: `[sshd]\nlogpath = /${'long-folder-name/'.repeat(8)}`,
          },
        ],
      },
    }),
  );
  await openDebugPage(page);
  await page.getByRole('tab', { name: 'fail2ban' }).click();

  const jail = page.getByTestId('fail2ban-jail-sshd');
  await expect(jail).toBeVisible();
  for (const width of [320, 375]) {
    await page.setViewportSize({ width, height: 800 });
    for (const text of await jail.locator('pre').all()) {
      const overflow = await text.evaluate(
        (element) => element.scrollWidth - element.clientWidth,
      );
      expect(overflow, `width ${width}`).toBeLessThanOrEqual(0);
    }
    const { right } = await jail.evaluate((element) =>
      element.getBoundingClientRect().toJSON(),
    );
    expect(right, `width ${width}`).toBeLessThanOrEqual(width);
  }
});
