/**
 * Prepares a real installation without inventing any records.
 *
 *  - creates the PostgreSQL tables if they do not exist
 *  - loads the official catalog (schools, programs, courses, study plans) once
 *  - optionally creates the first administrator from ADMIN_EMAIL / ADMIN_PASSWORD
 *    (otherwise the first administrator is created on the website's /setup page)
 *
 * Safe to run more than once: existing data is never touched.
 *
 *   npm run db:setup
 */
import bcrypt from "bcryptjs";
import { db, one, run } from "./index.js";
import { catalogLoaded, loadCatalog } from "./catalog.js";

export async function ensureCatalog() {
  if (!(await catalogLoaded())) await loadCatalog();
}

export async function adminExists() {
  return Boolean(await one("SELECT 1 FROM users WHERE role = 'admin' LIMIT 1"));
}

export async function createAdmin({ email, password, firstName, lastName }) {
  const hash = await bcrypt.hash(password, 10);
  return Number(
    (await run("INSERT INTO users (email, password_hash, role, first_name, last_name) VALUES (?, ?, 'admin', ?, ?)",
      email.toLowerCase(), hash, firstName, lastName)).lastInsertRowid,
  );
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("setup.js")) {
  await ensureCatalog();
  const counts = await one("SELECT (SELECT COUNT(*) FROM programs) AS programs, (SELECT COUNT(*) FROM courses) AS courses");
  console.log(`Catalog ready: ${counts.programs} programs, ${counts.courses} courses.`);
  const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = process.env;
  if (await adminExists()) {
    console.log("An administrator account already exists.");
  } else if (email && password) {
    await createAdmin({ email, password, firstName: "System", lastName: "Administrator" });
    console.log(`Administrator created: ${email}`);
  } else {
    console.log("No administrator yet. Start the site and open /setup to create the first one.");
  }
  await db.close();
}
