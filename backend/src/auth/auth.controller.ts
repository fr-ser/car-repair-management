import {
  Body,
  Controller,
  Get,
  HttpCode,
  Logger,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';

import { describeDevice } from '@/src/common/device';

import { AllowReadOnly, Public } from './auth.decorator';
import { AuthenticatedUser, ClientDeviceDto, LoginDto } from './auth.dto';
import { AuthService } from './auth.service';
import { markInvalidCredentials } from './invalid-credentials';

@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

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

  /**
   * Logs the device the user works on, which the frontend sends once per page load as soon as a user is signed in.
   * A page load rather than the sign-in, so the log also shows the devices of users whose login cookie is still valid.
   */
  @AllowReadOnly() // POST only to send the device; it changes nothing
  @HttpCode(204)
  @Post('device')
  device(@Req() request: Request, @Body() dto: ClientDeviceDto) {
    const user = request.user as AuthenticatedUser;
    this.logger.log(
      `Device of ${user.userName}: ${describeDevice(request.headers['user-agent'], dto)}`,
    );
  }
}
