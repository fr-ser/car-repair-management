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

import { AllowReadOnly, Public, Roles } from '@/src/auth/auth.decorator';
import { ADMINISTRATION_ROLE, AuthenticatedUser } from '@/src/auth/auth.dto';

import { McpEnabledGuard } from './mcp-enabled.guard';
import { OAuthParams } from './oauth-params.decorator';
import {
  ApproveRequestDto,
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
    @Req() request: Request,
  ) {
    return this.oauthService.describeRequest(
      dto,
      request.user as AuthenticatedUser,
    );
  }

  @Post('authorization')
  @AllowReadOnly() // changes no data of the shop, and the assistant may do no more than this user
  async approve(
    @OAuthParams(ApproveRequestDto) dto: ApproveRequestDto,
    @Req() request: Request,
  ) {
    const user = request.user as AuthenticatedUser;
    return { redirectTo: await this.oauthService.approve(dto, user) };
  }

  @Get('connections')
  @Roles(ADMINISTRATION_ROLE)
  listConnections() {
    return this.oauthService.listConnections();
  }

  @HttpCode(204)
  @Delete('connections/:id')
  @Roles(ADMINISTRATION_ROLE)
  disconnect(@Param('id') id: string, @Req() request: Request) {
    const { userName } = request.user as AuthenticatedUser;
    return this.oauthService.disconnect(id, userName);
  }

  @Public()
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Post('token')
  issueTokens(@OAuthParams(TokenRequestDto) dto: TokenRequestDto) {
    return this.oauthService.issueTokens(dto);
  }
}
