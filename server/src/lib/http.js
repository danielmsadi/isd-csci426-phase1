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
    const issues = result.error.issues.map((i) => ({ field: i.path.join("."), message: i.message }));
    throw badRequest(issues[0].message, issues);
  }
  return result.data;
}

import { config } from "../config.js";

const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: config.timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
/** Today's date (YYYY-MM-DD) in the university's time zone. */
export const today = () => dayFormat.format(new Date());
export const round2 = (n) => Math.round(n * 100) / 100;
