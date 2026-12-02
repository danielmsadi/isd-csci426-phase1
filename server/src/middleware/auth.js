import jwt from "jsonwebtoken";
import { config } from "../config.js";
import { one } from "../db/index.js";
import { HttpError } from "../lib/http.js";

export const COOKIE = "isd_session";

export function issueSession(res, user) {
  const token = jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, {
    expiresIn: `${config.sessionHours}h`,
  });
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.isProduction,
    maxAge: config.sessionHours * 3600 * 1000,
  });
}

export function clearSession(res) {
  res.clearCookie(COOKIE);
}

/** Attaches req.user when a valid session cookie is present. */
export function loadUser(req, _res, next) {
  const token = req.cookies?.[COOKIE];
  if (!token) return next();
  try {
    const { sub } = jwt.verify(token, config.jwtSecret);
    req.user = one("SELECT id, email, role, first_name, last_name FROM users WHERE id = ?", sub);
  } catch {
    req.user = null;
  }
  next();
}

export const requireRole = (role) => (req, _res, next) => {
  if (!req.user) return next(new HttpError(401, "Please sign in to continue."));
  if (req.user.role !== role) return next(new HttpError(403, "You do not have access to this area."));
  next();
};
