import { CanActivate, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Hides the endpoints for AI assistants unless MCP_PUBLIC_URL turns them on */
@Injectable()
export class McpEnabledGuard implements CanActivate {
  constructor(private config: ConfigService) {}

  canActivate(): boolean {
    if (this.config.get<string>('MCP_PUBLIC_URL')) return true;
    throw new NotFoundException();
  }
}
