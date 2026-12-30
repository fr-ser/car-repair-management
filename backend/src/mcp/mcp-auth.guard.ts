import type { AuthInfo } from '@modelcontextprotocol/server';
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';

import {
  ALL_SCOPES,
  MCP_URL_PATH,
  OAUTH_WELL_KNOWN_PATH,
  READ_SCOPE,
} from '@/src/oauth/oauth.constants';
import { OAuthService } from '@/src/oauth/oauth.service';

/** Checks the access token of the assistant; the login cookie does not count here */
@Injectable()
export class McpAuthGuard implements CanActivate {
  constructor(private oauthService: OAuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request & { auth?: AuthInfo }>();
    const token =
      request.headers.authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
    const access = token && (await this.oauthService.verifyAccessToken(token));
    if (!access) {
      // tells the assistant where to log in
      const metadataUrl = `${this.oauthService.baseUrl}/${OAUTH_WELL_KNOWN_PATH}protected-resource${MCP_URL_PATH}`;
      const error = token ? ', error="invalid_token"' : '';
      http
        .getResponse<Response>()
        .setHeader(
          'WWW-Authenticate',
          `Bearer resource_metadata="${metadataUrl}", scope="${ALL_SCOPES.join(' ')}"${error}`,
        );
      throw new UnauthorizedException();
    }
    request.user = access.user; // for the request log
    request.auth = {
      token,
      clientId: access.connection.id,
      scopes: access.canWrite ? ALL_SCOPES : [READ_SCOPE],
      extra: access,
    };
    return true;
  }
}
