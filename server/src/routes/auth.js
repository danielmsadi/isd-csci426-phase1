import bcrypt from "bcryptjs";
import { Router } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { z } from "zod";
import { one, run, transaction } from "../db/index.js";
import { HttpError, parse } from "../lib/http.js";
import { clearSession, issueSession } from "../middleware/auth.js";
import { adminExists, createAdmin } from "../db/setup.js";
import { CAMPUSES } from "../lib/academic.js";
import { audit } from "../lib/audit.js";
import { mail } from "../services/mail.js";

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

// New accounts per address: stops scripted mass sign-ups.
const signupLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many sign-ups from this network. Try again later." },
});

const credentials = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

export const passwordRule = z
  .string()
  .min(8, "Use at least 8 characters.")
  .max(100, "Use at most 100 characters.")
  .regex(/\d/, "Include at least one number.")
  .regex(/[A-Za-z]/, "Include at least one letter.");

const name = (label) => z.string().trim().min(2, `Enter your ${label}.`).max(60);

function signIn(res, user, status = 200) {
  const token = issueSession(res, user);
  res.status(status).json({ user: publicUser(user), token });
}

router.post("/login", loginLimiter, async (req, res) => {
  const { email, password } = parse(credentials, req.body);
  const user = await one("SELECT * FROM users WHERE email = ?", email);
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    throw new HttpError(401, "Email or password is incorrect.");
  }
  if (user.role === "student") {
    const { status } = await one("SELECT status FROM students WHERE user_id = ?", user.id);
    if (status === "suspended") throw new HttpError(403, "This account is suspended. Contact the registrar.");
  }
  signIn(res, user);
});

// ───────────── Sign-up: apply online ─────────────
// Anyone can create an applicant account with their application. The admissions
// office reviews it in the admin portal; on acceptance the account becomes a student.

const signupSchema = z.object({
  firstName: name("first name"),
  lastName: name("last name"),
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(120),
  password: passwordRule,
  phone: z.string().trim().regex(/^\+?[\d\s-]{7,20}$/, "Enter a valid phone number."),
  programId: z.string().min(1, "Choose a program."),
  campus: z.enum(CAMPUSES, { message: "Choose a campus." }),
  dateOfBirth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter your date of birth.")
    .refine((d) => d >= "1940-01-01" && d <= new Date(Date.now() - 15 * 365.25 * 864e5).toISOString().slice(0, 10), "Enter a valid date of birth."),
  gender: z.enum(["Female", "Male"], { message: "Choose a gender." }),
  nationality: z.string().trim().min(2, "Enter your nationality.").max(60),
  address: z.string().trim().max(200).optional().default(""),
  schoolName: z.string().trim().min(2, "Enter your previous school.").max(120),
  statement: z.string().trim().max(1000).optional().default(""),
});

router.post("/signup", signupLimiter, async (req, res) => {
  const d = parse(signupSchema, req.body);
  const program = await one("SELECT id, name FROM programs WHERE id = ?", d.programId);
  if (!program) throw new HttpError(400, "Choose a program from the list.");
  if (await one("SELECT 1 FROM users WHERE email = ?", d.email)) {
    throw new HttpError(409, "An account with this email already exists. Sign in instead.");
  }
  const hash = await bcrypt.hash(d.password, 10);
  const user = await transaction(async () => {
    const { row } = await run(
      "INSERT INTO users (email, password_hash, role, first_name, last_name, phone) VALUES (?, ?, 'applicant', ?, ?, ?)",
      d.email, hash, d.firstName, d.lastName, d.phone,
    );
    await run(
      `INSERT INTO applications (user_id, program_id, campus, date_of_birth, gender, nationality, address, school_name, statement)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      row.id, program.id, d.campus, d.dateOfBirth, d.gender, d.nationality, d.address, d.schoolName, d.statement,
    );
    return row;
  });
  req.user = user;
  await audit(req, "application.submit", user.email, { programId: program.id });
  mail.applicationReceived(user, program.name);
  signIn(res, user, 201);
});

// First-run setup: creates the first administrator, only while none exists.
router.get("/setup", async (_req, res) => res.json({ needed: !(await adminExists()) }));

router.post("/setup", loginLimiter, async (req, res) => {
  if (await adminExists()) throw new HttpError(409, "The system is already set up. Please sign in.");
  const data = parse(
    z.object({
      firstName: z.string().trim().min(1, "Enter a first name.").max(60),
      lastName: z.string().trim().min(1, "Enter a last name.").max(60),
      email: z.string().trim().toLowerCase().email("Enter a valid email address."),
      password: passwordRule,
    }),
    req.body,
  );
  const id = await createAdmin(data);
  signIn(res, await one("SELECT * FROM users WHERE id = ?", id), 201);
});

router.post("/logout", (_req, res) => {
  clearSession(res);
  res.status(204).end();
});

router.get("/me", (req, res) => {
  res.json({ user: req.user ? publicUser(req.user) : null });
});

router.post("/password", async (req, res) => {
  if (!req.user) throw new HttpError(401, "Please sign in to continue.");
  const { current, next } = parse(
    z.object({
      current: z.string().min(1, "Enter your current password."),
      next: passwordRule,
    }),
    req.body,
  );
  const user = await one("SELECT * FROM users WHERE id = ?", req.user.id);
  if (!(await bcrypt.compare(current, user.password_hash))) throw new HttpError(400, "Current password is incorrect.");
  if (await bcrypt.compare(next, user.password_hash)) throw new HttpError(400, "Choose a password different from the current one.");
  await run(
    "UPDATE users SET password_hash = ?, must_change_password = 0, session_version = session_version + 1 WHERE id = ?",
    await bcrypt.hash(next, 10), user.id,
  );
  // Other devices are signed out; this one gets a fresh session.
  signIn(res, await one("SELECT * FROM users WHERE id = ?", user.id));
});

function publicUser(u) {
  return {
    id: u.id, email: u.email, role: u.role, firstName: u.first_name, lastName: u.last_name,
    mustChangePassword: Boolean(u.must_change_password),
  };
}

export default router;
