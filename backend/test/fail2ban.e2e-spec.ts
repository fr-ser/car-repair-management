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

  it('is only available to the administration and diagnostics users', async () => {
    await pactum.spec().get('/api/fail2ban/status').expectStatus(401);
    await app.asUser().get('/api/fail2ban/status').expectStatus(403);
    await app.asDiagnostics().get('/api/fail2ban/status').expectStatus(200);
  });

  it('accepts the Basic auth of the diagnostics user', async () => {
    await pactum
      .spec()
      .get('/api/fail2ban/status')
      .withAuth(
        app.env('DIAGNOSTICS_USERNAME'),
        app.env('DIAGNOSTICS_PASSWORD'),
      )
      .expectStatus(200);
  });
});
