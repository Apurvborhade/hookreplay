/**
 * An expected failure with a known HTTP status, e.g. "not found" or "invalid input".
 * The error middleware turns it into { error: { code, message } }.
 * Its message is shown to the client, so never put internal details in it.
 */
export class AppError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
  }
}
