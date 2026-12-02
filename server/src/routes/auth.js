import bcrypt from "bcryptjs";
import { Router } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { z } from "zod";
import { one, run } from "../db/index.js";
import { HttpError, parse } from "../lib/http.js";
import { clearSession, issueSession } from "../middleware/auth.js";
import { adminExists, createAdmin } from "../db/setup.js";

const router = Router();

// Counts only failed attempts, per account and address: a campus behind one shared IP
// is never locked out together, but guessing one account's password is slowed down.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `${ipKeyGenerator(req.ip)}|${String(req.body?.email || "").toLowerCase()}`,
  message: { message: "Too many failed sign-in attempts. Try again in 15 minutes." },
});

const credentials = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

router.post("/login", loginLimiter, (req, res) => {
  const { email, password } = parse(credentials, req.body);
  const user = one("SELECT * FROM users WHERE email = ?", email);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    throw new HttpError(401, "Email or password is incorrect.");
  }
  if (user.role === "student") {
    const { status } = one("SELECT status FROM students WHERE user_id = ?", user.id);
    if (status === "suspended") throw new HttpError(403, "This account is suspended. Contact the registrar.");
  }
  issueSession(res, user);
  res.json({ user: publicUser(user) });
});

export const passwordRule = z
  .string()
  .min(8, "Use at least 8 characters.")
  .regex(/\d/, "Include at least one number.")
  .regex(/[A-Za-z]/, "Include at least one letter.");

// First-run setup: creates the first administrator, only while none exists.
router.get("/setup", (_req, res) => res.json({ needed: !adminExists() }));

router.post("/setup", loginLimiter, (req, res) => {
  if (adminExists()) throw new HttpError(409, "The system is already set up. Please sign in.");
  const data = parse(
    z.object({
      firstName: z.string().trim().min(1, "Enter a first name.").max(60),
      lastName: z.string().trim().min(1, "Enter a last name.").max(60),
      email: z.string().trim().toLowerCase().email("Enter a valid email address."),
      password: passwordRule,
    }),
    req.body,
  );
  const id = createAdmin(data);
  const user = one("SELECT * FROM users WHERE id = ?", id);
  issueSession(res, user);
  res.status(201).json({ user: publicUser(user) });
});

router.post("/logout", (_req, res) => {
  clearSession(res);
  res.status(204).end();
});

router.get("/me", (req, res) => {
  res.json({ user: req.user ? publicUser(req.user) : null });
});

router.post("/password", (req, res) => {
  if (!req.user) throw new HttpError(401, "Please sign in to continue.");
  const { current, next } = parse(
    z.object({
      current: z.string().min(1),
      next: passwordRule,
    }),
    req.body,
  );
  const user = one("SELECT * FROM users WHERE id = ?", req.user.id);
  if (!bcrypt.compareSync(current, user.password_hash)) throw new HttpError(400, "Current password is incorrect.");
  if (bcrypt.compareSync(next, user.password_hash)) throw new HttpError(400, "Choose a password different from the current one.");
  run(
    "UPDATE users SET password_hash = ?, must_change_password = 0, session_version = session_version + 1 WHERE id = ?",
    bcrypt.hashSync(next, 10), user.id,
  );
  // Other devices are signed out; this one gets a fresh session.
  const updated = one("SELECT * FROM users WHERE id = ?", user.id);
  issueSession(res, updated);
  res.json({ user: publicUser(updated) });
});

function publicUser(u) {
  return {
    id: u.id, email: u.email, role: u.role, firstName: u.first_name, lastName: u.last_name,
    mustChangePassword: Boolean(u.must_change_password),
  };
}

export default router;
