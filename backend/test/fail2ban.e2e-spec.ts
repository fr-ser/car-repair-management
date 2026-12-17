import pactum from 'pactum';
import { describe, it } from 'vitest';

import { setupTestApp } from './helpers';

describe('fail2ban status e2e', () => {
  const app = setupTestApp({ resetDb: false });

  it('returns the state of fail2ban', async () => {
    // the jails depend on the machine: in CI fail2ban is not installed
    await app
      .asAdministration()
      .get('/api/fail2ban/status')
      .expectStatus(200)
      .expectHeader('cache-control', 'no-store')
      .expectJsonSchema({
        type: 'object',
        required: ['state'],
        properties: {
          state: { enum: ['not_installed', 'not_running', 'running'] },
        },
      });
  });

  it('is only available to the administration and read-only users', async () => {
    await pactum.spec().get('/api/fail2ban/status').expectStatus(401);
    await app.asUser().get('/api/fail2ban/status').expectStatus(403);
    await app.asReadOnly().get('/api/fail2ban/status').expectStatus(200);
  });

  it('accepts the read-only Basic auth', async () => {
    await pactum
      .spec()
      .get('/api/fail2ban/status')
      .withAuth(app.env('READONLY_USERNAME'), app.env('READONLY_PASSWORD'))
      .expectStatus(200);
  });
});
