import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';

import { Public } from './auth.decorator';
import { AuthenticatedUser, LoginDto } from './auth.dto';
import { AuthService } from './auth.service';
import { markInvalidCredentials } from './invalid-credentials';

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  // Failed sign-ins are not limited here: fail2ban blocks the IP address after too many (see invalid-credentials.ts)
  @Public()
  @Post('sign-in')
  async signIn(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const token = await this.authService.signIn(dto);
    if (token === undefined) {
      markInvalidCredentials(response);
      throw new UnauthorizedException('Credentials incorrect');
    }
    this.authService.setAuthCookie(response, token);
  }

  // Public, so signing out also works with an expired token
  @Public()
  @HttpCode(204)
  @Post('sign-out')
  signOut(@Res({ passthrough: true }) response: Response) {
    this.authService.clearAuthCookie(response);
  }

  /** The signed-in user, so the frontend can show what the role may use */
  @Get('me')
  me(@Req() request: Request) {
    const user = request.user as AuthenticatedUser;
    return { userName: user.userName, role: user.role };
  }
}
