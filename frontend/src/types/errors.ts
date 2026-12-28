// custom errors

export class RequestError extends Error {
  constructor(
    message: string,
    /** The HTTP status of the response */
    readonly status: number,
  ) {
    super(message);
    this.name = 'RequestError';
  }
}

/** The login is missing or has expired */
export class SignedOutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SignedOutError';
  }
}
