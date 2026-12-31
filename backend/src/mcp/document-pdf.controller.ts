import {
  Controller,
  Get,
  Header,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';

import { Public } from '@/src/auth/auth.decorator';
import { sendPdf } from '@/src/documents/document-pdf';
import { DocumentsService } from '@/src/documents/documents.service';
import { McpEnabledGuard } from '@/src/oauth/mcp-enabled.guard';
import { DOCUMENT_PDF_PATH } from '@/src/oauth/oauth.constants';
import { OAuthService } from '@/src/oauth/oauth.service';

/** The link that `get_document_pdf` gives to the user */
@Public() // the token in the link is the login, so that it also opens on a device where the user is not signed in
@Controller(DOCUMENT_PDF_PATH)
@UseGuards(McpEnabledGuard)
export class DocumentPdfController {
  constructor(
    private readonly documentsService: DocumentsService,
    private readonly oauthService: OAuthService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async download(
    @Query('token') token: unknown,
    @Req() request: Request,
    @Res() response: Response,
  ) {
    const link =
      typeof token === 'string' &&
      (await this.oauthService.verifyPdfToken(token));
    if (!link) {
      // no 401, as there is nothing to sign in to, and fail2ban counts those
      response
        .status(404)
        .type('text/plain')
        .send(
          'Dieser Link ist nicht mehr gültig. Der Assistent kann einen neuen erstellen.',
        );
      return;
    }
    request.user = { userName: link.userName }; // for the request log
    sendPdf(response, await this.documentsService.getPdf(link.documentId));
  }
}
