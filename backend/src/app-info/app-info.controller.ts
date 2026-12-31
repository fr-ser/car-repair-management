import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { Roles } from '@/src/auth/auth.decorator';
import { ALL_ROLES } from '@/src/auth/auth.dto';
import { MCP_URL_PATH } from '@/src/oauth/oauth.constants';

export type AppInfo = {
  /** Address of the app by domain (PUBLIC_URL), or null if not configured */
  publicUrl: string | null;
  /** Address that AI assistants connect to, or null if that is off (MCP_PUBLIC_URL) */
  mcpUrl: string | null;
};

@Controller('app-info')
@Roles(...ALL_ROLES)
export class AppInfoController {
  constructor(private configService: ConfigService) {}

  @Get()
  getAppInfo(): AppInfo {
    const publicUrl = this.configService.get<string>('PUBLIC_URL');
    const mcpPublicUrl = this.configService.get<string>('MCP_PUBLIC_URL');
    return {
      publicUrl: publicUrl ? publicUrl.replace(/\/+$/, '') : null,
      mcpUrl: mcpPublicUrl ? new URL(MCP_URL_PATH, mcpPublicUrl).href : null,
    };
  }
}
