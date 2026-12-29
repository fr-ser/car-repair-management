import { Controller, Get, UseGuards } from '@nestjs/common';

import { Public } from '@/src/auth/auth.decorator';
import { GLOBAL_API_PREFIX } from '@/src/config';

import { McpEnabledGuard } from './mcp-enabled.guard';
import {
  MCP_URL_PATH,
  OAUTH_WELL_KNOWN_PATH,
  READ_SCOPE,
} from './oauth.constants';
import { OAuthService } from './oauth.service';

const PROTECTED_RESOURCE = `${OAUTH_WELL_KNOWN_PATH}protected-resource`;

/** Tells the assistants where and how to log in; served outside of the API prefix (see configureApp) */
@Public()
@Controller()
@UseGuards(McpEnabledGuard)
export class OAuthMetadataController {
  constructor(private readonly oauthService: OAuthService) {}

  // RFC 9728: assistants try the path with the one of the MCP endpoint first
  @Get([PROTECTED_RESOURCE, `${PROTECTED_RESOURCE}${MCP_URL_PATH}`])
  protectedResource() {
    return {
      resource: this.oauthService.mcpUrl,
      authorization_servers: [this.oauthService.baseUrl],
      scopes_supported: [READ_SCOPE],
      bearer_methods_supported: ['header'],
    };
  }

  // RFC 8414
  @Get(`${OAUTH_WELL_KNOWN_PATH}authorization-server`)
  authorizationServer() {
    const { baseUrl } = this.oauthService;
    const api = `${baseUrl}/${GLOBAL_API_PREFIX}/oauth`;
    return {
      issuer: baseUrl,
      // a page of the web interface
      authorization_endpoint: `${baseUrl}/oauth/authorize`,
      token_endpoint: `${api}/token`,
      registration_endpoint: `${api}/register`,
      response_types_supported: ['code'],
      response_modes_supported: ['query'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      scopes_supported: [READ_SCOPE],
      authorization_response_iss_parameter_supported: true,
    };
  }
}
