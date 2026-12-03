/**
 * Writes a copy of every table as JSON, safe to run while the site is up.
 *
 *   npm run backup            -> server/data/backups/university-YYYY-MM-DD-HHMM.json
 *
 * On a hosted PostgreSQL server (Render, Railway) the provider's own daily backups
 * also apply; `pg_dump "$DATABASE_URL" > backup.sql` gives a full SQL copy.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { all, db } from "./index.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = process.env.BACKUP_DIR || path.resolve(here, "../../data/backups");
fs.mkdirSync(dir, { recursive: true });

const tables = (
  await all("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name")
).map((t) => t.table_name);
const data = {};
for (const table of tables) data[table] = await all(`SELECT * FROM ${table}`);

const now = new Date().toISOString();
const stamp = `${now.slice(0, 10)}-${now.slice(11, 13)}${now.slice(14, 16)}`;
const file = path.join(dir, `university-${stamp}.json`);
fs.writeFileSync(file, JSON.stringify({ createdAt: now, tables: data }));
console.log(`Backup written: ${file} (${tables.length} tables)`);
await db.close();
