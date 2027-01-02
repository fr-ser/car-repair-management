import { toNodeHandler } from '@modelcontextprotocol/node';
import { McpServer, createMcpHandler } from '@modelcontextprotocol/server';
import {
  HttpException,
  Injectable,
  Logger,
  OnModuleDestroy,
} from '@nestjs/common';
import { z } from 'zod';

import { Prisma } from '@/src/generated/prisma/client';

import { PERMISSION } from '@/src/auth/permissions';
import { toHttpException } from '@/src/common/prisma-exception.filter';
import { McpAccess } from '@/src/oauth/oauth.dto';
import { OAuthService, describeConnection } from '@/src/oauth/oauth.service';

import { McpAdministrationTools } from './mcp-administration-tools';
import { McpDeletion } from './mcp-deletion';
import { instructions } from './mcp-instructions';
import { McpReadTools } from './mcp-read-tools';
import { AddTool, AddWriteTool, ToolConfig } from './mcp-tools';
import { McpWriteTools } from './mcp-write-tools';

@Injectable()
export class McpService implements OnModuleDestroy {
  private readonly logger = new Logger(McpService.name);

  private readonly handler = createMcpHandler(
    // set by McpAuthGuard
    ({ authInfo }) => this.createServer(authInfo?.extra as McpAccess),
    { onerror: (error) => this.logger.warn(`MCP: ${error.message}`) },
  );

  /** Answers one HTTP request of an assistant, which McpAuthGuard has checked */
  readonly handle = toNodeHandler(this.handler);

  constructor(
    private oauthService: OAuthService,
    private administrationTools: McpAdministrationTools,
    private deletion: McpDeletion,
    private readTools: McpReadTools,
    private writeTools: McpWriteTools,
  ) {}

  private lastChange: Promise<unknown> = Promise.resolve();

  /**
   * Runs changes one after another: an assistant can send several calls at the same time, e.g. in one request (a
   * JSON-RPC batch). Each of them would see the data before the others changed it, so a client could be
   * created twice without the warning about duplicates.
   */
  private runInTurn<Result>(change: () => Promise<Result>): Promise<Result> {
    const result = this.lastChange.then(change);
    this.lastChange = result.catch(() => undefined);
    return result;
  }

  async onModuleDestroy() {
    await this.handler.close();
  }

  /**
   * Every MCP request is a POST, so the guards cannot tell apart what changes data.
   * Instead, only a connection that may write gets the tools of addWriteTool; those of addTool may only read.
   */
  private createServer({ user, connection, canWrite }: McpAccess): McpServer {
    // only the administration, which maintains the app, has this permission
    const isAdministration = user.permissions.includes(PERMISSION.DEBUG);
    const canDelete =
      canWrite && user.permissions.includes(PERMISSION.DATA_DELETE);
    const server = new McpServer(
      { name: 'car-repair-management', title: 'Werkstatt', version: '1.0.0' },
      {
        instructions: instructions({
          canWrite,
          canDelete,
          forWorkshop: !isAdministration,
        }),
        // The tools never change while the app runs. Otherwise assistants keep a request open to hear about new
        // tools, which delays every stop of the app until SHUTDOWN_TIMEOUT.
        capabilities: { tools: { listChanged: false } },
      },
    );

    const caller = `${user.userName} via ${describeConnection(connection)}`;

    const register = <Input extends z.ZodObject>(
      name: string,
      { title, description, inputSchema }: ToolConfig<Input>,
      hints: {
        readOnlyHint: boolean;
        destructiveHint: boolean;
        idempotentHint: boolean;
      },
      run: (input: z.output<Input>) => Promise<unknown>,
    ) => {
      server.registerTool<z.ZodObject, z.ZodObject>(
        name,
        {
          title,
          description,
          inputSchema,
          annotations: { title, ...hints, openWorldHint: false },
        },
        async (input) => {
          this.logger.log(`Tool ${name} for ${caller}`);
          try {
            await this.oauthService.recordUse(connection);
            const result = await run(input as z.output<Input>);
            return {
              content: [{ type: 'text', text: JSON.stringify(result) }],
            };
          } catch (error) {
            return {
              content: [
                {
                  type: 'text',
                  text: this.errorMessage(`${name} for ${caller}`, error),
                },
              ],
              isError: true,
            };
          }
        },
      );
    };

    const addTool: AddTool = (name, config, read) =>
      register(
        name,
        config,
        { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
        (input) => read(input, connection),
      );

    const addWriteTool: AddWriteTool = (name, config, write) => {
      register(
        name,
        config,
        {
          readOnlyHint: false,
          destructiveHint: config.change !== 'create',
          idempotentHint: config.change === 'update',
        },
        async (input) => {
          const saved = await this.runInTurn(() => write(input));
          // the names of the fields without their values, which are personal data;
          // the id of an article is chosen by the user, so it is quoted to keep line breaks out of the log
          const fields = Object.keys(input).filter((field) => field !== 'id');
          this.logger.log(
            `Saved ${config.record} ${JSON.stringify(saved.id)} (${fields.join(', ')}) for ${caller}`,
          );
          if (!canDelete || config.change === 'update') return saved;
          return {
            ...saved,
            deletionKey: this.deletion.createKey(
              connection,
              config.record,
              saved,
            ),
          };
        },
      );
    };

    this.readTools.addTo(addTool);
    // the same permission as for the API endpoint with the same data
    if (isAdministration) {
      this.administrationTools.addTo(addTool);
    }
    if (canWrite) this.writeTools.addTo(addWriteTool);
    if (canDelete) {
      register(
        'delete_created_record',
        this.deletion.tool,
        { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
        async (input) => {
          const deleted = await this.runInTurn(() =>
            this.deletion.delete(connection, input),
          );
          this.logger.log(
            `Deleted ${deleted.record} ${JSON.stringify(deleted.id)} for ${caller}`,
          );
          return { deleted };
        },
      );
    }
    return server;
  }

  /** Details of unexpected errors only go to the log */
  private errorMessage(call: string, error: unknown): string {
    const httpError =
      error instanceof Prisma.PrismaClientKnownRequestError
        ? toHttpException(error)
        : error;
    if (httpError instanceof HttpException && httpError.getStatus() < 500) {
      const { message, existing } = httpError.getResponse() as {
        message: string | string[];
        existing?: object[];
      };
      const reason = [message].flat().join('; ');
      // without the existing records, which are personal data
      this.logger.warn(`Tool ${call} rejected: ${reason}`);
      return existing ? `${reason} ${JSON.stringify(existing)}` : reason;
    }
    this.logger.error(`Tool ${call} failed`, error);
    return 'Internal error';
  }
}
