import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request, Response } from 'express';

import { Public } from './auth.decorator';
import { AuthenticatedUser, LoginDto } from './auth.dto';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Public()
  @UseGuards(ThrottlerGuard)
  @Post('sign-in')
  async signIn(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const token = await this.authService.signIn(dto);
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
