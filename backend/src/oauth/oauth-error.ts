import { HttpException, HttpStatus } from '@nestjs/common';

type OAuthErrorCode =
  | 'invalid_request'
  | 'invalid_client'
  | 'invalid_grant'
  | 'invalid_target'
  | 'invalid_redirect_uri';

/** An error in the format OAuth clients expect (RFC 6749, section 5.2) */
export class OAuthError extends HttpException {
  constructor(error: OAuthErrorCode, description: string) {
    super({ error, error_description: description }, HttpStatus.BAD_REQUEST);
  }
}
