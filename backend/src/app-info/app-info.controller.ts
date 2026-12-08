import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type AppInfo = {
  /** Address of the app by domain (PUBLIC_URL), or null if not configured */
  publicUrl: string | null;
};

@Controller('app-info')
export class AppInfoController {
  constructor(private configService: ConfigService) {}

  @Get()
  getAppInfo(): AppInfo {
    const publicUrl = this.configService.get<string>('PUBLIC_URL');
    return { publicUrl: publicUrl ? publicUrl.replace(/\/+$/, '') : null };
  }
}
