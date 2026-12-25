import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const isProduction = process.env.NODE_ENV === "production";

if (isProduction && !process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET must be set in production.");
}

export const config = {
  port: Number(process.env.PORT) || 4000,
  isProduction,
  // PostgreSQL server (Render, Railway, local). Empty = embedded PostgreSQL (PGlite) in dbDir.
  databaseUrl: process.env.DATABASE_URL || "",
  databaseSsl: process.env.DATABASE_SSL ? process.env.DATABASE_SSL === "true" : isProduction,
  dbDir: process.env.DATABASE_DIR || path.resolve(here, "../data/pgdata"),
  // Websites on another address that may call the API (e.g. the GitHub Pages frontend).
  corsOrigins: (process.env.CORS_ORIGIN || "").split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean),
  // Outgoing email (optional). Without SMTP_HOST, emails are written to the server log.
  smtp: {
    host: process.env.SMTP_HOST || "",
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER || "",
    pass: process.env.SMTP_PASS || "",
    from: process.env.MAIL_FROM || "LIU Portal <no-reply@liu.edu.lb>",
  },
  siteUrl: (process.env.SITE_URL || "http://localhost:5173").replace(/\/$/, ""),
  jwtSecret: process.env.JWT_SECRET || "dev-only-secret-change-me",
  sessionHours: 8,
  // Deadlines and due dates are calendar days on the university's clock.
  timeZone: process.env.TIME_ZONE || "Asia/Beirut",
  // One of the two enables the AI advisor: Claude directly, or any model through OpenRouter.
  anthropicKey: process.env.ANTHROPIC_API_KEY || "",
  openrouterKey: process.env.OPENROUTER_API_KEY || "",
  advisorModel: process.env.ADVISOR_MODEL || (process.env.ANTHROPIC_API_KEY ? "claude-opus-5-5" : "anthropic/claude-haiku-5.5"),
  clientDist: path.resolve(here, "../../client/dist"),
};
