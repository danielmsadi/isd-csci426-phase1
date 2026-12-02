/**
 * Writes a consistent copy of the live database, safe to run while the site is up.
 *
 *   npm run backup            -> server/data/backups/university-YYYY-MM-DD-HHMM.db
 *
 * Schedule it daily (cron / Task Scheduler) and copy the backups off the server.
 */
import fs from "node:fs";
import path from "node:path";
import { config } from "../config.js";
import { db } from "./index.js";

const dir = process.env.BACKUP_DIR || path.join(path.dirname(config.dbFile), "backups");
fs.mkdirSync(dir, { recursive: true });
const now = new Date().toISOString();
const stamp = `${now.slice(0, 10)}-${now.slice(11, 13)}${now.slice(14, 16)}`;
const file = path.join(dir, `university-${stamp}.db`);
db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
console.log(`Backup written: ${file}`);
