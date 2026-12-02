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

/**
 * Sets each course's usual terms from the official study plans: a course placed in
 * a Fall term of any plan is offered in Fall, and so on. Courses that appear in no
 * plan (mostly electives) default to Fall and Spring. The registrar can edit these.
 */
export function deriveOfferedTerms(database = db) {
  const rows = database
    .prepare("SELECT course_code AS code, term_label FROM program_plan WHERE course_code IS NOT NULL")
    .all();
  const terms = new Map();
  for (const r of rows) {
    const term = ["Fall", "Spring", "Summer"].find((t) => r.term_label.includes(t));
    if (!term) continue;
    if (!terms.has(r.code)) terms.set(r.code, new Set());
    terms.get(r.code).add(term);
  }
  const update = database.prepare("UPDATE courses SET offered_terms = ? WHERE code = ?");
  for (const [code, set] of terms) update.run(["Fall", "Spring", "Summer"].filter((t) => set.has(t)).join(","), code);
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
  if (!db.prepare("PRAGMA table_info(courses)").all().some((c) => c.name === "offered_terms")) {
    db.exec("ALTER TABLE courses ADD COLUMN offered_terms TEXT NOT NULL DEFAULT 'Fall,Spring'");
    deriveOfferedTerms(db);
  }
  if (!db.prepare("PRAGMA table_info(semesters)").all().some((c) => c.name === "term")) {
    db.exec("ALTER TABLE semesters ADD COLUMN term TEXT NOT NULL DEFAULT 'Fall'");
    db.exec(`UPDATE semesters SET term = CASE WHEN name LIKE '%Spring%' THEN 'Spring' WHEN name LIKE '%Summer%' THEN 'Summer' ELSE 'Fall' END`);
  }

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
