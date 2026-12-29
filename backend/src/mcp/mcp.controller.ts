import { All, Controller, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';

import { Public } from '@/src/auth/auth.decorator';
import { McpEnabledGuard } from '@/src/oauth/mcp-enabled.guard';
import { MCP_PATH } from '@/src/oauth/oauth.constants';

import { McpAuthGuard } from './mcp-auth.guard';
import { McpService } from './mcp.service';

/** The MCP endpoint for AI assistants (Model Context Protocol, Streamable HTTP without sessions) */
@Public() // instead of the login cookie, McpAuthGuard checks the token from the OAuth login
@Controller(MCP_PATH)
@UseGuards(McpEnabledGuard, McpAuthGuard)
export class McpController {
  constructor(private readonly mcpService: McpService) {}

  @All()
  handle(@Req() request: Request, @Res() response: Response) {
    return this.mcpService.handle(request, response, request.body);
  }
}
