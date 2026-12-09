/** Thrown from routes; the app error handler turns it into `{ error: { code, message } }`. */
export const httpError = (statusCode: number, code: string, message: string) => Object.assign(new Error(message), { statusCode, code });
