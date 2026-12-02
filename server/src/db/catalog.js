/**
 * Loads the official academic catalog: schools, programs, courses,
 * prerequisites and study plans. The data comes from the university's
 * published program documents (extracted into data/*.json) and its
 * published tuition rates per credit.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deriveOfferedTerms, one, run, transaction } from "./index.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const programsJson = JSON.parse(fs.readFileSync(path.join(here, "data/programs.json"), "utf8"));
const curricula = JSON.parse(fs.readFileSync(path.join(here, "data/curricula.json"), "utf8"));

// id, name, short name, intro, focus, undergraduate rate, graduate rate (USD per credit)
const SCHOOLS = [
  ["arts-sciences", "School of Arts & Sciences", "Arts & Sciences", "Connect creative expression, scientific discovery and digital thinking.", "Science · Creativity · Technology", 169, 190],
  ["business", "School of Business", "Business", "Find your direction in management, markets and the business of tomorrow.", "Management · Finance · Strategy", 179, 225],
  ["education", "School of Education", "Education", "Explore learning, language and the possibilities of teaching.", "Teaching · Language · Leadership", 169, 190],
  ["engineering", "School of Engineering", "Engineering", "Explore the systems, technologies and structures that shape our world.", "Computing · Energy · Design", 215, 285],
  ["pharmacy", "School of Pharmacy", "Pharmacy", "Explore pharmaceutical education and the science behind patient care.", "Pharmaceutical Science · Practice", 299, 299],
];


/** Published per-credit rates that differ from the school's default. */
function creditRate(p, rates) {
  if (/computer-science|information-technology/.test(p.id)) return p.level === "Graduate" ? 285 : 215;
  if (p.id.endsWith("food-technology")) return 240;
  if (p.id.endsWith("science-in-mathematics")) return 190;
  if (p.school === "pharmacy") return 299;
  return rates[p.school][p.level];
}

export const catalogLoaded = () => Boolean(one("SELECT 1 FROM programs LIMIT 1"));

/** Inserts the catalog. Expects empty catalog tables. */
export function loadCatalog() {
  transaction(() => {
  // ── schools, programs, courses ──
  for (const s of SCHOOLS) run("INSERT INTO schools VALUES (?, ?, ?, ?, ?, ?, ?)", ...s);
  const rates = Object.fromEntries(SCHOOLS.map((s) => [s[0], { Undergraduate: s[5], Diploma: s[5], Graduate: s[6] }]));

  const courseRows = new Map();
  const addCourse = (c) => {
    if (!c?.code) return;
    const code = c.code.trim().toUpperCase();
    if (!courseRows.has(code)) courseRows.set(code, { ...c, code });
  };
  for (const p of programsJson) {
    const cur = curricula[p.id];
    cur?.courses.forEach(addCourse);
    cur?.plan.forEach((t) => t.courses.forEach(addCourse));
  }
  for (const c of courseRows.values()) {
    run("INSERT INTO courses (code, name, credits, department, description) VALUES (?, ?, ?, ?, ?)",
      c.code, c.name, Number(c.credits) || 0, c.code.replace(/\d.*/, ""), c.description || null);
  }
  for (const c of courseRows.values()) {
    const prereqs = new Set(String(c.prerequisites || "").split(/[-,\s]+/).map((x) => x.trim().toUpperCase()).filter(Boolean));
    for (const p of prereqs) if (p !== c.code && courseRows.has(p)) run("INSERT OR IGNORE INTO course_prerequisites VALUES (?, ?)", c.code, p);
  }

  for (const p of programsJson) {
    const cur = curricula[p.id] || { courses: [], plan: [] };
    const rate = creditRate(p, rates);
    run("INSERT INTO programs VALUES (?, ?, ?, ?, ?, ?, ?, ?)", p.id, p.school, p.name, cur.degree || null, p.level, p.credits, rate, cur.description || null);
    for (const c of cur.courses) {
      if (c.code) run("INSERT OR IGNORE INTO program_courses VALUES (?, ?, ?)", p.id, c.code.toUpperCase(), c.category || "Major Requirements");
    }
    cur.plan.forEach((term, i) => {
      const label = `${term.year} · ${term.semester.replace(" Semester", "")}`;
      for (const c of term.courses) {
        if (c.code) run("INSERT OR IGNORE INTO program_courses VALUES (?, ?, ?)", p.id, c.code.toUpperCase(), "Major Requirements");
        run("INSERT INTO program_plan (program_id, term_no, term_label, course_code, title, credits) VALUES (?, ?, ?, ?, ?, ?)",
          p.id, i + 1, label, c.code ? c.code.toUpperCase() : null, c.name, Number(c.credits) || 3);
      }
    });
  }

  });
  deriveOfferedTerms();
}
