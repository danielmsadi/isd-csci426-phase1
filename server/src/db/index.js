/**
 * PostgreSQL access layer.
 *
 *  - With DATABASE_URL set (Render, Railway, a local PostgreSQL server) it connects
 *    with node-postgres (`pg`).
 *  - Without it, it runs PGlite: the real PostgreSQL engine embedded in Node,
 *    stored in server/data/pgdata. Nothing to install for local development.
 *
 * Route code uses the same small helpers either way: one(), all(), run() and
 * transaction(). SQL is written with `?` placeholders, converted to $1, $2, ...
 */
import fs from "node:fs";
import path from "node:path";
import { AsyncLocalStorage } from "node:async_hooks";
import { fileURLToPath } from "node:url";
import { config } from "../config.js";

const here = path.dirname(fileURLToPath(import.meta.url));
export const SCHEMA = fs.readFileSync(path.join(here, "schema.sql"), "utf8");

// PostgreSQL type ids → JavaScript values the rest of the app expects.
const INT8 = 20;
const NUMERIC = 1700;
const DATE = 1082;
const TIMESTAMPTZ = 1184;
const PARSERS = {
  [INT8]: (v) => Number(v), // COUNT(*) and SUM(integer) are bigint
  [NUMERIC]: (v) => Number(v), // money and scores are NUMERIC
  [DATE]: (v) => v, // keep 'YYYY-MM-DD' strings
  [TIMESTAMPTZ]: (v) => new Date(v).toISOString(),
};

async function connect() {
  if (config.databaseUrl) {
    const { default: pg } = await import("pg");
    for (const [oid, parse] of Object.entries(PARSERS)) pg.types.setTypeParser(Number(oid), parse);
    const pool = new pg.Pool({
      connectionString: config.databaseUrl,
      ssl: config.databaseSsl ? { rejectUnauthorized: false } : undefined,
      max: 10,
    });
    return {
      kind: "postgres",
      query: async (sql, params) => {
        const r = await pool.query(sql, params);
        return { rows: r.rows, count: r.rowCount ?? 0 };
      },
      exec: (sql) => pool.query(sql),
      async transaction(fn) {
        const client = await pool.connect();
        const tx = {
          query: async (sql, params) => {
            const r = await client.query(sql, params);
            return { rows: r.rows, count: r.rowCount ?? 0 };
          },
        };
        try {
          await client.query("BEGIN");
          const result = await fn(tx);
          await client.query("COMMIT");
          return result;
        } catch (error) {
          await client.query("ROLLBACK").catch(() => {});
          throw error;
        } finally {
          client.release();
        }
      },
      close: () => pool.end(),
    };
  }

  const { PGlite } = await import("@electric-sql/pglite");
  const dir = config.dbDir;
  if (!dir.startsWith("memory://")) fs.mkdirSync(dir, { recursive: true });
  const lite = await PGlite.create(dir, { parsers: PARSERS });
  const wrap = (target) => ({
    query: async (sql, params) => {
      const r = await target.query(sql, params);
      return { rows: r.rows, count: r.affectedRows ?? r.rows.length };
    },
  });
  return {
    kind: "pglite",
    ...wrap(lite),
    exec: (sql) => lite.exec(sql),
    transaction: (fn) => lite.transaction((tx) => fn(wrap(tx))),
    close: () => lite.close(),
  };
}

export const db = await connect();
await db.exec(SCHEMA);

/** Drops every table and creates the schema again (used by the demo loader). */
export async function resetDatabase() {
  await db.exec("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await db.exec(SCHEMA);
}

// Queries inside transaction() run on the transaction's connection.
const currentTx = new AsyncLocalStorage();
const target = () => currentTx.getStore() ?? db;

/** Turns `?` placeholders (outside quoted strings) into PostgreSQL's $1, $2, ... */
export function toPg(sql) {
  let n = 0;
  let quoted = false;
  let out = "";
  for (const ch of sql) {
    if (ch === "'") quoted = !quoted;
    out += ch === "?" && !quoted ? `$${++n}` : ch;
  }
  return out;
}

const query = (sql, params) => target().query(toPg(sql), params);

/** First row or null. */
export const one = async (sql, ...params) => (await query(sql, params)).rows[0] ?? null;
/** All rows. */
export const all = async (sql, ...params) => (await query(sql, params)).rows;
/** INSERT / UPDATE / DELETE. An INSERT returns the new row's id as lastInsertRowid. */
export async function run(sql, ...params) {
  const isInsert = /^\s*INSERT/i.test(sql) && !/RETURNING/i.test(sql);
  const r = await query(isInsert ? `${sql} RETURNING *` : sql, params);
  return { changes: r.count, lastInsertRowid: r.rows[0]?.id ?? null, row: r.rows[0] ?? null };
}

/** Inserts many rows with a few multi-row statements (fast catalog loading). */
export async function insertMany(table, columns, rows, suffix = "") {
  const size = 500;
  for (let i = 0; i < rows.length; i += size) {
    const chunk = rows.slice(i, i + size);
    const values = chunk.map((_, r) => `(${columns.map((__, c) => `$${r * columns.length + c + 1}`).join(", ")})`);
    await target().query(`INSERT INTO ${table} (${columns.join(", ")}) VALUES ${values.join(", ")} ${suffix}`, chunk.flat());
  }
}

/** Runs `fn` inside a transaction; everything is rolled back if it throws. */
export async function transaction(fn) {
  if (currentTx.getStore()) return fn(); // already inside one
  return db.transaction((tx) => currentTx.run(tx, fn));
}

/**
 * Sets each course's usual terms from the official study plans: a course placed in
 * a Fall term of any plan is offered in Fall, and so on. Courses that appear in no
 * plan (mostly electives) default to Fall and Spring. The registrar can edit these.
 */
export async function deriveOfferedTerms() {
  await run(`
    UPDATE courses c SET offered_terms = t.terms
      FROM (
        SELECT course_code,
               concat_ws(',',
                 CASE WHEN bool_or(term_label LIKE '%Fall%') THEN 'Fall' END,
                 CASE WHEN bool_or(term_label LIKE '%Spring%') THEN 'Spring' END,
                 CASE WHEN bool_or(term_label LIKE '%Summer%') THEN 'Summer' END) AS terms
          FROM program_plan WHERE course_code IS NOT NULL GROUP BY course_code
      ) t
     WHERE t.course_code = c.code AND t.terms <> ''`);
}
