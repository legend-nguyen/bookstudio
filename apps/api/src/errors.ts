export class HttpError extends Error {
  constructor(readonly statusCode: number, readonly code: string, message: string) { super(message); }
}
/** Thrown from routes; the app error handler turns it into `{ error: { code, message } }`. */
export const httpError = (statusCode: number, code: string, message: string) => new HttpError(statusCode, code, message);
