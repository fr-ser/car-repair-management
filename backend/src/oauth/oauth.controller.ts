import {
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';

import { AllowReadOnly, Public } from '@/src/auth/auth.decorator';
import { AuthenticatedUser } from '@/src/auth/auth.dto';

import { McpEnabledGuard } from './mcp-enabled.guard';
import { OAuthParams } from './oauth-params.decorator';
import {
  AuthorizationRequestDto,
  RegisterClientDto,
  TokenRequestDto,
} from './oauth.dto';
import { OAuthService } from './oauth.service';

@Controller('oauth')
@UseGuards(McpEnabledGuard)
export class OAuthController {
  constructor(private readonly oauthService: OAuthService) {}

  @Public()
  @Post('register')
  register(@OAuthParams(RegisterClientDto) dto: RegisterClientDto) {
    return this.oauthService.register(dto);
  }

  /** For the page of the web interface that asks the signed-in user for consent */
  @Get('authorization')
  describeRequest(
    @OAuthParams(AuthorizationRequestDto) dto: AuthorizationRequestDto,
  ) {
    return this.oauthService.describeRequest(dto);
  }

  @Post('authorization')
  @AllowReadOnly() // changes no data of the shop, and the assistant may do less than this user
  async approve(
    @OAuthParams(AuthorizationRequestDto) dto: AuthorizationRequestDto,
    @Req() request: Request,
  ) {
    const { userName } = request.user as AuthenticatedUser;
    return { redirectTo: await this.oauthService.approve(dto, userName) };
  }

  @Get('connections')
  listConnections(@Req() request: Request) {
    return this.oauthService.listConnections(request.user as AuthenticatedUser);
  }

  @HttpCode(204)
  @Delete('connections/:id')
  @AllowReadOnly() // changes no data of the shop, and this user can only end their own connections
  disconnect(@Param('id') id: string, @Req() request: Request) {
    return this.oauthService.disconnect(id, request.user as AuthenticatedUser);
  }

  @Public()
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Post('token')
  issueTokens(@OAuthParams(TokenRequestDto) dto: TokenRequestDto) {
    return this.oauthService.issueTokens(dto);
  }
}
