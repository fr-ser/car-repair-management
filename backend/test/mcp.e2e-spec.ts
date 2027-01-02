import {
  Client,
  type ClientOptions,
  type OAuthClientProvider,
  type OAuthDiscoveryState,
  type StoredOAuthClientInformation,
  type StoredOAuthTokens,
  StreamableHTTPClientTransport,
  UnauthorizedError,
} from '@modelcontextprotocol/client';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'crypto';
import { rm, writeFile } from 'fs/promises';
import pactum from 'pactum';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '@/src/auth/auth.service';
import { PERMISSION } from '@/src/auth/permissions';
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
  async function approve(
    clientId: string,
    request = app.asUser(),
    decision: { allowWrite?: boolean } = {},
  ) {
    const redirectTo: string = await request
      .post('/api/oauth/authorization')
      .withBody({ ...authorizationRequest(clientId), ...decision })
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

  async function connect(decision: { allowWrite?: boolean } = {}) {
    const clientId = await register();
    const url = await approve(clientId, app.asUser(), decision);
    const code = url.searchParams.get('code')!;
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
    async function connectClient({
      allowWrite = false,
      asAdministration = false,
      clientOptions,
    }: {
      allowWrite?: boolean;
      asAdministration?: boolean;
      clientOptions?: ClientOptions;
    } = {}) {
      let clientInformation: StoredOAuthClientInformation | undefined;
      let tokens: StoredOAuthTokens | undefined;
      let codeVerifier = '';
      let discoveryState: OAuthDiscoveryState | undefined;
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
        saveDiscoveryState: (state) => {
          discoveryState = state;
        },
        discoveryState: () => discoveryState,
      };
      const newClient = () =>
        new Client({ name: 'test', version: '1.0.0' }, clientOptions);
      const transport = new StreamableHTTPClientTransport(new URL(MCP_URL), {
        authProvider,
      });
      await expect(newClient().connect(transport)).rejects.toThrow(
        UnauthorizedError,
      );

      expect(authorizationUrl?.pathname).toBe('/oauth/authorize');
      const request = asAdministration ? app.asAdministration() : app.asUser();
      const redirectTo: string = await request
        .post('/api/oauth/authorization')
        .withBody({
          ...Object.fromEntries(authorizationUrl!.searchParams),
          allowWrite,
        })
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

    it('ends the requests that wait for new tools, as they would delay every stop of the app', async () => {
      const client = await connectClient({
        clientOptions: { versionNegotiation: { mode: 'auto' } },
      });

      const subscription = await client.listen({ toolsListChanged: true });

      expect(await subscription.closed).toBe('graceful');
    });

    it('logs in and offers only tools that read by default', async () => {
      const client = await connectClient();

      const { tools } = await client.listTools();

      expect(tools.map(({ name }) => name).sort()).toEqual([
        'get_car',
        'get_client',
        'get_document',
        'get_document_pdf',
        'get_order',
        'report_orders_without_invoice',
        'search_articles',
        'search_cars',
        'search_clients',
        'search_documents',
        'search_earlier_positions',
        'search_orders',
      ]);
      for (const tool of tools) {
        expect(tool.title, tool.name).toBeTruthy();
        expect(tool.annotations, tool.name).toMatchObject({
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
        });
      }
      await client.close();
    });

    it('tells only the assistants of the workshop how the people there work', async () => {
      const workshop = await connectClient();
      const administration = await connectClient({ asAdministration: true });

      const workshopStyle = 'The users often dictate';
      expect(workshop.getInstructions()).toContain(workshopStyle);
      expect(administration.getInstructions()).not.toContain(workshopStyle);

      const businessRule = 'has no consistent unit';
      expect(workshop.getInstructions()).toContain(businessRule);
      expect(administration.getInstructions()).toContain(businessRule);
      await workshop.close();
      await administration.close();
    });

    it('sends instructions that Claude Code does not cut off', async () => {
      const MAX_LENGTH = 4096;
      for (const asAdministration of [false, true]) {
        const client = await connectClient({
          asAdministration,
          allowWrite: true,
        });
        expect(client.getInstructions()!.length).toBeLessThanOrEqual(
          MAX_LENGTH,
        );
        await client.close();
      }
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
            create: {
              type: 'item',
              sortOrder: 0,
              pricePerUnit: '12.50',
              amount: 3,
              discount: 10,
            },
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
          positions: {
            create: [
              { type: 'heading', sortOrder: 0, text: 'Tires' },
              { type: 'item', sortOrder: 1, pricePerUnit: 80, amount: 4 },
            ],
          },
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
      expect(
        await call('search_clients', { search: ' miller ADA ' }),
      ).toMatchObject(list({ id: clientId }));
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
        url: `${BASE_URL}/orders/${order.id}`,
        totals: { net: 33.75, vat: 6.41, gross: 40.16 },
      });
      expect(await call('report_orders_without_invoice', {})).toMatchObject(
        list({ id: order.id }),
      );
      expect(
        await call('report_orders_without_invoice', { withoutOffer: true }),
      ).toMatchObject({ data: [] });
      expect(await call('search_documents', { search: '26-12' })).toMatchObject(
        list({ id: document.id }),
      );
      expect(await call('get_document', { id: document.id })).toMatchObject({
        type: 'offer',
        positions: [{ text: 'Tires' }, { amount: '4' }],
        totals: { net: 320, vat: 60.8, gross: 380.8 },
        url: `${BASE_URL}/documents/${document.id}`,
      });
      for (const filter of [
        { type: 'invoice' },
        { orderId: order.id + 1 },
        { type: 'offer', orderId: order.id, search: '26-11' },
      ]) {
        expect(await call('search_documents', filter)).toMatchObject({
          data: [],
        });
      }
      expect(
        await call('search_documents', { type: 'offer', orderId: order.id }),
      ).toMatchObject(list({ id: document.id }));
      expect(await call('search_articles', { search: 'tire' })).toMatchObject(
        list({ id: 'T/1', amount: '4' }),
      );
      expect(await call('search_clients', { page: 2 })).toMatchObject({
        data: [],
        meta: { totalItems: 1, page: 2 },
      });
      await client.close();
    });

    describe('PDF files', () => {
      let documentId: number;

      beforeEach(async () => {
        const order = await app.prisma.order.create({
          data: {
            orderNumber: 'Auf1',
            title: 'Change tires',
            orderDate: '2026-12-01',
            status: 'in_progress',
            car: {
              create: {
                licensePlate: 'B-AM 1',
                manufacturer: 'VW',
                model: 'Golf',
              },
            },
            client: { create: { clientNumber: 'K1', lastName: 'Miller' } },
          },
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
            positions: {
              create: {
                type: 'item',
                sortOrder: 0,
                pricePerUnit: 80,
                amount: 4,
              },
            },
          },
        });
        documentId = document.id;
      });

      async function getLink() {
        const client = await connectClient();
        const link = parse(
          await client.callTool({
            name: 'get_document_pdf',
            arguments: { id: documentId },
          }),
        );
        await client.close();
        return link as { filename: string; downloadUrl: string };
      }

      it('are downloaded with a link that needs no login', async () => {
        const link = await getLink();
        expect(link).toMatchObject({
          filename: '26-12-001-K.pdf',
          validMinutes: 60,
        });
        expect(link.downloadUrl).toContain(
          `${BASE_URL}/api/mcp/document-pdf?token=`,
        );

        const response = await fetch(link.downloadUrl);

        expect(response.status).toBe(200);
        expect(response.headers.get('content-type')).toBe('application/pdf');
        expect(response.headers.get('cache-control')).toBe('no-store');
        expect(response.headers.get('content-disposition')).toBe(
          'attachment; filename="26-12-001-K.pdf"',
        );
        expect((await response.text()).slice(0, 5)).toBe('%PDF-');
      });

      it('are refused once the link has expired', async () => {
        const { downloadUrl } = await getLink();
        const now = Date.now();
        const setClock = (minutes: number) =>
          vi.useFakeTimers({ toFake: ['Date'], now: now + minutes * 60_000 });

        setClock(59);
        expect((await fetch(downloadUrl)).status).toBe(200);
        setClock(61);
        const response = await fetch(downloadUrl);

        expect(response.status).toBe(404);
        expect(await response.text()).toContain('nicht mehr gültig');
      });

      it('are refused once the assistant is disconnected', async () => {
        const { downloadUrl } = await getLink();
        await app.prisma.oAuthGrant.deleteMany();

        expect((await fetch(downloadUrl)).status).toBe(404);
      });

      it('are refused with a changed link or another token', async () => {
        const { downloadUrl } = await getLink();
        const [header, content, signature] = new URL(downloadUrl).searchParams
          .get('token')!
          .split('.');
        const changed = Buffer.from(
          JSON.stringify({
            ...(JSON.parse(
              Buffer.from(content, 'base64url').toString(),
            ) as object),
            documentId: documentId + 1,
          }),
        ).toString('base64url');
        const { tokens } = await connect();

        for (const query of [
          '',
          '?token=',
          '?token=a&token=b',
          `?token=${header}.${changed}.${signature}`,
          `?token=${tokens.access_token}`,
        ]) {
          const response = await fetch(
            `${BASE_URL}/api/mcp/document-pdf${query}`,
          );
          expect(response.status, query).toBe(404);
        }
      });

      it('are no access to MCP', async () => {
        const { downloadUrl } = await getLink();

        await listTools(
          new URL(downloadUrl).searchParams.get('token')!,
        ).expectStatus(401);
      });
    });

    it('finds clients, cars and articles in spite of misheard names', async () => {
      const [schmidt, schmitt, kruschinski] = await Promise.all(
        [
          { firstName: 'Anna', lastName: 'Schmidt' },
          { firstName: 'Karl', lastName: 'Schmitt' },
          { firstName: 'Eugen', lastName: 'Kruschinski' },
        ].map((data) => app.prisma.client.create({ data })),
      );
      const car = await app.prisma.car.create({
        data: {
          licensePlate: 'B AM10',
          manufacturer: 'VW',
          model: 'Golf',
          clientId: kruschinski.id,
        },
      });
      await app.prisma.article.create({
        data: { id: 'W1', description: 'Oelablassschraube', price: 3 },
      });
      const client = await connectClient();
      const search = async (name: string, args: Record<string, unknown>) => {
        const { data, similar } = parse(
          await client.callTool({ name, arguments: args }),
        ) as { data: { id: unknown }[]; similar?: { id: unknown }[] };
        return [data.map(({ id }) => id), similar?.map(({ id }) => id)];
      };

      const cases: [string, Record<string, unknown>, unknown[]][] = [
        // also beside those that are found
        ['search_clients', { search: 'Schmidt' }, [[schmidt.id], [schmitt.id]]],
        ['search_clients', { search: 'Крушинский' }, [[], [kruschinski.id]]],
        ['search_clients', { search: 'Fischer' }, [[], undefined]],
        ['search_cars', { search: 'B-AM 10' }, [[], [car.id]]],
        ['search_cars', { search: 'BAM 18' }, [[], [car.id]]],
        ['search_cars', { search: 'Golf Krushinski' }, [[], [car.id]]],
        [
          'search_cars',
          { search: 'B-AM 10', clientId: schmidt.id },
          [[], undefined],
        ],
        ['search_articles', { search: 'Ölablassschraube' }, [[], ['W1']]],
      ];
      for (const [name, args, expected] of cases) {
        expect(await search(name, args), JSON.stringify(args)).toEqual(
          expected,
        );
      }
      await client.close();
    });

    it('finds orders and documents in spite of misheard license plates and names', async () => {
      const [owner, other] = await Promise.all(
        [
          { firstName: 'Eugen', lastName: 'Kruschinski' },
          { firstName: 'Anna', lastName: 'Fischer' },
        ].map((data) => app.prisma.client.create({ data })),
      );
      const addOrder = async (
        clientId: number,
        licensePlate: string,
        type: string,
      ) => {
        const car = await app.prisma.car.create({
          data: { licensePlate, manufacturer: 'VW', model: 'Golf', clientId },
        });
        const order = await app.prisma.order.create({
          data: {
            title: 'Service',
            orderDate: '2026-12-01',
            status: 'in_progress',
            carId: car.id,
            clientId,
          },
        });
        const document = await app.prisma.document.create({
          data: {
            type,
            documentDate: '2026-12-01',
            orderId: order.id,
            carLicensePlate: licensePlate,
            carManufacturer: 'VW',
            carModel: 'Golf',
          },
        });
        return { orderId: order.id, documentId: document.id };
      };
      const open = await addOrder(owner.id, 'B AM10', 'offer');
      const invoiced = await addOrder(other.id, 'HH XY77', 'invoice');
      const client = await connectClient();
      const search = async (name: string, args: Record<string, unknown>) => {
        const { data, similar } = parse(
          await client.callTool({ name, arguments: args }),
        ) as { data: { id: unknown }[]; similar?: { id: unknown }[] };
        return [data.map(({ id }) => id), similar?.map(({ id }) => id)];
      };

      const report = 'report_orders_without_invoice';
      const cases: [string, Record<string, unknown>, unknown[]][] = [
        [report, { search: 'B-AM 10' }, [[open.orderId], undefined]],
        [report, { search: 'B AN10' }, [[], [open.orderId]]],
        [report, { search: 'Krushinski' }, [[], [open.orderId]]],
        // the filters also hold for similar records
        [report, { search: 'Krushinski', withoutOffer: true }, [[], undefined]],
        [report, { search: 'HH XY78' }, [[], undefined]],
        [report, { search: 'Weber' }, [[], undefined]],
        ['search_orders', { search: 'B-AM 10' }, [[open.orderId], undefined]],
        ['search_orders', { search: 'HH XZ77' }, [[], [invoiced.orderId]]],
        [
          'search_orders',
          { search: 'Krushinski', clientId: other.id },
          [[], undefined],
        ],
        [
          'search_documents',
          { search: 'HH-XY 77' },
          [[invoiced.documentId], undefined],
        ],
        ['search_documents', { search: 'BAM 18' }, [[], [open.documentId]]],
        [
          'search_documents',
          { search: 'Krushinski', type: 'invoice' },
          [[], undefined],
        ],
      ];
      for (const [name, args, expected] of cases) {
        expect(
          await search(name, args),
          `${name} ${JSON.stringify(args)}`,
        ).toEqual(expected);
      }
      await client.close();
    });

    it('finds what the shop charged for before', async () => {
      const owner = await app.prisma.client.create({ data: {} });
      const [bmw, golf] = await Promise.all(
        [
          { licensePlate: 'B 1', manufacturer: 'BMW', model: '320d' },
          { licensePlate: 'B 2', manufacturer: 'VW', model: 'Golf' },
        ].map((data) => app.prisma.car.create({ data })),
      );
      await app.prisma.article.create({
        data: { id: 'OIL', description: 'Motoröl 5W30', price: '15.85' },
      });
      const addOrder = (
        orderDate: string,
        carId: number,
        positions: {
          articleId?: string;
          description: string;
          pricePerUnit: string;
        }[],
        status = 'in_progress',
      ) =>
        app.prisma.order.create({
          data: {
            title: 'Service',
            orderDate,
            status,
            carId,
            clientId: owner.id,
            positions: {
              create: positions.map((position, sortOrder) => ({
                type: 'item',
                sortOrder,
                amount: '4.5',
                discount: 20,
                ...position,
              })),
            },
          },
        });
      const filter = { articleId: '355', description: 'Ölfilter für BMW' };
      const oil = { articleId: 'OIL', description: 'Motoröl 5W30' };
      await addOrder('2026-12-01', bmw.id, [{ ...filter, pricePerUnit: '22' }]);
      await addOrder('2026-06-01', bmw.id, [
        { ...filter, description: 'Ölfilter für BMW ', pricePerUnit: '19' },
        { ...oil, pricePerUnit: '12.90' },
      ]);
      await addOrder('2026-07-01', golf.id, [
        { description: 'Ölfilter', pricePerUnit: '9' },
      ]);
      await addOrder(
        '2026-12-02',
        bmw.id,
        [{ ...filter, pricePerUnit: '99' }],
        'cancelled',
      );
      const client = await connectClient();
      const call = async (args: Record<string, unknown>) =>
        parse(
          await client.callTool({
            name: 'search_earlier_positions',
            arguments: args,
          }),
        );

      expect(
        await call({ searches: ['Oelfilter BMW', '5W-30', 'Auspuff'] }),
      ).toEqual([
        {
          search: 'Oelfilter BMW',
          positions: [
            {
              articleId: '355',
              description: 'Ölfilter für BMW',
              pricePerUnit: '22', // of the latest order that is not cancelled
              amount: '4.5',
              discount: '20',
              orderDate: '2026-12-01',
              car: 'BMW 320d',
              timesUsed: 2,
              articlePrice: null,
            },
            expect.objectContaining({ articleId: null, car: 'VW Golf' }),
          ],
        },
        {
          search: '5W-30',
          positions: [
            expect.objectContaining({
              pricePerUnit: '12.9',
              articlePrice: '15.85',
            }),
          ],
        },
        { search: 'Auspuff', positions: [] },
      ]);
      expect(
        await call({ searches: ['Ölfilter'], carId: golf.id }),
      ).toMatchObject([{ positions: [{ car: 'VW Golf' }] }]);
      expect(
        await call({ searches: ['Ölfilter'], clientId: owner.id + 1 }),
      ).toEqual([{ search: 'Ölfilter', positions: [] }]);
      expect(await call({ searches: ['Ölfilter'], limit: 1 })).toMatchObject([
        { positions: [{ articleId: '355' }] },
      ]);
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

      const tooLong = await client.callTool({
        name: 'search_clients',
        arguments: { search: 'x'.repeat(60_000) },
      });
      expect(tooLong.isError).toBe(true);
      expect(parse(tooLong)).toContain('search');
      await client.close();
    });

    describe('Logs', () => {
      const logFilePath = () => app.env('LOG_FILE_PATH');
      const removeLogs = () =>
        Promise.all(
          ['', '.1', '.errors'].map((suffix) =>
            rm(`${logFilePath()}${suffix}`, { force: true }),
          ),
        );
      beforeEach(removeLogs);
      afterEach(removeLogs);

      async function readLogs(args: Record<string, unknown>) {
        const client = await connectClient({ asAdministration: true });
        const result = await client.callTool({
          name: 'read_logs',
          arguments: args,
        });
        await client.close();
        return parse(result);
      }

      it('are only offered to the administration, as a tool that reads', async () => {
        const administration = await connectClient({ asAdministration: true });
        const { tools } = await administration.listTools();
        expect(tools.find(({ name }) => name === 'read_logs')).toMatchObject({
          annotations: { readOnlyHint: true, destructiveHint: false },
        });
        await administration.close();

        const workshop = await connectClient({ allowWrite: true });
        await expect(
          workshop.callTool({ name: 'read_logs', arguments: {} }),
        ).rejects.toThrow('read_logs');
        await workshop.close();
      });

      it('return the filtered lines and explain a wrong regular expression', async () => {
        const [request, failure, trace] = [
          '[Nest] 1  - LOG [HTTP] GET /api/orders',
          '[Nest] 1  - ERROR [ExceptionsHandler] boom',
          '    at someFunction (file.js:1:1)',
        ];
        await writeFile(logFilePath(), `${request}\n${failure}\n${trace}\n`);

        expect(await readLogs({})).toEqual({
          totalCount: 3,
          lines: [request, failure, trace],
        });
        expect(await readLogs({ level: 'error' })).toEqual({
          totalCount: 1,
          lines: [failure],
        });
        expect(
          await readLogs({ grep: 'BOOM', ignoreCase: true, context: 1 }),
        ).toMatchObject({ totalCount: 3 });
        expect(await readLogs({ exclude: 'HTTP', tail: 1 })).toEqual({
          totalCount: 2,
          lines: [trace],
        });
        expect(await readLogs({ grep: '(' })).toContain(
          "Invalid regular expression in 'grep'",
        );
      });

      it('return only the last 100 lines by default', async () => {
        await writeFile(
          logFilePath(),
          Array.from({ length: 150 }, (_, index) => `line ${index}\n`).join(''),
        );

        const { totalCount, lines } = (await readLogs({})) as {
          totalCount: number;
          lines: string[];
        };
        expect(totalCount).toBe(150);
        expect(lines).toHaveLength(100);
        expect(lines.at(-1)).toBe('line 149');
      });
    });

    describe('SQL queries', () => {
      it('are only offered to the administration, as a tool that reads', async () => {
        const administration = await connectClient({ asAdministration: true });
        const { tools } = await administration.listTools();
        expect(
          tools.find(({ name }) => name === 'query_database'),
        ).toMatchObject({
          annotations: { readOnlyHint: true, destructiveHint: false },
          // assistants learn this only from the description
          description: expect.stringContaining('never for the daily work'),
        });
        await administration.close();

        const workshop = await connectClient({ allowWrite: true });
        await expect(
          workshop.callTool({
            name: 'query_database',
            arguments: { sql: 'SELECT 1' },
          }),
        ).rejects.toThrow('query_database');
        await workshop.close();
      });

      it('return the columns and rows of a statement', async () => {
        await app.prisma.client.create({ data: { lastName: 'Lovelace' } });
        const client = await connectClient({ asAdministration: true });

        const result = await client.callTool({
          name: 'query_database',
          arguments: { sql: 'SELECT lastName, 1 AS one FROM Client' },
        });

        expect(parse(result)).toEqual({
          columns: ['lastName', 'one'],
          rows: [['Lovelace', 1]],
          truncated: false,
        });
        await client.close();
      });

      it('cannot change data, also with write access, and explain what is wrong', async () => {
        await app.prisma.client.create({ data: { lastName: 'Unchanged' } });
        const client = await connectClient({
          allowWrite: true,
          asAdministration: true,
        });

        for (const [sql, message] of [
          ["UPDATE Client SET lastName = 'changed'", /that return rows/],
          ['DELETE FROM Client RETURNING id', /readonly/],
          ['SELECT 1; SELECT 2', /more than one statement/],
          ['SELEKT 1', /syntax error/],
        ] as const) {
          const result = await client.callTool({
            name: 'query_database',
            arguments: { sql },
          });
          expect(result.isError, sql).toBe(true);
          expect(parse(result), sql).toMatch(message);
        }

        const clients = await app.prisma.client.findMany();
        expect(clients.map(({ lastName }) => lastName)).toEqual(['Unchanged']);
        await client.close();
      });
    });

    describe('tools that change data', () => {
      const connectWriter = () => connectClient({ allowWrite: true });

      it('do not exist for a user who may not change data, whatever they allowed', async () => {
        const auth = app.get(AuthService);
        const user = auth.findUser(app.env('USERNAME'))!;
        vi.spyOn(auth, 'findUser').mockReturnValue({
          ...user,
          permissions: [PERMISSION.DATA_DELETE],
        });
        const client = await connectWriter();

        const { tools } = await client.listTools();
        expect(tools.length).toBeGreaterThan(0);
        expect(
          tools.filter(({ annotations }) => !annotations?.readOnlyHint),
        ).toEqual([]);
        await client.close();
      });

      async function createOrder() {
        const { id: clientId } = await app.prisma.client.create({
          data: { lastName: 'Miller', email: 'ada@example.com' },
        });
        const { id: carId } = await app.prisma.car.create({
          data: { licensePlate: 'B-AM 1', manufacturer: 'VW', model: 'Golf' },
        });
        const { id, positions } = await app.prisma.order.create({
          data: {
            title: 'Change tires',
            orderDate: '2026-12-01',
            status: 'in_progress',
            kmStand: 1000,
            carId,
            clientId,
            positions: { create: { type: 'heading', sortOrder: 0, text: 'A' } },
          },
          include: { positions: true },
        });
        return { id, carId, clientId, positionId: positions[0].id };
      }

      it('are only offered if the user allowed changes', async () => {
        const client = await connectWriter();
        const { tools } = await client.listTools();

        const writeTools = tools.filter(
          (tool) => !tool.annotations?.readOnlyHint,
        );
        expect(
          writeTools.map(({ name, annotations }) => [
            name,
            annotations?.destructiveHint,
            annotations?.idempotentHint,
          ]),
        ).toEqual([
          ['create_client', false, false],
          ['update_client', true, true],
          ['create_car', false, false],
          ['update_car', true, true],
          ['create_order', false, false],
          ['update_order', true, true],
          ['create_article', false, false],
          ['update_article', true, true],
          ['create_offer', false, false],
          // no change of stored data, but a legal document
          ['create_invoice', true, false],
          ['delete_created_record', true, true],
        ]);
        expect(tools).toHaveLength(12 + writeTools.length);
        await client.close();
      });

      it('cannot be called with read access', async () => {
        const client = await connectClient();
        await expect(
          client.callTool({
            name: 'create_client',
            arguments: { lastName: 'Miller', email: 'ada@example.com' },
          }),
        ).rejects.toThrow('create_client');
        expect(await app.prisma.client.count()).toBe(0);
        await client.close();
      });

      it('create and change the data of the shop', async () => {
        const client = await connectWriter();
        const call = async (name: string, args: Record<string, unknown>) => {
          const result = await client.callTool({ name, arguments: args });
          const value = parse(result);
          expect(result.isError, `${name}: ${String(value)}`).toBeFalsy();
          return value as { id: number; positions?: { id: number }[] };
        };

        const owner = await call('create_client', {
          firstName: 'Ada',
          lastName: 'Miller',
          email: 'ada@example.com',
          comment: 'Calls back',
        });
        expect(
          await call('update_client', {
            id: owner.id,
            city: 'Berlin',
            comment: null,
          }),
        ).toMatchObject({
          clientNumber: `K${owner.id}`,
          lastName: 'Miller',
          city: 'Berlin',
          comment: null,
        });

        const car = await call('create_car', {
          licensePlate: 'B-AM 1',
          manufacturer: 'VW',
          model: 'Golf',
          clientId: owner.id,
        });
        expect(
          await call('update_car', { id: car.id, tires: '195/60 R16 93H' }),
        ).toMatchObject({ model: 'Golf', tires: '195/60 R16 93H' });

        await call('create_article', {
          id: 'T/1',
          description: 'Winter tire',
          price: '80',
          amount: '10',
        });
        expect(
          await call('update_article', { id: 'T/1', price: '85.50' }),
        ).toMatchObject({ price: '85.5', amount: '10' });

        const tires = {
          type: 'item',
          articleId: 'T/1',
          description: 'Winter tire',
          pricePerUnit: '85.50',
          amount: '4',
        };
        const order = await call('create_order', {
          title: 'Change tires',
          orderDate: '2026-12-01',
          carId: car.id,
          clientId: owner.id,
          positions: [{ type: 'heading', text: 'Tires' }, tires],
        });
        const stock = async () =>
          (
            await app.prisma.article.findUniqueOrThrow({ where: { id: 'T/1' } })
          ).amount?.toNumber();
        expect(await stock()).toBe(6);
        expect(
          await call('update_order', { id: order.id, title: 'New tires' }),
        ).toMatchObject({
          title: 'New tires',
          positions: [
            { type: 'heading', sortOrder: 0 },
            { type: 'item', sortOrder: 1 },
          ],
        });
        const [heading, item] = order.positions!;
        await call('update_order', {
          id: order.id,
          positions: [{ id: item.id, amount: '2' }],
          removedPositionIds: [heading.id],
        });
        expect(await stock()).toBe(8);

        expect(
          await call('create_offer', {
            orderId: order.id,
            documentDate: '2026-11-30',
          }),
        ).toMatchObject({
          type: 'offer',
          documentNumber: '26-11-001-K',
          positions: [{ description: 'Winter tire', amount: '2' }],
        });
        expect(
          await call('create_invoice', { orderId: order.id }),
        ).toMatchObject({
          type: 'invoice',
          totals: { net: 171, vat: 32.49, gross: 203.49 },
          documentNumber: '26-12-001',
          documentDate: '2026-12-01', // the date of the order
          clientLastName: 'Miller',
          positions: [{ amount: '2' }],
        });
        await client.close();
      });

      it('create a possible duplicate only if the user confirmed it', async () => {
        const warn = vi.spyOn(Logger.prototype, 'warn');
        const client = await connectWriter();
        const call = async (name: string, args: Record<string, unknown>) => {
          const result = await client.callTool({ name, arguments: args });
          return { isError: !!result.isError, value: parse(result) };
        };
        const create = async (name: string, args: Record<string, unknown>) => {
          const { isError, value } = await call(name, args);
          expect(isError, `${name}: ${String(value)}`).toBe(false);
          return (value as { id: number }).id;
        };
        const owner = {
          firstName: 'Eugen',
          lastName: 'Kruschinski',
          phoneNumber: '0151 / 234567',
        };
        const clientId = await create('create_client', owner);
        const car = {
          licensePlate: 'B-AM 1',
          manufacturer: 'VW',
          model: 'Golf',
          clientId,
        };
        const carId = await create('create_car', car);
        const order = { title: 'Service', orderDate: '2026-12-01', carId };
        const orderId = await create('create_order', { ...order, clientId });

        const refused: [string, Record<string, unknown>, number][] = [
          [
            'create_client',
            {
              firstName: 'eugen',
              lastName: 'KRUSCHINSKI',
              email: 'e@example.com',
            },
            clientId,
          ],
          // a misheard name
          [
            'create_client',
            { lastName: 'Krushinsky', landline: '+49 151 234567' },
            clientId,
          ],
          ['create_car', { ...car, licensePlate: 'B AM1' }, carId],
          ['create_order', { ...order, clientId }, orderId],
        ];
        for (const [name, args, existingId] of refused) {
          const { isError, value } = await call(name, args);
          expect(isError, name).toBe(true);
          expect(value).toContain('Not saved, as this may be a duplicate');
          expect(value).toContain(`[{"id":${existingId},`);
          await create(name, { ...args, confirmedNew: true });
        }
        expect(warn.mock.calls.flat().join()).toContain('may be a duplicate');
        expect(warn.mock.calls.flat().join()).not.toContain('Kruschinski');

        // nothing in common that identifies them
        await create('create_client', {
          firstName: 'Anna',
          lastName: 'Kruschinski',
          phoneNumber: '0151 999999',
        });
        await create('create_car', { ...car, licensePlate: 'B-AM 2' });
        await create('create_order', {
          ...order,
          clientId,
          orderDate: '2026-12-02',
        });
        await client.close();
      });

      it('create only one order when a call is repeated at the same time', async () => {
        const { carId, clientId } = await createOrder();
        const client = await connectWriter();
        const results = await Promise.all(
          [0, 1, 2].map(() =>
            client.callTool({
              name: 'create_order',
              arguments: {
                title: 'Service',
                orderDate: '2026-12-05',
                carId,
                clientId,
              },
            }),
          ),
        );
        expect(results.filter(({ isError }) => isError)).toHaveLength(2);
        expect(await app.prisma.order.count()).toBe(2);
        await client.close();
      });

      it('guide only the workshop through an invoice', async () => {
        const workshop = await connectWriter();
        const readOnly = await connectClient();
        const administration = await connectClient({
          allowWrite: true,
          asAdministration: true,
        });

        const guide = 'Guide the user through these steps';
        expect(workshop.getInstructions()).toContain(guide);
        expect(readOnly.getInstructions()).not.toContain(guide);
        expect(administration.getInstructions()).not.toContain(guide);

        const steps = 'To write an invoice';
        expect(workshop.getInstructions()).toContain(steps);
        expect(readOnly.getInstructions()).not.toContain(steps);
        expect(administration.getInstructions()).toContain(steps);
        await workshop.close();
        await readOnly.close();
        await administration.close();
      });

      it('start an order with missing information and finish it later', async () => {
        const { carId, clientId } = await createOrder();
        const client = await connectWriter();
        const call = (name: string, args: Record<string, unknown>) =>
          client.callTool({ name, arguments: args });

        const created = await call('create_order', {
          title: 'Service / Miller',
          carId,
          clientId,
          positions: [{ type: 'item', description: 'Oil filter' }],
          confirmedNew: true,
        });
        expect(created.isError, String(parse(created))).toBeFalsy();
        const order = parse(created) as {
          id: number;
          positions: { id: number }[];
        };

        const tooEarly = await call('create_invoice', { orderId: order.id });
        expect(tooEarly.isError).toBe(true);
        expect(await app.prisma.document.count()).toBe(0);

        const completed = await call('update_order', {
          id: order.id,
          positions: [
            { id: order.positions[0].id, pricePerUnit: '12.50', amount: '1' },
          ],
        });
        expect(completed.isError, String(parse(completed))).toBeFalsy();
        const invoice = await call('create_invoice', { orderId: order.id });
        expect(invoice.isError, String(parse(invoice))).toBeFalsy();
        await client.close();
      });

      it('create only one invoice for an order', async () => {
        const { id: orderId } = await createOrder();
        await app.prisma.orderPosition.create({
          data: {
            orderId,
            type: 'item',
            sortOrder: 1,
            description: 'Tires',
            pricePerUnit: 80,
            amount: 4,
          },
        });
        const client = await connectWriter();
        const createInvoice = () =>
          client.callTool({ name: 'create_invoice', arguments: { orderId } });

        expect((await createInvoice()).isError).toBeFalsy();
        const repeated = await createInvoice();

        expect(repeated.isError).toBe(true);
        expect(parse(repeated)).toContain('already has the invoice 26-12-001');
        expect(await app.prisma.document.count()).toBe(1);
        await client.close();
      });

      it('replace a wrong invoice after the user deleted it', async () => {
        const { id: orderId, positionId } = await createOrder();
        const tires = {
          type: 'item',
          description: 'Tires',
          pricePerUnit: 80,
          amount: 4,
        };
        const { id: tiresId } = await app.prisma.orderPosition.create({
          data: { ...tires, orderId, sortOrder: 1 },
        });
        const client = await connectWriter();
        const createInvoice = async () =>
          parse(
            await client.callTool({
              name: 'create_invoice',
              arguments: { orderId },
            }),
          ) as { id: number; documentNumber: string };
        const wrong = await createInvoice();

        const corrected = await client.callTool({
          name: 'update_order',
          arguments: {
            id: orderId,
            positions: [{ id: positionId }, { id: tiresId, amount: '2' }],
          },
        });
        expect(corrected.isError).toBeFalsy();
        await app
          .asUser()
          .delete(`/api/documents/${wrong.id}`)
          .expectStatus(200);

        expect(await createInvoice()).toMatchObject({
          documentNumber: wrong.documentNumber,
          totals: { net: 160 },
        });
        await client.close();
      });

      it('create only one invoice when the calls come at the same time', async () => {
        const { id: orderId } = await createOrder();
        await app.prisma.orderPosition.create({
          data: {
            orderId,
            type: 'item',
            sortOrder: 1,
            description: 'Tires',
            pricePerUnit: 80,
            amount: 4,
          },
        });
        const { tokens } = await connect({ allowWrite: true });
        const calls = [0, 1, 2].map((id) => ({
          jsonrpc: '2.0',
          id,
          method: 'tools/call',
          params: { name: 'create_invoice', arguments: { orderId } },
        }));

        const answer: string = await pactum
          .spec()
          .post('/api/mcp')
          .withHeaders({
            Authorization: `Bearer ${tokens.access_token}`,
            Accept: 'application/json, text/event-stream',
          })
          .withBody(calls)
          .expectStatus(200)
          .returns(({ res }) => JSON.stringify(res.body));

        expect(answer.match(/already has the invoice/g)).toHaveLength(2);
        expect(await app.prisma.document.count()).toBe(1);
      });

      it('lose no position of an order by mistake', async () => {
        const { id, positionId } = await createOrder();
        const item = await app.prisma.orderPosition.create({
          data: {
            orderId: id,
            type: 'item',
            sortOrder: 1,
            description: 'Tires',
            pricePerUnit: '80.50',
            amount: 4,
          },
        });
        const client = await connectWriter();
        const update = async (changes: Record<string, unknown>) => {
          const result = await client.callTool({
            name: 'update_order',
            arguments: { id, ...changes },
          });
          return parse(result);
        };
        const refused: [Record<string, unknown>, string][] = [
          [{ positions: [] }, `ids ${positionId}, ${item.id} are missing`],
          [{ positions: [{ id: item.id }] }, `ids ${positionId} are missing`],
          [
            { positions: [{ id: positionId }, { id: item.id }, { id: 999 }] },
            'no positions with the ids 999',
          ],
          [
            {
              positions: [{ id: positionId }, { id: item.id }],
              removedPositionIds: [item.id],
            },
            'only be sent or removed once',
          ],
        ];
        for (const [changes, message] of refused) {
          expect(await update(changes)).toContain(message);
        }
        const stored = await app.prisma.orderPosition.findMany();
        expect(stored.map((position) => position.id)).toEqual([
          positionId,
          item.id,
        ]);

        // moved, changed and added, with the fields that were left out unchanged
        const changed = (await update({
          positions: [
            { id: item.id, amount: '2' },
            { id: positionId },
            { type: 'heading', text: 'New' },
          ],
        })) as { positions: { id: number }[] };
        expect(changed.positions).toMatchObject([
          { description: 'Tires', pricePerUnit: '80.5', amount: '2' },
          { type: 'heading', text: 'A' },
          { type: 'heading', text: 'New' },
        ]);
        expect(
          await update({ removedPositionIds: [changed.positions[1].id] }),
        ).toMatchObject({
          positions: [{ description: 'Tires' }, { text: 'New' }],
        });
        await client.close();
      });

      it('date a new order today and return its totals and address', async () => {
        const { carId, clientId } = await createOrder();
        const client = await connectWriter();
        vi.useFakeTimers({
          now: new Date(2026, 11, 30, 0, 30),
          toFake: ['Date'],
        });

        const order = parse(
          await client.callTool({
            name: 'create_order',
            arguments: {
              title: 'Repair / Miller',
              carId,
              clientId,
              positions: [
                {
                  type: 'item',
                  description: 'Work',
                  pricePerUnit: '8.40',
                  amount: '6',
                },
              ],
            },
          }),
        ) as { id: number };

        expect(order).toMatchObject({
          orderDate: '2026-12-30',
          totals: { net: 50.4, vat: 9.58, gross: 59.98 },
          url: `${BASE_URL}/orders/${order.id}`,
        });
        vi.useRealTimers();
        await client.close();
      });

      it('warn about part numbers that were never used', async () => {
        await app.prisma.article.create({
          data: { id: 'T/1', description: 'Winter tire', price: 80, amount: 9 },
        });
        const { id: earlierId, carId, clientId } = await createOrder();
        await app.prisma.orderPosition.create({
          data: {
            orderId: earlierId,
            type: 'item',
            sortOrder: 1,
            articleId: 'USED',
          },
        });
        const client = await connectWriter();
        const call = async (name: string, args: Record<string, unknown>) =>
          parse(await client.callTool({ name, arguments: args })) as {
            id: number;
            warning?: string;
          };
        const tire = { type: 'item', description: 'Tire', amount: '1' };

        const order = await call('create_order', {
          title: 'Tires',
          orderDate: '2026-12-02',
          carId,
          clientId,
          positions: [
            { ...tire, articleId: 'T/1' },
            { ...tire, articleId: 'T-1' },
            { ...tire, articleId: 'USED' },
          ],
        });
        expect(order.id).toBeGreaterThan(0);
        expect(order.warning).toContain('["T-1"]');
        // known since the order was created
        const updated = await call('update_order', {
          id: order.id,
          title: 'B',
        });
        expect(updated).toMatchObject({ title: 'B' });
        expect(updated.warning).toBeUndefined();
        await client.close();
      });

      it('check the values like the API and explain what is wrong', async () => {
        const { id, carId, clientId, positionId } = await createOrder();
        await app.prisma.article.create({
          data: { id: 'T/1', description: 'Winter tire', price: 80 },
        });
        const client = await connectWriter();
        const newOrder = { title: 'Tires', orderDate: '2026-12-01', clientId };
        const cases: [string, Record<string, unknown>, string][] = [
          ['create_client', { lastName: 'Miller' }, 'email, landline'],
          [
            'create_client',
            { lastName: 'M', email: 'none' },
            'must be an email',
          ],
          ['create_client', { lastName: 'M', phone: '1' }, 'phone'],
          ['update_client', { id: clientId, email: null }, 'email, landline'],
          ['update_car', { id: carId, tires: 'wide' }, 'Invalid tire format'],
          ['update_car', { id: carId, inspectionDate: '0026-01-01' }, '1900'],
          ['update_car', { id: carId, clientId: 999_999 }, 'does not exist'],
          ['update_car', { id: 999_999, color: 'red' }, 'Record not found'],
          ['create_order', { ...newOrder, carId: 999_999 }, 'does not exist'],
          [
            'update_order',
            {
              id,
              positions: [
                { id: positionId },
                { type: 'item', description: 'Tires', discount: '200' },
              ],
            },
            'from 0 to 100',
          ],
          ...(
            [
              [{ type: 'heading' }, 'a heading needs a text'],
              [{ type: 'heading', text: ' ' }, 'a heading needs a text'],
              [
                { type: 'heading', text: 'A', pricePerUnit: '5' },
                'a heading cannot have pricePerUnit',
              ],
              [
                { type: 'item', text: 'Tires', amount: '1' },
                'an item has a description instead',
              ],
              [
                { type: 'item', articleId: 'T/1' },
                'positions.1: an item needs a description',
              ],
            ] as const
          ).flatMap(([position, message]): typeof cases => [
            [
              'create_order',
              {
                ...newOrder,
                carId,
                positions: [{ type: 'heading', text: 'A' }, position],
              },
              `positions.1: ${message.replace('positions.1: ', '')}`,
            ],
            [
              'update_order',
              { id, positions: [{ id: positionId }, position] },
              message,
            ],
          ]),
          [
            'update_order',
            { id, positions: [{ id: positionId, text: null }] },
            'a heading needs a text',
          ],
          [
            'update_order',
            { id, positions: [{ id: positionId }, { text: 'B' }] },
            'a new position needs a type',
          ],
          // the read tools
          ['search_orders', { licensePlate: 'B-AM 1' }, 'licensePlate'],
          ['search_clients', { query: 'Miller' }, 'query'],
          [
            'create_article',
            { id: 'T/1', description: 'Tire', price: '1' },
            'already exists',
          ],
          ['update_article', { id: 'T/1', price: '1,50' }, 'number string'],
          ['create_offer', { orderId: 999_999 }, 'not found'],
          ['create_offer', { orderId: id, type: 'invoice' }, 'type'],
          ['create_invoice', { orderId: 999_999 }, 'not found'],
          ['create_invoice', { orderId: id }, 'at least one line item'],
        ];
        for (const [name, args, message] of cases) {
          const result = await client.callTool({ name, arguments: args });
          const label = `${name} ${JSON.stringify(args)}`;
          expect(result.isError, label).toBe(true);
          expect(parse(result), label).toContain(message);
        }

        expect(await app.prisma.client.count()).toBe(1);
        expect(await app.prisma.document.count()).toBe(0);
        expect(
          await app.prisma.order.findMany({ include: { positions: true } }),
        ).toMatchObject([{ id, positions: [{ text: 'A' }] }]);
        await client.close();
      });

      describe('delete what the assistant created', () => {
        type Created = { id: number | string; deletionKey: string };

        async function connectCaller() {
          const client = await connectWriter();
          const call = async (name: string, args: Record<string, unknown>) =>
            parse(await client.callTool({ name, arguments: args }));
          const create = async (name: string, args: Record<string, unknown>) =>
            (await call(name, args)) as Created;
          const remove = (record: string, { id, deletionKey }: Created) =>
            call('delete_created_record', { record, id, deletionKey });
          const createClient = () =>
            create('create_client', {
              lastName: 'Miller',
              email: 'ada@example.com',
            });
          return { client, call, create, remove, createClient };
        }

        it('of every kind, but nothing that others use', async () => {
          const { client, create, remove, createClient } =
            await connectCaller();
          const owner = await createClient();
          const car = await create('create_car', {
            licensePlate: 'B-AM 1',
            manufacturer: 'VW',
            model: 'Golf',
            clientId: owner.id,
          });
          const article = await create('create_article', {
            id: 'T/1',
            description: 'Winter tire',
            price: '80',
            amount: '10',
          });
          const order = await create('create_order', {
            title: 'Change tires',
            carId: car.id,
            clientId: owner.id,
            positions: [
              {
                type: 'item',
                articleId: 'T/1',
                description: 'Winter tire',
                pricePerUnit: '80',
                amount: '4',
              },
            ],
          });
          const offer = await create('create_offer', { orderId: order.id });
          const invoice = await create('create_invoice', { orderId: order.id });

          expect(await remove('client', owner)).toContain('cars: 1, orders: 1');
          expect(await remove('car', car)).toContain('orders: 1');
          expect(await remove('article', article)).toContain(
            'positions of orders: 1',
          );
          expect(await remove('order', order)).toContain(
            'invoices and offers: 2',
          );
          expect(await app.prisma.car.findFirst()).toMatchObject({
            clientId: owner.id,
          });

          for (const [record, created] of Object.entries({
            invoice,
            offer,
            order,
          })) {
            expect(await remove(record, created)).toEqual({
              deleted: { record, id: created.id },
            });
          }
          // the articles of the order are back in stock
          expect(
            (await app.prisma.article.findFirstOrThrow()).amount?.toNumber(),
          ).toBe(10);
          for (const [record, created] of Object.entries({
            article,
            car,
            client: owner,
          })) {
            expect(await remove(record, created)).toEqual({
              deleted: { record, id: created.id },
            });
          }

          expect(await app.prisma.document.count()).toBe(0);
          expect(await app.prisma.order.count()).toBe(0);
          expect(await app.prisma.article.count()).toBe(0);
          expect(await app.prisma.car.count()).toBe(0);
          expect(await app.prisma.client.count()).toBe(0);
          expect(await remove('client', owner)).toBe('Record not found');
          await client.close();
        });

        it('only with the key of this record', async () => {
          const { client, call, create, remove, createClient } =
            await connectCaller();
          const owner = await createClient();
          const article = await create('create_article', {
            id: '1',
            description: 'Tire',
            price: '80',
          });
          const wrongKey = 'not the one of this record';

          const { deletionKey } = article;
          expect(await remove('client', { ...owner, deletionKey })).toContain(
            wrongKey,
          );
          expect(
            await remove('client', { ...owner, deletionKey: '' }),
          ).toContain(wrongKey);
          expect(await remove('car', owner)).toBe('Record not found');
          expect(await remove('client', { ...owner, id: 'K1' })).toBe(
            'Record not found',
          );

          // other tools, which every chat can use, do not return the key
          expect(await call('get_client', { id: owner.id })).not.toHaveProperty(
            'deletionKey',
          );
          expect(
            await call('update_client', { id: owner.id, city: 'Ulm' }),
          ).not.toHaveProperty('deletionKey');

          // an article gets its id from the user, so another one can have the same
          await remove('article', article);
          await app.prisma.article.create({
            data: {
              id: '1',
              description: 'Another one',
              price: 1,
              createdAt: new Date(Date.now() - 1000),
            },
          });
          expect(await remove('article', article)).toContain(wrongKey);
          expect(await app.prisma.article.count()).toBe(1);
          expect(await app.prisma.client.count()).toBe(1);
          await client.close();
        });

        it('not with the key of another assistant', async () => {
          const first = await connectCaller();
          const second = await connectCaller();
          const owner = await first.createClient();

          expect(await second.remove('client', owner)).toContain(
            'not the one of this record',
          );
          expect(await app.prisma.client.count()).toBe(1);
          await first.client.close();
          await second.client.close();
        });

        it('only for an hour', async () => {
          const { client, remove, createClient } = await connectCaller();
          const owner = await createClient();
          const { createdAt } = await app.prisma.client.findFirstOrThrow();
          // an access token expires after an hour too, which the client renews
          vi.useFakeTimers({
            toFake: ['Date'],
            now: createdAt.getTime() + 60 * 60 * 1000 + 1,
          });

          expect(await remove('client', owner)).toContain(
            'more than an hour ago',
          );
          expect(await app.prisma.client.count()).toBe(1);
          await client.close();
        });

        it('also after a change, and log it', async () => {
          const { client, call, remove, createClient } = await connectCaller();
          const owner = await createClient();
          await call('update_client', { id: owner.id, city: 'Ulm' });
          const log = vi.spyOn(Logger.prototype, 'log');

          await remove('client', owner);

          const lines = log.mock.calls.map(([line]) => String(line));
          expect(lines).toContainEqual(
            expect.stringMatching(
              new RegExp(
                `^Deleted client ${owner.id} for .* via "Test assistant"`,
              ),
            ),
          );
          expect(lines.join()).not.toContain(owner.deletionKey);
          await client.close();
        });

        it('not for a user who may not delete', async () => {
          const auth = app.get(AuthService);
          const user = auth.findUser(app.env('USERNAME'))!;
          vi.spyOn(auth, 'findUser').mockReturnValue({
            ...user,
            permissions: [PERMISSION.DATA_EDIT],
          });
          const { client, createClient } = await connectCaller();

          const { tools } = await client.listTools();
          expect(tools.map(({ name }) => name)).not.toContain(
            'delete_created_record',
          );
          expect(client.getInstructions()).toContain('You cannot delete');
          expect(await createClient()).not.toHaveProperty('deletionKey');
          await client.close();
        });
      });

      it('log what was changed, without the values', async () => {
        const client = await connectWriter();
        const log = vi.spyOn(Logger.prototype, 'log');
        const owner = parse(
          await client.callTool({
            name: 'create_client',
            arguments: { lastName: 'Miller', email: 'ada@example.com' },
          }),
        ) as { id: number };
        await client.callTool({
          name: 'create_article',
          arguments: { id: 'T\n1', description: 'Tire', price: '1' },
        });

        const { id } = await app.prisma.oAuthGrant.findFirstOrThrow();
        const caller = `${app.env('USERNAME')} via "Test assistant" (${id.slice(0, 8)})`;
        const lines = log.mock.calls.map(([line]) => String(line));
        expect(lines).toContain(
          `Saved client ${owner.id} (lastName, email) for ${caller}`,
        );
        expect(lines).toContain(
          `Saved article "T\\n1" (description, price) for ${caller}`,
        );
        expect(lines.join()).not.toContain('Miller');

        const warn = vi.spyOn(Logger.prototype, 'warn');
        await client.callTool({
          name: 'create_client',
          arguments: { lastName: 'Miller' },
        });
        expect(warn).toHaveBeenCalledExactlyOnceWith(
          expect.stringMatching(
            /^Tool create_client for .* via "Test assistant" .* rejected: .*email, landline/,
          ),
        );
        expect(String(warn.mock.calls[0][0])).not.toContain('Miller');
        await client.close();
      });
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
          `Bearer resource_metadata="${BASE_URL}/.well-known/oauth-protected-resource/api/mcp", scope="read write"`,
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
          userName: app.env('USERNAME'),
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

    it('is open to the workshop and the administration', async () => {
      const clientId = await register();
      await approve(clientId, app.asUser());
      await approve(clientId, app.asAdministration());
    });

    it.each([
      ['a decision that is no boolean', { allowWrite: 'true' }],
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

    it.each([
      [undefined, 'read'],
      [false, 'read'],
      [true, 'read write'],
    ])(
      'gives the scope the user allowed, not the requested one (%s)',
      async (allowWrite, scope) => {
        const { clientId, tokens } = await connect({ allowWrite });
        expect(tokens.scope).toBe(scope);
        await refresh(clientId, tokens.refresh_token).expectJsonLike({ scope });
        await app
          .asAdministration()
          .get('/api/oauth/connections')
          .expectJsonLike([{ canWrite: scope !== 'read' }]);
      },
    );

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

    it('disconnects the assistant when the login of the user is removed', async () => {
      const { clientId, tokens } = await connect();
      vi.spyOn(app.get(AuthService), 'findUser').mockReturnValue(undefined);

      await listTools(tokens.access_token).expectStatus(401);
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
          `${user} connected ${assistant}, which returned to claude.ai and may only read`,
          `Tool search_clients for ${user} via ${assistant}`,
          `${assistant} of ${user} got new tokens`,
        ]),
      );
    });

    it('lists the assistants of all users', async () => {
      await connect();
      const id = await connectionId();

      const connections: object[] = await app
        .asAdministration()
        .get('/api/oauth/connections')
        .expectStatus(200)
        .returns('res.body');
      expect(connections).toEqual([
        {
          id,
          shortId: id.slice(0, 8),
          clientName: 'Claude',
          userName: app.env('USERNAME'),
          canWrite: false,
          createdAt: expect.any(String),
          lastUsedAt: expect.any(String),
        },
      ]);
    });

    it('does not list assistants that lost their access', async () => {
      await connect();
      await app.prisma.oAuthGrant.updateMany({
        data: { credentialsHash: 'hash of the earlier password' },
      });
      await app.asAdministration().get('/api/oauth/connections').expectJson([]);
    });

    it('ends the access of one assistant at once and keeps the others', async () => {
      const first = await connect();
      const id = await connectionId();
      const second = await connect();

      await app
        .asAdministration()
        .delete(`/api/oauth/connections/${id}`)
        .expectStatus(204);

      await listTools(first.tokens.access_token).expectStatus(401);
      await refresh(first.clientId, first.tokens.refresh_token)
        .expectStatus(400)
        .expectJsonLike({ error: 'invalid_grant' });
      await listTools(second.tokens.access_token).expectStatus(200);
      await app
        .asAdministration()
        .delete(`/api/oauth/connections/${id}`)
        .expectStatus(404);
    });

    it('lets only the administration list and disconnect assistants', async () => {
      const { tokens } = await connect();
      const path = '/api/oauth/connections';
      const connectionPath = `${path}/${await connectionId()}`;

      await pactum.spec().get(path).expectStatus(401);
      await pactum.spec().delete(connectionPath).expectStatus(401);
      // also not the user who connected it
      await app.asUser().get(path).expectStatus(403);
      await app.asUser().delete(connectionPath).expectStatus(403);

      await listTools(tokens.access_token).expectStatus(200);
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
