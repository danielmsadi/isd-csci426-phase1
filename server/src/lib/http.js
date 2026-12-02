export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const badRequest = (message, details) => new HttpError(400, message, details);
export const notFound = (what = "Record") => new HttpError(404, `${what} not found.`);
export const forbidden = (message = "You do not have access to this resource.") =>
  new HttpError(403, message);

/** Validate `data` with a zod schema and throw a 400 with readable messages. */
export function parse(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`);
    throw badRequest(issues[0], issues);
  }
  return result.data;
}

export const today = () => new Date().toISOString().slice(0, 10);
export const round2 = (n) => Math.round(n * 100) / 100;
