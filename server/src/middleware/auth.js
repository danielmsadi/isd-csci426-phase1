import jwt from "jsonwebtoken";
import { config } from "../config.js";
import { one } from "../db/index.js";
import { HttpError } from "../lib/http.js";

export const COOKIE = "isd_session";

/**
 * Signs the user in. The session is an httpOnly cookie (same-site website) and the
 * same token is returned so a website on another address (GitHub Pages) can send it
 * as "Authorization: Bearer <token>".
 */
export function issueSession(res, user) {
  const token = jwt.sign({ sub: user.id, role: user.role, ver: user.session_version ?? 0 }, config.jwtSecret, {
    expiresIn: `${config.sessionHours}h`,
  });
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.isProduction,
    maxAge: config.sessionHours * 3600 * 1000,
  });
  return token;
}

const sessionToken = (req) => {
  const header = req.get("authorization") || "";
  return header.startsWith("Bearer ") ? header.slice(7) : req.cookies?.[COOKIE];
};

export function clearSession(res) {
  res.clearCookie(COOKIE);
}

/** Attaches req.user when a valid session cookie is present. */
export async function loadUser(req, _res, next) {
  const token = sessionToken(req);
  if (!token) return next();
  try {
    const { sub, ver = 0 } = jwt.verify(token, config.jwtSecret);
    const user = await one(
      `SELECT u.id, u.email, u.role, u.first_name, u.last_name, u.must_change_password, u.session_version, s.status
         FROM users u LEFT JOIN students s ON s.user_id = u.id WHERE u.id = ?`,
      sub,
    );
    // A password change or reset signs out every other session; suspension ends access at once.
    req.user = user && user.session_version === ver && user.status !== "suspended" ? user : null;
  } catch {
    req.user = null;
  }
  next();
}

/** Role-based access control: only the listed roles may use the route. */
export const requireRole = (...roles) => (req, _res, next) => {
  if (!req.user) return next(new HttpError(401, "Please sign in to continue."));
  if (!roles.includes(req.user.role)) return next(new HttpError(403, "You do not have access to this area."));
  if (req.user.must_change_password) return next(new HttpError(403, "Please choose a new password before continuing.", { code: "PASSWORD_CHANGE_REQUIRED" }));
  next();
};
