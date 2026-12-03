import { Router } from "express";
import { z } from "zod";
import { all, one, run, transaction } from "../db/index.js";
import {
  academicSummary,
  currentSemester,
  degreeAudit,
  getHistory,
  getStudent,
  approvedOverrides,
  missingPrerequisites,
  overlaps,
  prerequisiteMap,
  programCourseMap,
  recommendCourses,
} from "../lib/academic.js";
import { financeSummary } from "../lib/finance.js";
import { HttpError, badRequest, notFound, parse, today } from "../lib/http.js";
import { WEIGHTS } from "../lib/grades.js";
import { graduationPlan } from "../lib/planner.js";
import { audit } from "../lib/audit.js";

const router = Router();

router.use(async (req, _res, next) => {
  req.student = await getStudent(req.user.id);
  if (!req.student) return next(notFound("Student record"));
  next();
});

const scheduleOf = (history, semesterId) =>
  history
    .filter((h) => h.semester_id === semesterId && h.status === "registered")
    .map(({ id, code, name, credits, section_no, days, start_time, end_time, room, instructor, section_id }) => ({
      id, code, name, credits, section_no, days, start_time, end_time, room, instructor, section_id,
    }));

router.get("/dashboard", async (req, res) => {
  const student = req.student;
  const semester = await currentSemester();
  const history = await getHistory(student.id);
  const summary = await academicSummary(student, history);
  const finance = await financeSummary(student);
  const current = finance.statements.find((s) => s.semesterId === semester?.id);
  res.json({
    student,
    semester,
    summary: { ...summary, passed: undefined, current: undefined },
    schedule: scheduleOf(history, semester?.id),
    finance: {
      balance: finance.balance,
      overdue: finance.overdue,
      hold: finance.hold,
      nextInstallment: current?.installments.find((i) => i.balance > 0) || null,
    },
    pendingRequests: (await one("SELECT COUNT(*) AS n FROM requests WHERE student_id = ? AND status = 'pending'", student.id)).n,
    announcements: await all("SELECT * FROM announcements WHERE audience IN ('all','students') ORDER BY created_at DESC LIMIT 5"),
  });
});

router.get("/profile", async (req, res) => res.json(req.student));

router.patch("/profile", async (req, res) => {
  const data = parse(
    z.object({
      phone: z.string().trim().max(30).optional(),
      address: z.string().trim().max(200).optional(),
    }),
    req.body,
  );
  if (data.phone !== undefined) await run("UPDATE users SET phone = ? WHERE id = ?", data.phone, req.student.id);
  if (data.address !== undefined) await run("UPDATE students SET address = ? WHERE user_id = ?", data.address, req.student.id);
  res.json(await getStudent(req.student.id));
});

// ───────────── Registration ─────────────

async function registrationContext(student) {
  const semester = await currentSemester();
  const history = await getHistory(student.id);
  const summary = await academicSummary(student, history);
  return {
    semester,
    summary,
    program: await programCourseMap(student.program_id),
    prereqs: await prerequisiteMap(),
    overrides: await approvedOverrides(student.id),
    schedule: scheduleOf(history, semester?.id),
    finance: await financeSummary(student),
  };
}

/** Returns null when the student may register in `section`, otherwise the reason. */
function blockReason(student, section, ctx) {
  const { semester, summary, program, prereqs, overrides, schedule, finance } = ctx;
  const now = today();
  if (!semester || section.semester_id !== semester.id) return "This section is not part of the current semester.";
  if (now < semester.registration_start) return `Registration opens on ${semester.registration_start}.`;
  if (now > semester.registration_end) return "Registration for this semester is closed.";
  if (student.status !== "active") return "Your student account is not active.";
  if (finance.hold && !finance.registrationOverride) return "You have an overdue balance. Settle it with the finance office to register.";
  if (section.status !== "open") return "This section is closed.";
  const override = overrides.has(section.course_code);
  if (!program.has(section.course_code) && !override) return "This course is not part of your program. Submit a course override request.";
  if (summary.passed.has(section.course_code)) return "You have already passed this course.";
  if (schedule.some((s) => s.code === section.course_code)) return "You are already registered in this course.";
  const missing = missingPrerequisites(section.course_code, summary.passed, program, prereqs);
  if (missing.length && !override) return `Missing prerequisite${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}.`;
  if (section.enrolled >= section.capacity) return "This section is full.";
  const clash = schedule.find((s) => overlaps(s, section));
  if (clash) return `Time conflict with ${clash.code} (${clash.days} ${clash.start_time}–${clash.end_time}).`;
  if (summary.currentCredits + section.credits > semester.max_credits)
    return `This would exceed the ${semester.max_credits}-credit limit.`;
  return null;
}

const sectionQuery = `
  SELECT sec.*, c.name, c.credits, c.department, i.name AS instructor,
         (SELECT COUNT(*) FROM enrollments e WHERE e.section_id = sec.id AND e.status = 'registered') AS enrolled
    FROM sections sec JOIN courses c ON c.code = sec.course_code
    LEFT JOIN instructors i ON i.id = sec.instructor_id`;

router.get("/offerings", async (req, res) => {
  const ctx = await registrationContext(req.student);
  if (!ctx.semester) return res.json({ semester: null, courses: [] });
  const q = String(req.query.q || "").trim();
  const scope = req.query.scope === "all" ? "all" : "program";
  const rows = (await all(
    `${sectionQuery} WHERE sec.semester_id = ? AND sec.status != 'cancelled'
       AND (c.code ILIKE ? OR c.name ILIKE ?)
     ORDER BY sec.course_code, sec.section_no`,
    ctx.semester.id,
    `%${q}%`,
    `%${q}%`,
  )).filter((s) => scope === "all" || ctx.program.has(s.course_code));

  const courses = new Map();
  for (const s of rows.slice(0, 600)) {
    const course = courses.get(s.course_code) || {
      code: s.course_code,
      name: s.name,
      credits: s.credits,
      category: ctx.program.get(s.course_code)?.category || "Outside your program",
      completed: ctx.summary.passed.has(s.course_code),
      registered: ctx.schedule.some((x) => x.code === s.course_code),
      sections: [],
    };
    course.sections.push({
      id: s.id,
      section_no: s.section_no,
      instructor: s.instructor,
      room: s.room,
      days: s.days,
      start_time: s.start_time,
      end_time: s.end_time,
      capacity: s.capacity,
      seatsLeft: s.capacity - s.enrolled,
      blocked: blockReason(req.student, s, ctx),
    });
    courses.set(s.course_code, course);
  }
  res.json({
    semester: ctx.semester,
    credits: ctx.summary.currentCredits,
    hold: ctx.finance.hold && !ctx.finance.registrationOverride,
    schedule: ctx.schedule,
    courses: [...courses.values()],
  });
});

router.post("/enrollments", async (req, res) => {
  const { sectionId } = parse(z.object({ sectionId: z.coerce.number().int().positive() }), req.body);
  const enrollment = await transaction(async () => {
    const section = await one(`${sectionQuery} WHERE sec.id = ?`, sectionId);
    if (!section) throw notFound("Section");
    const reason = blockReason(req.student, section, await registrationContext(req.student));
    if (reason) throw new HttpError(409, reason);
    const existing = await one("SELECT id FROM enrollments WHERE student_id = ? AND section_id = ?", req.student.id, sectionId);
    if (existing) {
      await run(
        "UPDATE enrollments SET status = 'registered', credit_rate = ?, aid_percent = ?, created_at = now() WHERE id = ?",
        req.student.credit_rate, req.student.aid_percent, existing.id,
      );
      return existing.id;
    }
    return Number((await run("INSERT INTO enrollments (student_id, section_id) VALUES (?, ?)", req.student.id, sectionId)).lastInsertRowid);
  });
  res.status(201).json({ id: enrollment, message: "Registered successfully." });
});

// The planner's suggestion for this semester: exact sections, clash-free, within the credit limit.
router.get("/recommendation", async (req, res) => {
  const semester = await currentSemester();
  const ctx = await registrationContext(req.student);
  const open = Boolean(semester && today() >= semester.registration_start && today() <= semester.registration_end);
  res.json({
    semester,
    open,
    hold: ctx.finance.hold && !ctx.finance.registrationOverride,
    ...(await recommendCourses(req.student)),
  });
});

// Registers several sections at once (used by "Register all"). Each one is checked like a single registration.
router.post("/enrollments/batch", async (req, res) => {
  const { sectionIds } = parse(z.object({ sectionIds: z.array(z.coerce.number().int().positive()).min(1).max(12) }), req.body);
  const results = [];
  for (const sectionId of sectionIds) {
    const result = await transaction(async () => {
      const section = await one(`${sectionQuery} WHERE sec.id = ?`, sectionId);
      if (!section) return { sectionId, ok: false, message: "Section not found." };
      const reason = blockReason(req.student, section, await registrationContext(req.student));
      if (reason) return { sectionId, code: section.course_code, ok: false, message: reason };
      const existing = await one("SELECT id FROM enrollments WHERE student_id = ? AND section_id = ?", req.student.id, sectionId);
      if (existing) {
        await run(
          "UPDATE enrollments SET status = 'registered', credit_rate = ?, aid_percent = ?, created_at = now() WHERE id = ?",
          req.student.credit_rate, req.student.aid_percent, existing.id,
        );
      } else {
        await run("INSERT INTO enrollments (student_id, section_id) VALUES (?, ?)", req.student.id, sectionId);
      }
      return { sectionId, code: section.course_code, ok: true };
    });
    results.push(result);
  }
  const done = results.filter((r) => r.ok).length;
  res.status(done ? 201 : 409).json({
    results,
    message: done === results.length ? `Registered in ${done} course${done > 1 ? "s" : ""}.` : `${done} of ${results.length} registered. ${results.find((r) => !r.ok)?.message}`,
  });
});

router.get("/plan", async (req, res) => {
  res.json(await graduationPlan(req.student, { includeSummer: req.query.summer !== "0" }));
});

router.delete("/enrollments/:id", async (req, res) => {
  const row = await one(
    `SELECT e.*, sec.semester_id FROM enrollments e JOIN sections sec ON sec.id = e.section_id
      WHERE e.id = ? AND e.student_id = ?`,
    req.params.id,
    req.student.id,
  );
  if (!row || row.status !== "registered") throw notFound("Registration");
  const semester = await currentSemester();
  if (row.semester_id !== semester?.id) throw badRequest("Only current-semester courses can be dropped.");
  if (today() > semester.drop_deadline) throw new HttpError(409, `The drop deadline (${semester.drop_deadline}) has passed.`);
  await run("UPDATE enrollments SET status = 'dropped' WHERE id = ?", row.id);
  await audit(req, "enrollment.drop", row.section_id);
  res.json({ message: "Course dropped. The tuition charge was fully reversed." });
});

router.get("/schedule", async (req, res) => {
  const semester = await currentSemester();
  res.json({ semester, schedule: scheduleOf(await getHistory(req.student.id), semester?.id) });
});

// ───────────── Records ─────────────

router.get("/grades", async (req, res) => {
  const finance = await financeSummary(req.student);
  if (finance.hold) {
    return res.json({ restricted: true, message: "Grades are hidden while you have an overdue balance.", semesters: [] });
  }
  const history = await getHistory(req.student.id);
  const summary = await academicSummary(req.student, history);
  const semesters = new Map();
  for (const h of history) {
    const s = semesters.get(h.semester_id) || { id: h.semester_id, name: h.semester, courses: [] };
    s.courses.push({
      code: h.code,
      name: h.name,
      credits: h.credits,
      status: h.status,
      instructor: h.instructor,
      ...(h.published
        ? { coursework: h.coursework, midterm: h.midterm, final: h.final, letter: h.letter_grade, points: h.grade_points }
        : { letter: null }),
    });
    semesters.set(h.semester_id, s);
  }
  for (const s of semesters.values()) {
    const graded = s.courses.filter((c) => c.points !== undefined && c.points !== null);
    const credits = graded.reduce((n, c) => n + c.credits, 0);
    s.gpa = credits ? Math.round((graded.reduce((n, c) => n + c.points * c.credits, 0) / credits) * 100) / 100 : null;
    s.credits = s.courses.reduce((n, c) => n + c.credits, 0);
  }
  res.json({
    restricted: false,
    weights: WEIGHTS,
    gpa: summary.gpa,
    standing: summary.standing,
    earnedCredits: summary.earnedCredits,
    semesters: [...semesters.values()],
  });
});

router.get("/degree", async (req, res) => res.json(await degreeAudit(req.student)));

router.get("/finance", async (req, res) => res.json(await financeSummary(req.student)));

// ───────────── Requests ─────────────

const requestSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("major_change"), programId: z.string().min(1), reason: z.string().trim().min(10, "Explain your reason in at least 10 characters.") }),
  z.object({ type: z.literal("course_override"), courseCode: z.string().trim().toUpperCase().min(3), reason: z.string().trim().min(10, "Explain your reason in at least 10 characters.") }),
  z.object({ type: z.literal("financial_aid"), percent: z.coerce.number().int().min(5).max(100), reason: z.string().trim().min(10, "Explain your reason in at least 10 characters.") }),
]);

router.get("/requests", async (req, res) => {
  res.json((await all("SELECT * FROM requests WHERE student_id = ? ORDER BY created_at DESC, id DESC", req.student.id)).map(withDetails));
});

router.post("/requests", async (req, res) => {
  const data = parse(requestSchema, req.body);
  const pending = await one("SELECT 1 FROM requests WHERE student_id = ? AND type = ? AND status = 'pending'", req.student.id, data.type);
  if (pending) throw new HttpError(409, "You already have a pending request of this type.");
  let details;
  if (data.type === "major_change") {
    const program = await one("SELECT id, name FROM programs WHERE id = ?", data.programId);
    if (!program) throw notFound("Program");
    if (program.id === req.student.program_id) throw badRequest("You are already enrolled in this program.");
    details = { programId: program.id, programName: program.name };
  } else if (data.type === "course_override") {
    const course = await one("SELECT code, name FROM courses WHERE code = ?", data.courseCode);
    if (!course) throw notFound("Course");
    details = { courseCode: course.code, courseName: course.name };
  } else {
    details = { percent: data.percent };
  }
  const id = (await run(
    "INSERT INTO requests (student_id, type, details, reason) VALUES (?, ?, ?, ?)",
    req.student.id,
    data.type,
    JSON.stringify(details),
    data.reason,
  )).lastInsertRowid;
  res.status(201).json(withDetails(await one("SELECT * FROM requests WHERE id = ?", id)));
});

export const withDetails = (r) => ({ ...r, details: JSON.parse(r.details || "{}") });

export default router;
