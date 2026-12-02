import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { config } from "../config.js";

const here = path.dirname(fileURLToPath(import.meta.url));

export function openDatabase(file = config.dbFile) {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  db.exec(fs.readFileSync(path.join(here, "schema.sql"), "utf8"));
  migrate(db);
  return db;
}

/** Brings databases created by an older version up to the current schema. */
function migrate(db) {
  const addColumn = (table, column, definition) => {
    const exists = db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column);
    if (!exists) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  };
  addColumn("users", "must_change_password", "INTEGER NOT NULL DEFAULT 0");
  addColumn("users", "session_version", "INTEGER NOT NULL DEFAULT 0");
  addColumn("enrollments", "credit_rate", "REAL");
  addColumn("enrollments", "aid_percent", "INTEGER");

  // Tuition terms are frozen on each registration, so a later change of major,
  // tuition rate or aid never rewrites a past semester's bill.
  db.exec(`
    CREATE TRIGGER IF NOT EXISTS enrollment_price AFTER INSERT ON enrollments
    WHEN NEW.credit_rate IS NULL OR NEW.aid_percent IS NULL
    BEGIN
      UPDATE enrollments SET
        credit_rate = COALESCE(NEW.credit_rate, (SELECT p.credit_rate FROM students s JOIN programs p ON p.id = s.program_id WHERE s.user_id = NEW.student_id)),
        aid_percent = COALESCE(NEW.aid_percent, (SELECT aid_percent FROM students WHERE user_id = NEW.student_id))
      WHERE id = NEW.id;
    END;
  `);
  db.exec(`
    UPDATE enrollments SET
      credit_rate = (SELECT p.credit_rate FROM students s JOIN programs p ON p.id = s.program_id WHERE s.user_id = enrollments.student_id),
      aid_percent = (SELECT aid_percent FROM students WHERE user_id = enrollments.student_id)
    WHERE credit_rate IS NULL OR aid_percent IS NULL;
  `);
}

export const db = openDatabase();

/** Run `fn` inside a transaction; roll back if it throws. */
export function transaction(fn) {
  db.exec("BEGIN");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

/** Small helpers so route code stays readable. */
export const one = (sql, ...params) => db.prepare(sql).get(...params) ?? null;
export const all = (sql, ...params) => db.prepare(sql).all(...params);
export const run = (sql, ...params) => db.prepare(sql).run(...params);
