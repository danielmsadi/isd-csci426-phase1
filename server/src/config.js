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
  dbFile: process.env.DATABASE_FILE || path.resolve(here, "../data/university.db"),
  jwtSecret: process.env.JWT_SECRET || "dev-only-secret-change-me",
  sessionHours: 8,
  // Deadlines and due dates are calendar days on the university's clock.
  timeZone: process.env.TIME_ZONE || "Asia/Beirut",
  anthropicKey: process.env.ANTHROPIC_API_KEY || "",
  advisorModel: process.env.ADVISOR_MODEL || "claude-opus-5-5",
  clientDist: path.resolve(here, "../../client/dist"),
};
