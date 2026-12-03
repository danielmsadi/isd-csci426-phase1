import { Router } from "express";
import { all, one } from "../db/index.js";
import { notFound } from "../lib/http.js";
import { CAMPUSES, currentSemester } from "../lib/academic.js";

const router = Router();

router.get("/overview", async (_req, res) => {
  const counts = await one(
    `SELECT (SELECT COUNT(*) FROM schools) AS schools,
            (SELECT COUNT(*) FROM programs) AS programs,
            (SELECT COUNT(*) FROM courses) AS courses,
            (SELECT COUNT(*) FROM students WHERE status = 'active') AS students`,
  );
  res.json({
    counts,
    semester: await currentSemester(),
    announcements: await all("SELECT * FROM announcements WHERE audience IN ('all','public') ORDER BY created_at DESC LIMIT 4"),
  });
});

router.get("/schools", async (_req, res) => {
  res.json(
    await all(
      `SELECT s.*, COUNT(p.id) AS program_count FROM schools s
         LEFT JOIN programs p ON p.school_id = s.id GROUP BY s.id ORDER BY s.name`,
    ),
  );
});

router.get("/programs", async (req, res) => {
  const { school, level, q } = req.query;
  const where = [];
  const params = [];
  if (school) (where.push("p.school_id = ?"), params.push(school));
  if (level) (where.push("p.level = ?"), params.push(level));
  if (q) (where.push("p.name ILIKE ?"), params.push(`%${q}%`));
  res.json(
    await all(
      `SELECT p.id, p.name, p.degree, p.level, p.credits, p.credit_rate, p.school_id,
              s.short_name AS school_name
         FROM programs p JOIN schools s ON s.id = p.school_id
        ${where.length ? "WHERE " + where.join(" AND ") : ""}
        ORDER BY p.level DESC, p.name`,
      ...params,
    ),
  );
});

router.get("/programs/:id", async (req, res) => {
  const program = await one(
    `SELECT p.*, s.name AS school_name, s.short_name AS school_short
       FROM programs p JOIN schools s ON s.id = p.school_id WHERE p.id = ?`,
    req.params.id,
  );
  if (!program) throw notFound("Program");
  const courses = await all(
    `SELECT pc.category, c.code, c.name, c.credits, c.description,
            (SELECT string_agg(prereq_code, ', ' ORDER BY prereq_code) FROM course_prerequisites cp WHERE cp.course_code = c.code) AS prerequisites
       FROM program_courses pc JOIN courses c ON c.code = pc.course_code
      WHERE pc.program_id = ? ORDER BY pc.category, c.code`,
    program.id,
  );
  const plan = await all(
    "SELECT term_no, term_label, course_code AS code, title, credits FROM program_plan WHERE program_id = ? ORDER BY term_no, id",
    program.id,
  );
  res.json({ program, courses, plan });
});

router.get("/courses", async (req, res) => {
  const { q = "", department = "", page = "1" } = req.query;
  const size = 24;
  const offset = (Math.max(Number(page) || 1, 1) - 1) * size;
  const filter = "WHERE (c.code ILIKE ? OR c.name ILIKE ?) AND (? = '' OR c.department = ?)";
  const params = [`%${q}%`, `%${q}%`, department, department];
  const { total } = await one(`SELECT COUNT(*) AS total FROM courses c ${filter}`, ...params);
  const items = await all(
    `SELECT c.*, (SELECT string_agg(prereq_code, ', ' ORDER BY prereq_code) FROM course_prerequisites cp WHERE cp.course_code = c.code) AS prerequisites,
            (SELECT COUNT(*) FROM program_courses pc WHERE pc.course_code = c.code) AS program_count
       FROM courses c ${filter} ORDER BY c.code LIMIT ? OFFSET ?`,
    ...params,
    size,
    offset,
  );
  const departments = await all("SELECT department, COUNT(*) AS count FROM courses GROUP BY department ORDER BY department");
  res.json({ items, total, page: Number(page) || 1, pages: Math.ceil(total / size), departments });
});

router.get("/campuses", (_req, res) => res.json(CAMPUSES));

router.get("/tuition", async (_req, res) => {
  res.json(await all("SELECT id, name, rate_undergrad, rate_graduate FROM schools ORDER BY name"));
});

export default router;
