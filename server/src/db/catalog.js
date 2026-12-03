/**
 * Loads the official academic catalog: schools, programs, courses,
 * prerequisites and study plans. The data comes from the university's
 * published program documents (extracted into data/*.json) and its
 * published tuition rates per credit.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deriveOfferedTerms, insertMany, one, transaction } from "./index.js";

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

export const catalogLoaded = async () => Boolean(await one("SELECT 1 FROM programs LIMIT 1"));

/** Inserts the catalog in one transaction. Expects empty catalog tables. */
export async function loadCatalog() {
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

  const prerequisites = [];
  for (const c of courseRows.values()) {
    const prereqs = new Set(String(c.prerequisites || "").split(/[-,\s]+/).map((x) => x.trim().toUpperCase()).filter(Boolean));
    for (const p of prereqs) if (p !== c.code && courseRows.has(p)) prerequisites.push([c.code, p]);
  }

  const programs = [];
  const programCourses = new Map(); // "program|course" -> row, first category wins
  const plan = [];
  for (const p of programsJson) {
    const cur = curricula[p.id] || { courses: [], plan: [] };
    programs.push([p.id, p.school, p.name, cur.degree || null, p.level, p.credits, creditRate(p, rates), cur.description || null]);
    const addProgramCourse = (code, category) => {
      const key = `${p.id}|${code}`;
      if (!programCourses.has(key)) programCourses.set(key, [p.id, code, category]);
    };
    for (const c of cur.courses) if (c.code) addProgramCourse(c.code.toUpperCase(), c.category || "Major Requirements");
    cur.plan.forEach((term, i) => {
      const label = `${term.year} · ${term.semester.replace(" Semester", "")}`;
      for (const c of term.courses) {
        if (c.code) addProgramCourse(c.code.toUpperCase(), "Major Requirements");
        plan.push([p.id, i + 1, label, c.code ? c.code.toUpperCase() : null, c.name, Number(c.credits) || 3]);
      }
    });
  }

  await transaction(async () => {
    await insertMany("schools", ["id", "name", "short_name", "description", "disciplines", "rate_undergrad", "rate_graduate"], SCHOOLS);
    await insertMany(
      "courses",
      ["code", "name", "credits", "department", "description"],
      [...courseRows.values()].map((c) => [c.code, c.name, Number(c.credits) || 0, c.code.replace(/\d.*/, ""), c.description || null]),
    );
    await insertMany("course_prerequisites", ["course_code", "prereq_code"], prerequisites, "ON CONFLICT DO NOTHING");
    await insertMany("programs", ["id", "school_id", "name", "degree", "level", "credits", "credit_rate", "description"], programs);
    await insertMany("program_courses", ["program_id", "course_code", "category"], [...programCourses.values()]);
    await insertMany("program_plan", ["program_id", "term_no", "term_label", "course_code", "title", "credits"], plan);
    await deriveOfferedTerms();
  });
}
