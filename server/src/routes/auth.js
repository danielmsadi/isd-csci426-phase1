import bcrypt from "bcryptjs";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { one, run } from "../db/index.js";
import { HttpError, parse } from "../lib/http.js";
import { clearSession, issueSession } from "../middleware/auth.js";

const router = Router();

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false });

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
      next: z.string().min(8, "Use at least 8 characters.").regex(/\d/, "Include at least one number."),
    }),
    req.body,
  );
  const user = one("SELECT * FROM users WHERE id = ?", req.user.id);
  if (!bcrypt.compareSync(current, user.password_hash)) throw new HttpError(400, "Current password is incorrect.");
  run("UPDATE users SET password_hash = ? WHERE id = ?", bcrypt.hashSync(next, 10), user.id);
  res.json({ ok: true });
});

function publicUser(u) {
  return { id: u.id, email: u.email, role: u.role, firstName: u.first_name, lastName: u.last_name };
}

export default router;
