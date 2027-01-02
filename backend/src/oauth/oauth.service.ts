import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHash, createHmac, randomBytes } from 'crypto';

import { OAuthGrant } from '@/src/generated/prisma/client';

import { AuthenticatedUser } from '@/src/auth/auth.dto';
import { AuthService } from '@/src/auth/auth.service';
import { PERMISSION } from '@/src/auth/permissions';
import { safeCompare } from '@/src/auth/safe-compare';
import { GLOBAL_API_PREFIX, isLoopbackUrl } from '@/src/config';
import { PrismaService } from '@/src/prisma/prisma.service';

import { OAuthError } from './oauth-error';
import {
  ACCESS_TOKEN_LIFETIME_S,
  ALL_SCOPES,
  AUTHORIZATION_CODE_LIFETIME_MS,
  DOCUMENT_PDF_PATH,
  GRANT_LIFETIME_MS,
  LAST_USE_INTERVAL_MS,
  MCP_URL_PATH,
  PDF_LINK_LIFETIME_S,
  READ_SCOPE,
  REFRESH_RETRY_MS,
} from './oauth.constants';
import {
  ApproveRequestDto,
  AuthorizationRequestDto,
  AuthorizationRequestInfo,
  Connection,
  ConnectionInfo,
  McpAccess,
  RegisterClientDto,
  TokenRequestDto,
  TokenResponse,
} from './oauth.dto';

type Client = { client_name: string; redirect_uris: string[] };

type AuthorizationCode = {
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  userName: string;
  canWrite: boolean;
  expiresAt: number;
};

const sha256 = (value: string) => createHash('sha256').update(value);
const shortId = (id: string) => id.slice(0, 8);
const randomToken = () => randomBytes(32).toString('base64url');

/**
 * The OAuth login of AI assistants for the MCP endpoint: the user allows the access in the browser with their
 * normal login, and the assistant gets tokens that only work for MCP and are no login for the rest of the API.
 */
@Injectable()
export class OAuthService {
  private readonly logger = new Logger(OAuthService.name);
  // in memory: they are used within seconds, and after a restart the user connects once more
  private readonly codes = new Map<string, AuthorizationCode>();

  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private config: ConfigService,
    private authService: AuthService,
  ) {}

  get baseUrl(): string {
    return new URL(this.config.getOrThrow<string>('MCP_PUBLIC_URL')).origin;
  }

  get mcpUrl(): string {
    return `${this.baseUrl}${MCP_URL_PATH}`;
  }

  /**
   * Anyone may register a client, so nothing is stored: the client id is the signed registration itself.
   * A client only gets access once a user allows it.
   */
  async register(dto: RegisterClientDto) {
    // some assistants also register addresses for their other programs, which are left out
    const redirectUris = dto.redirect_uris.filter((uri) =>
      this.isAllowedRedirect(uri),
    );
    if (redirectUris.length === 0) {
      throw new OAuthError(
        'invalid_redirect_uri',
        'The redirect host is not allowed',
      );
    }
    // the name is logged and shown to the user, so it is kept to plain characters
    const name = dto.client_name
      ?.replace(/[^\p{L}\p{N} ._()-]/gu, '')
      .trim()
      .slice(0, 50);
    const client: Client = {
      client_name: name || new URL(redirectUris[0]).hostname,
      redirect_uris: redirectUris,
    };
    return {
      client_id: await this.jwt.signAsync(client, {
        secret: this.key('client'),
        noTimestamp: true,
      }),
      ...client,
      token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      scope: ALL_SCOPES.join(' '),
    };
  }

  /** Checks the request that brought the user here and says what the user is asked to allow */
  async describeRequest(
    dto: AuthorizationRequestDto,
    user: AuthenticatedUser,
  ): Promise<AuthorizationRequestInfo> {
    const client = await this.checkRequest(dto);
    return {
      clientName: client.client_name,
      redirectHost: new URL(dto.redirect_uri).hostname,
      userName: user.userName,
      cancelUrl: this.redirectUrl(dto, { error: 'access_denied' }),
    };
  }

  /** The user allowed the access: returns the address that hands the assistant its authorization code */
  async approve(
    dto: ApproveRequestDto,
    user: AuthenticatedUser,
  ): Promise<string> {
    await this.checkRequest(dto);

    const now = Date.now();
    for (const [code, { expiresAt }] of this.codes) {
      if (expiresAt < now) this.codes.delete(code);
    }
    const code = randomToken();
    this.codes.set(code, {
      clientId: dto.client_id,
      redirectUri: dto.redirect_uri,
      codeChallenge: dto.code_challenge,
      userName: user.userName,
      canWrite: dto.allowWrite ?? false,
      expiresAt: now + AUTHORIZATION_CODE_LIFETIME_MS,
    });
    return this.redirectUrl(dto, { code });
  }

  async issueTokens(dto: TokenRequestDto): Promise<TokenResponse> {
    this.checkResource(dto.resource);
    return dto.grant_type === 'refresh_token'
      ? this.refresh(dto)
      : this.exchangeCode(dto);
  }

  /** The connection of this access token and its user, or undefined if it is not valid (any more) */
  async verifyAccessToken(token: string): Promise<McpAccess | undefined> {
    let payload: { grantId: string };
    try {
      payload = await this.jwt.verifyAsync(token, {
        secret: this.key('access'),
        audience: this.mcpUrl,
      });
    } catch {
      return undefined;
    }
    const access = await this.findActiveGrant(payload.grantId);
    if (!access) return undefined;
    const { grant, user } = access;
    return {
      user: {
        userName: user.userName,
        permissions: user.permissions,
      },
      connection: { id: grant.id, clientName: grant.clientName },
      // both what the user chose for the assistant and what the user may do
      canWrite:
        grant.canWrite && user.permissions.includes(PERMISSION.DATA_EDIT),
    };
  }

  /** The address of the PDF of this document, which works without a login until the link expires */
  async getPdfUrl(connection: Connection, documentId: number): Promise<string> {
    const token = await this.jwt.signAsync(
      { grantId: connection.id, documentId },
      { secret: this.key('pdf'), expiresIn: PDF_LINK_LIFETIME_S },
    );
    const url = new URL(
      `/${GLOBAL_API_PREFIX}/${DOCUMENT_PDF_PATH}`,
      this.baseUrl,
    );
    url.searchParams.set('token', token);
    return url.toString();
  }

  /**
   * The document of the link and the name of the user who got it, or undefined if the link is not valid (any more).
   * It also ends with the connection of the assistant.
   */
  async verifyPdfToken(token: string) {
    let payload: { grantId: string; documentId: number };
    try {
      payload = await this.jwt.verifyAsync(token, { secret: this.key('pdf') });
    } catch {
      return undefined;
    }
    const access = await this.findActiveGrant(payload.grantId);
    return (
      access && {
        documentId: payload.documentId,
        userName: access.user.userName,
      }
    );
  }

  /**
   * Signs a record that this connection created, so that only whoever got the key can delete it (see McpDeletion).
   * Short, as the assistant has to copy it.
   */
  deletionKey(connection: Connection, record: unknown[]): string {
    return createHmac('sha256', this.key('deletion'))
      .update(JSON.stringify([connection.id, ...record]))
      .digest()
      .subarray(0, 16)
      .toString('base64url');
  }

  /** The assistants that still have access, of all users, the last used first */
  async listConnections(): Promise<ConnectionInfo[]> {
    const grants = await this.prisma.oAuthGrant.findMany({
      orderBy: { lastUsedAt: 'desc' },
    });
    return grants
      .filter((grant) => this.activeUser(grant))
      .map((grant) => ({
        id: grant.id,
        shortId: shortId(grant.id),
        clientName: grant.clientName,
        userName: grant.userName,
        canWrite: grant.canWrite,
        createdAt: grant.createdAt,
        lastUsedAt: grant.lastUsedAt,
      }));
  }

  /** Ends the access at once, as every request looks up its connection */
  async disconnect(id: string, disconnectedBy: string): Promise<void> {
    const grant = await this.prisma.oAuthGrant.findUnique({ where: { id } });
    if (!grant) throw new NotFoundException('Connection not found');
    await this.prisma.oAuthGrant.deleteMany({ where: { id } });
    this.logger.log(
      `${disconnectedBy} disconnected ${describeConnection(grant)} of ${grant.userName}`,
    );
  }

  async recordUse({ id }: Connection): Promise<void> {
    const now = Date.now();
    await this.prisma.oAuthGrant.updateMany({
      where: { id, lastUsedAt: { lt: new Date(now - LAST_USE_INTERVAL_MS) } },
      data: { lastUsedAt: new Date(now) },
    });
  }

  private async exchangeCode(dto: TokenRequestDto): Promise<TokenResponse> {
    const code = this.codes.get(dto.code);
    // works only once, also if the rest of the request is wrong
    this.codes.delete(dto.code);
    const challenge = sha256(dto.code_verifier).digest('base64url');
    if (
      !code ||
      code.expiresAt < Date.now() ||
      code.clientId !== dto.client_id ||
      code.redirectUri !== dto.redirect_uri ||
      !safeCompare(challenge, code.codeChallenge)
    ) {
      throw new OAuthError(
        'invalid_grant',
        'The authorization code is not valid',
      );
    }
    const { client_name: clientName } = await this.readClient(dto.client_id);
    const credentialsHash = this.authService.credentialsHash(code.userName);
    if (!credentialsHash) {
      throw new OAuthError('invalid_grant', 'The user does not exist any more');
    }

    await this.prisma.oAuthGrant.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
    const refreshToken = randomToken();
    const grant = await this.prisma.oAuthGrant.create({
      data: {
        userName: code.userName,
        clientId: dto.client_id,
        clientName,
        canWrite: code.canWrite,
        credentialsHash,
        refreshTokenHash: sha256(refreshToken).digest('hex'),
        expiresAt: new Date(Date.now() + GRANT_LIFETIME_MS),
      },
    });
    const host = new URL(code.redirectUri).hostname;
    this.logger.log(
      `${code.userName} connected ${describeConnection(grant)}, which returned to ${host} and may ${grant.canWrite ? 'read and change data' : 'only read'}`,
    );
    return this.tokenResponse(grant, refreshToken);
  }

  /** Every refresh replaces the refresh token, so a stolen one is noticed when both sides use it */
  private async refresh(dto: TokenRequestDto): Promise<TokenResponse> {
    const tokenHash = sha256(dto.refresh_token).digest('hex');
    const newToken = randomToken();

    // returns instead of throwing, which would undo the deletion
    const renewedGrant = await this.prisma.$transaction(async (tx) => {
      const grant = await tx.oAuthGrant.findFirst({
        where: {
          clientId: dto.client_id,
          OR: [
            { refreshTokenHash: tokenHash },
            { previousRefreshTokenHash: tokenHash },
          ],
        },
      });
      if (!grant) return undefined;

      const isReplaced = grant.refreshTokenHash !== tokenHash;
      const isRetry =
        Date.now() - grant.refreshedAt.getTime() < REFRESH_RETRY_MS;
      if ((isReplaced && !isRetry) || !this.activeUser(grant)) {
        await tx.oAuthGrant.delete({ where: { id: grant.id } });
        this.logger.warn(
          `Disconnected ${describeConnection(grant)} of ${grant.userName}: ` +
            (isReplaced ? 'refresh token used again' : 'no longer valid'),
        );
        return undefined;
      }
      await tx.oAuthGrant.update({
        where: { id: grant.id },
        data: {
          refreshTokenHash: sha256(newToken).digest('hex'),
          previousRefreshTokenHash: grant.refreshTokenHash,
          refreshedAt: new Date(),
          expiresAt: new Date(Date.now() + GRANT_LIFETIME_MS),
        },
      });
      this.logger.log(
        `${describeConnection(grant)} of ${grant.userName} got new tokens`,
      );
      return grant;
    });

    if (!renewedGrant) {
      throw new OAuthError('invalid_grant', 'The refresh token is not valid');
    }
    return this.tokenResponse(renewedGrant, newToken);
  }

  private async tokenResponse(
    grant: OAuthGrant,
    refreshToken: string,
  ): Promise<TokenResponse> {
    return {
      access_token: await this.jwt.signAsync(
        { grantId: grant.id },
        {
          secret: this.key('access'),
          audience: this.mcpUrl,
          expiresIn: ACCESS_TOKEN_LIFETIME_S,
        },
      ),
      token_type: 'Bearer',
      expires_in: ACCESS_TOKEN_LIFETIME_S,
      refresh_token: refreshToken,
      scope: (grant.canWrite ? ALL_SCOPES : [READ_SCOPE]).join(' '),
    };
  }

  private async findActiveGrant(id: string) {
    const grant = await this.prisma.oAuthGrant.findUnique({ where: { id } });
    const user = grant && this.activeUser(grant);
    return user ? { grant, user } : undefined;
  }

  /** The user of the grant, unless it expired, their password changed since or their login was removed */
  private activeUser(grant: OAuthGrant) {
    if (grant.expiresAt < new Date()) return undefined;
    const credentialsHash = this.authService.credentialsHash(grant.userName);
    if (credentialsHash !== grant.credentialsHash) {
      return undefined;
    }
    return this.authService.findUser(grant.userName);
  }

  private async checkRequest(dto: AuthorizationRequestDto): Promise<Client> {
    const client = await this.readClient(dto.client_id);
    const isRegistered = client.redirect_uris.some((uri) =>
      isSameRedirect(uri, dto.redirect_uri),
    );
    // checked again, as the allowed hosts may have changed since the registration
    if (!isRegistered || !this.isAllowedRedirect(dto.redirect_uri)) {
      throw new OAuthError('invalid_request', 'The redirect URI is not valid');
    }
    this.checkResource(dto.resource);
    return client;
  }

  private async readClient(clientId: string): Promise<Client> {
    try {
      return await this.jwt.verifyAsync<Client>(clientId, {
        secret: this.key('client'),
      });
    } catch {
      throw new OAuthError('invalid_client', 'The client is not registered');
    }
  }

  private checkResource(resource: string | undefined) {
    if (resource && resource.replace(/\/$/, '') !== this.mcpUrl) {
      throw new OAuthError('invalid_target', `Only ${this.mcpUrl} is offered`);
    }
  }

  private isAllowedRedirect(uri: string): boolean {
    if (!URL.canParse(uri)) return false;
    const url = new URL(uri);
    if (url.username || url.password || url.hash) return false;
    if (isLoopbackUrl(url)) return true;
    const hosts = this.config
      .getOrThrow<string>('MCP_REDIRECT_HOSTS')
      .split(',')
      .map((host) => host.trim().toLowerCase());
    return url.protocol === 'https:' && hosts.includes(url.host);
  }

  private redirectUrl(
    dto: AuthorizationRequestDto,
    result: { code: string } | { error: string },
  ): string {
    const url = new URL(dto.redirect_uri);
    const params = { ...result, state: dto.state, iss: this.baseUrl };
    for (const [name, value] of Object.entries(params)) {
      if (value !== undefined) url.searchParams.set(name, value);
    }
    return url.toString();
  }

  /** A key per purpose, so that no token works in place of another one, such as the login cookie */
  private key(purpose: 'client' | 'access' | 'pdf' | 'deletion'): string {
    return createHmac('sha256', this.config.getOrThrow<string>('JWT_SECRET'))
      .update(`oauth-${purpose}`)
      .digest('hex');
  }
}

/** An assistant in the log, with the start of the connection id, as one user can connect several */
export function describeConnection({ id, clientName }: Connection): string {
  return `"${clientName}" (${shortId(id)})`;
}

/** Programs on the user's computer listen on a different port every time (RFC 8252, section 7.3) */
function isSameRedirect(registered: string, requested: string): boolean {
  if (registered === requested) return true;
  if (!URL.canParse(requested)) return false;
  const [registeredUrl, requestedUrl] = [registered, requested].map(
    (uri) => new URL(uri),
  );
  if (!isLoopbackUrl(registeredUrl) || !isLoopbackUrl(requestedUrl)) {
    return false;
  }
  registeredUrl.port = requestedUrl.port;
  return registeredUrl.href === requestedUrl.href;
}
