import {
  Client,
  type OAuthClientProvider,
  type StoredOAuthClientInformation,
  type StoredOAuthTokens,
  StreamableHTTPClientTransport,
  UnauthorizedError,
} from '@modelcontextprotocol/client';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'crypto';
import pactum from 'pactum';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AUTH_JWT_COOKIE_KEY } from '@/src/config';
import { TokenResponse } from '@/src/oauth/oauth.dto';

import { setupTestApp } from './helpers';

const BASE_URL = 'http://localhost:8001'; // MCP_PUBLIC_URL of .env.test
const MCP_URL = `${BASE_URL}/api/mcp`;
const CLAUDE_REDIRECT = 'https://claude.ai/api/mcp/auth_callback';

describe('MCP with OAuth e2e', () => {
  const app = setupTestApp();

  afterEach(() => {
    vi.useRealTimers();
  });

  async function register(
    redirectUris = [CLAUDE_REDIRECT],
    clientName = 'Claude',
  ): Promise<string> {
    return pactum
      .spec()
      .post('/api/oauth/register')
      .withBody({
        client_name: clientName,
        redirect_uris: redirectUris,
        token_endpoint_auth_method: 'none', // unknown parameters are ignored
      })
      .expectStatus(201)
      .returns('client_id');
  }

  const verifier = randomBytes(32).toString('base64url');
  const authorizationRequest = (clientId: string) => ({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: CLAUDE_REDIRECT,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
    state: 'some-state',
    scope: 'read',
    resource: MCP_URL,
  });

  /** The user allows the access; returns the address that leads back to the assistant */
  async function approve(clientId: string, request = app.asUser()) {
    const redirectTo: string = await request
      .post('/api/oauth/authorization')
      .withBody(authorizationRequest(clientId))
      .expectStatus(201)
      .returns('redirectTo');
    return new URL(redirectTo);
  }

  const tokenRequest = (params: Record<string, string>) =>
    pactum
      .spec()
      .post('/api/oauth/token')
      .withHeaders('Content-Type', 'application/x-www-form-urlencoded')
      .withBody(new URLSearchParams(params).toString());

  const exchange = (clientId: string, code: string, changes = {}) =>
    tokenRequest({
      grant_type: 'authorization_code',
      client_id: clientId,
      redirect_uri: CLAUDE_REDIRECT,
      code_verifier: verifier,
      code,
      resource: MCP_URL,
      ...changes,
    });

  const refresh = (clientId: string, refreshToken: string) =>
    tokenRequest({
      grant_type: 'refresh_token',
      client_id: clientId,
      refresh_token: refreshToken,
    });

  async function connect() {
    const clientId = await register();
    const code = (await approve(clientId)).searchParams.get('code')!;
    const tokens: TokenResponse = await exchange(clientId, code)
      .expectStatus(200)
      .returns('res.body');
    return { clientId, code, tokens };
  }

  const listTools = (accessToken: string) =>
    pactum
      .spec()
      .post('/api/mcp')
      .withHeaders({
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json, text/event-stream',
      })
      .withBody({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} });

  describe('with the official MCP client', () => {
    /** Goes through the whole login the way an assistant does: discovery, registration, consent and tokens */
    async function connectClient() {
      let clientInformation: StoredOAuthClientInformation | undefined;
      let tokens: StoredOAuthTokens | undefined;
      let codeVerifier = '';
      let authorizationUrl: URL | undefined;
      const authProvider: OAuthClientProvider = {
        redirectUrl: 'http://localhost:3118/callback',
        clientMetadata: {
          client_name: 'Test assistant',
          redirect_uris: ['http://localhost:3118/callback'],
        },
        clientInformation: () => clientInformation,
        saveClientInformation: (information) => {
          clientInformation = information;
        },
        tokens: () => tokens,
        saveTokens: (newTokens) => {
          tokens = newTokens;
        },
        redirectToAuthorization: (url) => {
          authorizationUrl = url;
        },
        saveCodeVerifier: (newVerifier) => {
          codeVerifier = newVerifier;
        },
        codeVerifier: () => codeVerifier,
      };
      const newClient = () => new Client({ name: 'test', version: '1.0.0' });
      const transport = new StreamableHTTPClientTransport(new URL(MCP_URL), {
        authProvider,
      });
      await expect(newClient().connect(transport)).rejects.toThrow(
        UnauthorizedError,
      );

      expect(authorizationUrl?.pathname).toBe('/oauth/authorize');
      const redirectTo: string = await app
        .asUser()
        .post('/api/oauth/authorization')
        .withBody(Object.fromEntries(authorizationUrl!.searchParams))
        .expectStatus(201)
        .returns('redirectTo');
      await transport.finishAuth(new URL(redirectTo).searchParams);

      const client = newClient();
      await client.connect(
        new StreamableHTTPClientTransport(new URL(MCP_URL), { authProvider }),
      );
      return client;
    }

    function parse(result: Awaited<ReturnType<Client['callTool']>>): unknown {
      const [content] = result.content;
      if (content.type !== 'text') throw new Error('expected a text');
      return result.isError ? content.text : JSON.parse(content.text);
    }

    it('logs in and offers only tools that read', async () => {
      const client = await connectClient();

      const { tools } = await client.listTools();

      expect(tools.map(({ name }) => name).sort()).toEqual([
        'get_car',
        'get_client',
        'get_document',
        'get_order',
        'list_orders_without_invoice',
        'search_articles',
        'search_cars',
        'search_clients',
        'search_documents',
        'search_orders',
      ]);
      for (const tool of tools) {
        expect(tool.title, tool.name).toBeTruthy();
        expect(tool.annotations, tool.name).toMatchObject({
          readOnlyHint: true,
          destructiveHint: false,
        });
      }
      await client.close();
    });

    it('reads the data of the shop', async () => {
      const owner = await app.prisma.client.create({
        data: { clientNumber: 'K1', firstName: 'Ada', lastName: 'Miller' },
      });
      const car = await app.prisma.car.create({
        data: {
          licensePlate: 'B-AM 1',
          manufacturer: 'VW',
          model: 'Golf',
          clientId: owner.id,
        },
      });
      const order = await app.prisma.order.create({
        data: {
          orderNumber: 'Auf1',
          title: 'Change tires',
          orderDate: '2026-12-01',
          status: 'in_progress',
          carId: car.id,
          clientId: owner.id,
          positions: {
            create: { type: 'item', sortOrder: 0, pricePerUnit: '12.50' },
          },
        },
      });
      await app.prisma.article.create({
        data: { id: 'T/1', description: 'Winter tire', price: 80, amount: 4 },
      });
      const document = await app.prisma.document.create({
        data: {
          documentNumber: '26-12-001-K',
          type: 'offer',
          documentDate: '2026-12-01',
          orderId: order.id,
          clientLastName: 'Miller',
          carLicensePlate: 'B-AM 1',
          carManufacturer: 'VW',
          carModel: 'Golf',
        },
      });
      const client = await connectClient();
      const call = async (name: string, args: Record<string, unknown>) =>
        parse(await client.callTool({ name, arguments: args }));

      const list = (item: object) => ({
        data: [item],
        meta: { totalItems: 1, page: 1 },
      });
      const clientId = owner.id;
      expect(await call('search_clients', { search: 'Mil' })).toMatchObject(
        list({ id: clientId, lastName: 'Miller' }),
      );
      expect(await call('get_client', { id: clientId })).toMatchObject({
        cars: [{ licensePlate: 'B-AM 1' }],
      });
      expect(await call('search_cars', { clientId })).toMatchObject(
        list({ id: car.id }),
      );
      expect(await call('get_car', { id: car.id })).toMatchObject({
        client: { lastName: 'Miller' },
      });
      expect(await call('search_orders', { carId: car.id })).toMatchObject(
        list({ title: 'Change tires', positions: [{ pricePerUnit: '12.5' }] }),
      );
      expect(await call('get_order', { id: order.id })).toMatchObject({
        orderNumber: 'Auf1',
        documents: [{ id: document.id }],
      });
      expect(await call('list_orders_without_invoice', {})).toMatchObject(
        list({ id: order.id }),
      );
      expect(
        await call('list_orders_without_invoice', { withoutOffer: true }),
      ).toMatchObject({ data: [] });
      expect(await call('search_documents', { search: '26-12' })).toMatchObject(
        list({ id: document.id }),
      );
      expect(await call('get_document', { id: document.id })).toMatchObject({
        type: 'offer',
        positions: [],
      });
      expect(await call('search_articles', { search: 'tire' })).toMatchObject(
        list({ id: 'T/1', amount: '4' }),
      );
      expect(await call('search_clients', { page: 2 })).toMatchObject({
        data: [],
        meta: { totalItems: 1, page: 2 },
      });
      await client.close();
    });

    it('answers unknown ids and invalid arguments with an error', async () => {
      const client = await connectClient();

      const unknown = await client.callTool({
        name: 'get_order',
        arguments: { id: 999_999 },
      });
      expect(unknown.isError).toBe(true);
      expect(parse(unknown)).toBe('Record not found');

      const tooMany = await client.callTool({
        name: 'search_orders',
        arguments: { limit: 1000 },
      });
      expect(tooMany.isError).toBe(true);
      await client.close();
    });
  });

  describe('discovery', () => {
    it('points an assistant without a token to the login', async () => {
      await pactum
        .spec()
        .post('/api/mcp')
        .withBody({})
        .expectStatus(401)
        .expectHeader(
          'www-authenticate',
          `Bearer resource_metadata="${BASE_URL}/.well-known/oauth-protected-resource/api/mcp", scope="read"`,
        );
    });

    it.each(['', '/api/mcp'])(
      'describes the MCP endpoint at the well-known path%s',
      async (suffix) => {
        await pactum
          .spec()
          .get(`/.well-known/oauth-protected-resource${suffix}`)
          .expectStatus(200)
          .expectJsonLike({
            resource: MCP_URL,
            authorization_servers: [BASE_URL],
          });
      },
    );

    it('describes the login', async () => {
      await pactum
        .spec()
        .get('/.well-known/oauth-authorization-server')
        .expectStatus(200)
        .expectJsonLike({
          issuer: BASE_URL,
          authorization_endpoint: `${BASE_URL}/oauth/authorize`,
          code_challenge_methods_supported: ['S256'],
          token_endpoint_auth_methods_supported: ['none'],
        });
    });
  });

  describe('registration', () => {
    it.each([
      'https://evil.example/callback',
      'https://claude.ai.evil.example/callback',
      'https://claude.ai:8443/callback',
      'https://claude.ai@evil.example/callback',
      'http://claude.ai/api/mcp/auth_callback',
      'http://localhost.evil.example/callback',
      'javascript:alert(1)',
      'not a url',
    ])('rejects the redirect to %s', async (uri) => {
      await pactum
        .spec()
        .post('/api/oauth/register')
        .withBody({ redirect_uris: [uri] })
        .expectStatus(400)
        .expectJsonLike({ error: 'invalid_redirect_uri' });
    });

    it('leaves out the redirects that are not allowed', async () => {
      await pactum
        .spec()
        .post('/api/oauth/register')
        .withBody({
          redirect_uris: ['https://evil.example/', 'http://127.0.0.1:33418/'],
        })
        .expectStatus(201)
        .expectJsonLike({
          client_name: '127.0.0.1',
          redirect_uris: ['http://127.0.0.1:33418/'],
        });
    });

    it('keeps line breaks and markup out of the name, which is logged', async () => {
      await pactum
        .spec()
        .post('/api/oauth/register')
        .withBody({
          client_name: 'A\nB <b>"C"</b>',
          redirect_uris: [CLAUDE_REDIRECT],
        })
        .expectStatus(201)
        .expectJsonLike({ client_name: 'AB bCb' });
    });

    it('stores nothing', async () => {
      await register();
      expect(await app.prisma.oAuthGrant.count()).toBe(0);
    });
  });

  describe('consent', () => {
    it('tells the user who asks for access', async () => {
      const clientId = await register();
      await app
        .asUser()
        .get('/api/oauth/authorization')
        .withQueryParams(authorizationRequest(clientId))
        .expectStatus(200)
        .expectJson({
          clientName: 'Claude',
          redirectHost: 'claude.ai',
          cancelUrl: `${CLAUDE_REDIRECT}?error=access_denied&state=some-state&iss=${encodeURIComponent(BASE_URL)}`,
        });
    });

    it('needs a login', async () => {
      const clientId = await register();
      await pactum
        .spec()
        .post('/api/oauth/authorization')
        .withBody(authorizationRequest(clientId))
        .expectStatus(401);
    });

    it('is open to every role', async () => {
      const clientId = await register();
      await approve(clientId, app.asReadOnly());
      await approve(clientId, app.asAdministration());
    });

    it.each([
      ['another redirect', { redirect_uri: 'https://claude.ai/other' }],
      ['another resource', { resource: 'https://example.com/mcp' }],
      ['an unknown client', { client_id: 'unknown' }],
      ['no code challenge', { code_challenge: undefined }],
      ['a plain code challenge', { code_challenge_method: 'plain' }],
    ])('rejects %s', async (_, changes) => {
      const clientId = await register();
      await app
        .asUser()
        .post('/api/oauth/authorization')
        .withBody({ ...authorizationRequest(clientId), ...changes })
        .expectStatus(400);
    });

    it('allows programs on the computer of the user to change the port', async () => {
      const clientId = await register(['http://localhost:1111/callback']);
      const request = authorizationRequest(clientId);
      const approveFor = (redirectUri: string) =>
        app
          .asUser()
          .post('/api/oauth/authorization')
          .withBody({ ...request, redirect_uri: redirectUri });

      await approveFor('http://localhost:2222/callback').expectStatus(201);
      await approveFor('http://localhost:2222/other').expectStatus(400);
    });
  });

  describe('tokens', () => {
    it('hands the code and the state back to the assistant', async () => {
      const url = await approve(await register());
      expect(url.origin + url.pathname).toBe(CLAUDE_REDIRECT);
      expect(url.searchParams.get('state')).toBe('some-state');
      expect(url.searchParams.get('iss')).toBe(BASE_URL);
    });

    it('accepts a code only once', async () => {
      const { clientId, code } = await connect();
      await exchange(clientId, code)
        .expectStatus(400)
        .expectJsonLike({ error: 'invalid_grant' });
    });

    it('accepts a code only for a minute', async () => {
      const clientId = await register();
      const code = (await approve(clientId)).searchParams.get('code')!;
      vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 61_000 });
      await exchange(clientId, code).expectStatus(400);
    });

    it.each([
      ['code verifier', { code_verifier: 'wrong' }],
      ['redirect', { redirect_uri: 'https://claude.ai/other' }],
    ])('rejects a code with a wrong %s', async (_, changes) => {
      const clientId = await register();
      const code = (await approve(clientId)).searchParams.get('code')!;
      await exchange(clientId, code, changes)
        .expectStatus(400)
        .expectJsonLike({ error: 'invalid_grant' });
      expect(await app.prisma.oAuthGrant.count()).toBe(0);
    });

    it('rejects a code of another client', async () => {
      const code = (await approve(await register())).searchParams.get('code')!;
      const other = await register([CLAUDE_REDIRECT], 'Other');
      await exchange(other, code).expectStatus(400);
    });

    it('stores no token in plain text', async () => {
      const { tokens } = await connect();
      const stored = JSON.stringify(await app.prisma.oAuthGrant.findMany());
      expect(stored).not.toContain(tokens.refresh_token);
      expect(stored).not.toContain(tokens.access_token);
    });

    it('replaces the refresh token with every use', async () => {
      const { clientId, tokens } = await connect();
      const renewed: TokenResponse = await refresh(
        clientId,
        tokens.refresh_token,
      )
        .expectStatus(200)
        .returns('res.body');

      expect(renewed.refresh_token).not.toBe(tokens.refresh_token);
      await listTools(renewed.access_token).expectStatus(200);
      await refresh(clientId, renewed.refresh_token).expectStatus(200);
    });

    it('lets the assistant repeat a refresh whose answer got lost', async () => {
      const { clientId, tokens } = await connect();
      await refresh(clientId, tokens.refresh_token).expectStatus(200);
      await refresh(clientId, tokens.refresh_token).expectStatus(200);
    });

    it('disconnects the assistant when a replaced refresh token is used later', async () => {
      const { clientId, tokens } = await connect();
      const renewed: TokenResponse = await refresh(
        clientId,
        tokens.refresh_token,
      ).returns('res.body');

      vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 5 * 60_000 });
      await refresh(clientId, tokens.refresh_token)
        .expectStatus(400)
        .expectJsonLike({ error: 'invalid_grant' });

      await listTools(renewed.access_token).expectStatus(401);
      await refresh(clientId, renewed.refresh_token).expectStatus(400);
    });

    it('needs a new login after 30 days without use', async () => {
      const { clientId, tokens } = await connect();
      vi.useFakeTimers({
        toFake: ['Date'],
        now: Date.now() + 31 * 24 * 60 * 60_000,
      });
      await refresh(clientId, tokens.refresh_token).expectStatus(400);
    });

    it('disconnects the assistant when the password of the user changes', async () => {
      const { clientId, tokens } = await connect();
      await listTools(tokens.access_token).expectStatus(200);

      // stands for a password that was changed since
      await app.prisma.oAuthGrant.updateMany({
        data: { credentialsHash: 'hash of the earlier password' },
      });

      await listTools(tokens.access_token)
        .expectStatus(401)
        .expectHeaderContains('www-authenticate', 'invalid_token');
      await refresh(clientId, tokens.refresh_token).expectStatus(400);
    });
  });

  describe('connections', () => {
    const connectionId = async () =>
      (await app.prisma.oAuthGrant.findFirstOrThrow()).id;
    const callTool = (accessToken: string) =>
      pactum
        .spec()
        .post('/api/mcp')
        .withHeaders({
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json, text/event-stream',
        })
        .withBody({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: { name: 'search_clients', arguments: {} },
        })
        .expectStatus(200);

    it('logs which assistant did what', async () => {
      const log = vi.spyOn(Logger.prototype, 'log');
      const { clientId, tokens } = await connect();
      await callTool(tokens.access_token);
      await refresh(clientId, tokens.refresh_token).expectStatus(200);

      const user = app.env('USERNAME');
      const assistant = `"Claude" (${(await connectionId()).slice(0, 8)})`;
      const lines = log.mock.calls.map(([line]) => String(line));
      expect(lines).toEqual(
        expect.arrayContaining([
          `${user} connected ${assistant}, which returned to claude.ai`,
          `Tool search_clients for ${user} via ${assistant}`,
          `${assistant} of ${user} got new tokens`,
        ]),
      );
    });

    it('lists the assistants of the user, and all for the administration', async () => {
      await connect();
      const id = await connectionId();
      const connection = {
        id,
        shortId: id.slice(0, 8),
        clientName: 'Claude',
        userName: app.env('USERNAME'),
      };

      const own: object[] = await app
        .asUser()
        .get('/api/oauth/connections')
        .expectStatus(200)
        .returns('res.body');
      expect(own).toEqual([
        {
          ...connection,
          createdAt: expect.any(String),
          lastUsedAt: expect.any(String),
        },
      ]);
      await app
        .asAdministration()
        .get('/api/oauth/connections')
        .expectJsonLike([connection]);
      await app.asReadOnly().get('/api/oauth/connections').expectJson([]);
      await pactum.spec().get('/api/oauth/connections').expectStatus(401);
    });

    it('does not list assistants that lost their access', async () => {
      await connect();
      await app.prisma.oAuthGrant.updateMany({
        data: { credentialsHash: 'hash of the earlier password' },
      });
      await app.asUser().get('/api/oauth/connections').expectJson([]);
    });

    it('ends the access of one assistant at once and keeps the others', async () => {
      const first = await connect();
      const id = await connectionId();
      const second = await connect();

      await app
        .asUser()
        .delete(`/api/oauth/connections/${id}`)
        .expectStatus(204);

      await listTools(first.tokens.access_token).expectStatus(401);
      await refresh(first.clientId, first.tokens.refresh_token)
        .expectStatus(400)
        .expectJsonLike({ error: 'invalid_grant' });
      await listTools(second.tokens.access_token).expectStatus(200);
      await app
        .asUser()
        .delete(`/api/oauth/connections/${id}`)
        .expectStatus(404);
    });

    it('lets only the user and the administration disconnect an assistant', async () => {
      const { tokens } = await connect();
      const path = `/api/oauth/connections/${await connectionId()}`;

      await pactum.spec().delete(path).expectStatus(401);
      await app.asReadOnly().delete(path).expectStatus(404);
      await listTools(tokens.access_token).expectStatus(200);

      await app.asAdministration().delete(path).expectStatus(204);
      await listTools(tokens.access_token).expectStatus(401);
    });

    it('stores the last use, at most once a minute', async () => {
      const { tokens } = await connect();
      const lastUse = async () =>
        (await app.prisma.oAuthGrant.findFirstOrThrow()).lastUsedAt.getTime();
      const connected = await lastUse();

      await callTool(tokens.access_token);
      expect(await lastUse()).toBe(connected);

      vi.useFakeTimers({ toFake: ['Date'], now: connected + 61_000 });
      await callTool(tokens.access_token);
      expect(await lastUse()).toBeGreaterThanOrEqual(connected + 61_000);
    });

    it('still notices a replaced refresh token right after a use', async () => {
      const { clientId, tokens } = await connect();
      const renewed: TokenResponse = await refresh(
        clientId,
        tokens.refresh_token,
      ).returns('res.body');
      vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 5 * 60_000 });
      await callTool(renewed.access_token);

      await refresh(clientId, tokens.refresh_token).expectStatus(400);
    });
  });

  describe('separation from the login', () => {
    it('does not accept the login cookie for MCP', async () => {
      await app.asUser().post('/api/mcp').withBody({}).expectStatus(401);
    });

    it('does not accept the token of an assistant for the API', async () => {
      const { tokens } = await connect();
      await pactum
        .spec()
        .get('/api/clients')
        .withHeaders('Authorization', `Bearer ${tokens.access_token}`)
        .expectStatus(401);
      await pactum
        .spec()
        .withCookies(AUTH_JWT_COOKIE_KEY, tokens.access_token)
        .get('/api/clients')
        .expectStatus(401);
    });

    it('does not accept a login or client id as a token for MCP', async () => {
      const { clientId } = await connect();
      const login = await app
        .get(JwtService)
        .signAsync(
          { grantId: (await app.prisma.oAuthGrant.findFirstOrThrow()).id },
          { secret: app.env('JWT_SECRET'), audience: MCP_URL },
        );
      await listTools(login).expectStatus(401);
      await listTools(clientId).expectStatus(401);
    });
  });
});
