import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { all, one, run, transaction } from "../db/index.js";
import { academicSummary, currentSemester, getStudent } from "../lib/academic.js";
import { applyAidToCurrentSemester, financeSummary } from "../lib/finance.js";
import { letterFor, totalScore } from "../lib/grades.js";
import { HttpError, badRequest, notFound, parse, round2, today } from "../lib/http.js";
import { withDetails } from "./student.js";
import { audit } from "../lib/audit.js";

const router = Router();

// ───────────── Dashboard & lookups ─────────────

router.get("/dashboard", (_req, res) => {
  const semester = currentSemester();
  const counts = one(
    `SELECT (SELECT COUNT(*) FROM students WHERE status = 'active') AS students,
            (SELECT COUNT(*) FROM sections WHERE semester_id = ?) AS sections,
            (SELECT COUNT(*) FROM enrollments e JOIN sections s ON s.id = e.section_id
              WHERE s.semester_id = ? AND e.status = 'registered') AS registrations,
            (SELECT COUNT(*) FROM requests WHERE status = 'pending') AS pendingRequests,
            (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE semester_id = ?) AS paymentsThisSemester`,
    semester?.id ?? null,
    semester?.id ?? null,
    semester?.id ?? null,
  );
  const bySchool = all(
    `SELECT sc.short_name AS name, COUNT(st.user_id) AS students
       FROM schools sc LEFT JOIN programs p ON p.school_id = sc.id
       LEFT JOIN students st ON st.program_id = p.id AND st.status = 'active'
      GROUP BY sc.id ORDER BY students DESC`,
  );
  const fullest = all(
    `SELECT sec.id, sec.course_code, sec.section_no, sec.capacity, c.name,
            (SELECT COUNT(*) FROM enrollments e WHERE e.section_id = sec.id AND e.status = 'registered') AS enrolled
       FROM sections sec JOIN courses c ON c.code = sec.course_code
      WHERE sec.semester_id = ? ORDER BY enrolled * 1.0 / sec.capacity DESC LIMIT 6`,
    semester?.id ?? null,
  );
  const recentRequests = all(
    `SELECT r.*, u.first_name || ' ' || u.last_name AS student_name FROM requests r
       JOIN users u ON u.id = r.student_id WHERE r.status = 'pending' ORDER BY r.created_at DESC LIMIT 5`,
  ).map(withDetails);
  const recentPayments = all(
    `SELECT p.*, u.first_name || ' ' || u.last_name AS student_name FROM payments p
       JOIN users u ON u.id = p.student_id ORDER BY p.created_at DESC, p.id DESC LIMIT 5`,
  );
  res.json({ semester, counts, bySchool, fullest, recentRequests, recentPayments });
});

router.get("/lookups", (_req, res) => {
  res.json({
    programs: all("SELECT id, name, level, school_id FROM programs ORDER BY name"),
    instructors: all("SELECT id, name, department FROM instructors ORDER BY name"),
    semesters: all("SELECT id, name, is_current FROM semesters ORDER BY start_date DESC"),
    campuses: CAMPUSES,
  });
});

export const CAMPUSES = ["Beirut", "Bekaa", "Saida", "Nabatieh", "Tripoli", "Tyre", "Rayak", "Mount Lebanon", "Akkar"];

// ───────────── Students ─────────────

router.get("/students", (req, res) => {
  const { q = "", program = "", status = "" } = req.query;
  res.json(
    all(
      `SELECT u.id, u.email, u.first_name, u.last_name, s.student_no, s.campus, s.status,
              s.program_id, p.name AS program_name
         FROM students s JOIN users u ON u.id = s.user_id JOIN programs p ON p.id = s.program_id
        WHERE (u.first_name || ' ' || u.last_name LIKE ? OR s.student_no LIKE ? OR u.email LIKE ?)
          AND (? = '' OR s.program_id = ?) AND (? = '' OR s.status = ?)
        ORDER BY u.last_name, u.first_name LIMIT 200`,
      `%${q}%`, `%${q}%`, `%${q}%`, program, program, status, status,
    ),
  );
});

router.get("/students/:id", (req, res) => {
  const student = getStudent(Number(req.params.id));
  if (!student) throw notFound("Student");
  const summary = academicSummary(student);
  const finance = financeSummary(student);
  res.json({
    student,
    summary: { ...summary, passed: undefined, current: summary.current },
    finance,
    requests: all("SELECT * FROM requests WHERE student_id = ? ORDER BY created_at DESC", student.id).map(withDetails),
  });
});

const studentSchema = z.object({
  firstName: z.string().trim().min(2),
  lastName: z.string().trim().min(2),
  programId: z.string().min(1),
  campus: z.string().min(2),
  phone: z.string().trim().max(30).optional().default(""),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  gender: z.enum(["Female", "Male"]).optional().or(z.literal("")),
  nationality: z.string().trim().max(60).optional().default(""),
  address: z.string().trim().max(200).optional().default(""),
});

router.post("/students", (req, res) => {
  const data = parse(studentSchema, req.body);
  if (!one("SELECT 1 FROM programs WHERE id = ?", data.programId)) throw notFound("Program");
  const result = transaction(() => {
    // Student IDs: two-digit admission year + a running number, e.g. 27000001.
    const year = today().slice(2, 4);
    const { last } = one("SELECT MAX(student_no) AS last FROM students WHERE student_no LIKE ? AND length(student_no) = 8", `${year}%`);
    const studentNo = last ? String(Number(last) + 1) : `${year}000001`;
    const email = `${studentNo}@students.liu.edu.lb`;
    const tempPassword = `Liu-${crypto.randomBytes(5).toString("hex")}`;
    const userId = Number(
      run(
        "INSERT INTO users (email, password_hash, role, first_name, last_name, phone, must_change_password) VALUES (?, ?, 'student', ?, ?, ?, 1)",
        email, bcrypt.hashSync(tempPassword, 10), data.firstName, data.lastName, data.phone,
      ).lastInsertRowid,
    );
    run(
      `INSERT INTO students (user_id, student_no, program_id, campus, admission_semester_id, date_of_birth, gender, nationality, address)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      userId, studentNo, data.programId, data.campus, currentSemester()?.id ?? null,
      data.dateOfBirth || null, data.gender || null, data.nationality, data.address,
    );
    return { id: userId, studentNo, email, tempPassword };
  });
  audit(req, "student.create", result.studentNo, { email: result.email });
  res.status(201).json(result);
});

router.patch("/students/:id", (req, res) => {
  const id = Number(req.params.id);
  if (!getStudent(id)) throw notFound("Student");
  const data = parse(
    studentSchema.partial().extend({
      status: z.enum(["active", "suspended", "graduated"]).optional(),
      aidPercent: z.coerce.number().int().min(0).max(100).optional(),
      registrationOverride: z.boolean().optional(),
    }),
    req.body,
  );
  const userCols = { firstName: "first_name", lastName: "last_name", phone: "phone" };
  const studentCols = {
    programId: "program_id", campus: "campus", dateOfBirth: "date_of_birth", gender: "gender",
    nationality: "nationality", address: "address", status: "status", aidPercent: "aid_percent",
    registrationOverride: "registration_override",
  };
  transaction(() => {
    for (const [key, value] of Object.entries(data)) {
      if (value === undefined) continue;
      const v = typeof value === "boolean" ? Number(value) : value;
      if (userCols[key]) run(`UPDATE users SET ${userCols[key]} = ? WHERE id = ?`, v, id);
      if (studentCols[key]) run(`UPDATE students SET ${studentCols[key]} = ? WHERE user_id = ?`, v, id);
    }
    if (data.aidPercent !== undefined) applyAidToCurrentSemester(id, data.aidPercent);
  });
  audit(req, "student.update", getStudent(id).student_no, data);
  res.json(getStudent(id));
});

router.post("/students/:id/reset-password", (req, res) => {
  const id = Number(req.params.id);
  if (!getStudent(id)) throw notFound("Student");
  const tempPassword = `Liu-${crypto.randomBytes(5).toString("hex")}`;
  run(
    "UPDATE users SET password_hash = ?, must_change_password = 1, session_version = session_version + 1 WHERE id = ?",
    bcrypt.hashSync(tempPassword, 10), id,
  );
  audit(req, "student.reset-password", getStudent(id).student_no);
  res.json({ tempPassword });
});

// ───────────── Courses & sections ─────────────

router.get("/courses", (req, res) => {
  const q = String(req.query.q || "");
  res.json(
    all(
      `SELECT c.*, (SELECT GROUP_CONCAT(prereq_code, ', ') FROM course_prerequisites WHERE course_code = c.code) AS prerequisites,
              (SELECT COUNT(*) FROM sections s WHERE s.course_code = c.code AND s.semester_id = (SELECT id FROM semesters WHERE is_current = 1)) AS sections
         FROM courses c WHERE c.code LIKE ? OR c.name LIKE ? ORDER BY c.code LIMIT 100`,
      `%${q}%`, `%${q}%`,
    ),
  );
});

router.post("/courses", (req, res) => {
  const data = parse(
    z.object({
      code: z.string().trim().toUpperCase().regex(/^[A-Z]{3,5}\d{3}[A-Z]?$/, "Use a code like CSCI490."),
      name: z.string().trim().min(3),
      credits: z.coerce.number().int().min(0).max(12),
      description: z.string().trim().optional().default(""),
      prerequisites: z.array(z.string().trim().toUpperCase()).optional().default([]),
      offeredTerms: z.array(z.enum(["Fall", "Spring", "Summer"])).min(1).optional().default(["Fall", "Spring"]),
    }),
    req.body,
  );
  if (one("SELECT 1 FROM courses WHERE code = ?", data.code)) throw new HttpError(409, "A course with this code exists.");
  transaction(() => {
    run("INSERT INTO courses (code, name, credits, department, description, offered_terms) VALUES (?, ?, ?, ?, ?, ?)",
      data.code, data.name, data.credits, data.code.replace(/\d.*/, ""), data.description || null,
      ["Fall", "Spring", "Summer"].filter((t) => data.offeredTerms.includes(t)).join(","));
    for (const p of data.prerequisites) {
      if (!one("SELECT 1 FROM courses WHERE code = ?", p)) throw badRequest(`Unknown prerequisite ${p}.`);
      run("INSERT INTO course_prerequisites (course_code, prereq_code) VALUES (?, ?)", data.code, p);
    }
  });
  res.status(201).json(one("SELECT * FROM courses WHERE code = ?", data.code));
});

router.patch("/courses/:code", (req, res) => {
  const course = one("SELECT * FROM courses WHERE code = ?", req.params.code);
  if (!course) throw notFound("Course");
  const data = parse(
    z.object({
      name: z.string().trim().min(3).optional(),
      credits: z.coerce.number().int().min(0).max(12).optional(),
      description: z.string().trim().optional(),
      offeredTerms: z.array(z.enum(["Fall", "Spring", "Summer"])).min(1, "Pick at least one term.").optional(),
    }),
    req.body,
  );
  const terms = data.offeredTerms ? ["Fall", "Spring", "Summer"].filter((t) => data.offeredTerms.includes(t)).join(",") : course.offered_terms;
  run(
    "UPDATE courses SET name = ?, credits = ?, description = ?, offered_terms = ? WHERE code = ?",
    data.name ?? course.name, data.credits ?? course.credits, data.description ?? course.description, terms, course.code,
  );
  res.json(one("SELECT * FROM courses WHERE code = ?", course.code));
});

const sectionSelect = `
  SELECT sec.*, c.name AS course_name, c.credits, i.name AS instructor,
         (SELECT COUNT(*) FROM enrollments e WHERE e.section_id = sec.id AND e.status IN ('registered','completed')) AS enrolled,
         (SELECT COUNT(*) FROM enrollments e WHERE e.section_id = sec.id AND e.published = 1) AS published
    FROM sections sec JOIN courses c ON c.code = sec.course_code
    LEFT JOIN instructors i ON i.id = sec.instructor_id`;

router.get("/sections", (req, res) => {
  const semesterId = Number(req.query.semester) || currentSemester()?.id;
  if (!semesterId) return res.json([]);
  const q = String(req.query.q || "");
  res.json(
    all(
      `${sectionSelect} WHERE sec.semester_id = ? AND (sec.course_code LIKE ? OR c.name LIKE ? OR i.name LIKE ?)
       ORDER BY sec.course_code, sec.section_no LIMIT 300`,
      semesterId, `%${q}%`, `%${q}%`, `%${q}%`,
    ),
  );
});

const time = z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM");
const sectionSchema = z
  .object({
    courseCode: z.string().trim().toUpperCase(),
    sectionNo: z.string().trim().min(1).max(4),
    instructorId: z.coerce.number().int().positive().nullable().optional(),
    room: z.string().trim().max(40).optional().default(""),
    days: z.string().regex(/^[MTWRFS]{1,6}$/, "Use day letters like MW or TR."),
    startTime: time,
    endTime: time,
    capacity: z.coerce.number().int().min(1).max(300),
    status: z.enum(["open", "closed", "cancelled"]).optional().default("open"),
  })
  .refine((s) => s.startTime < s.endTime, { message: "End time must be after start time.", path: ["endTime"] });

function assertRoomFree(semesterId, data, ignoreId = 0) {
  if (!data.room) return;
  const clash = all(
    "SELECT * FROM sections WHERE semester_id = ? AND room = ? AND id != ? AND status != 'cancelled'",
    semesterId, data.room, ignoreId,
  ).find((s) => [...data.days].some((d) => s.days.includes(d)) && data.startTime < s.end_time && s.start_time < data.endTime);
  if (clash) throw new HttpError(409, `Room ${data.room} is already used by ${clash.course_code}-${clash.section_no} at that time.`);
}

router.post("/sections", (req, res) => {
  const data = parse(sectionSchema, req.body);
  const semester = req.body.semesterId
    ? one("SELECT * FROM semesters WHERE id = ?", Number(req.body.semesterId))
    : currentSemester();
  if (!semester) throw badRequest("Create a semester first (Settings → Semesters).");
  if (!one("SELECT 1 FROM courses WHERE code = ?", data.courseCode)) throw notFound("Course");
  if (one("SELECT 1 FROM sections WHERE semester_id = ? AND course_code = ? AND section_no = ?", semester.id, data.courseCode, data.sectionNo))
    throw new HttpError(409, "This section number already exists for the course.");
  assertRoomFree(semester.id, data);
  const id = run(
    `INSERT INTO sections (semester_id, course_code, section_no, instructor_id, room, days, start_time, end_time, capacity, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    semester.id, data.courseCode, data.sectionNo, data.instructorId ?? null, data.room, data.days,
    data.startTime, data.endTime, data.capacity, data.status,
  ).lastInsertRowid;
  res.status(201).json(one(`${sectionSelect} WHERE sec.id = ?`, id));
});

router.patch("/sections/:id", (req, res) => {
  const section = one(`${sectionSelect} WHERE sec.id = ?`, req.params.id);
  if (!section) throw notFound("Section");
  const data = parse(sectionSchema, {
    courseCode: section.course_code, sectionNo: section.section_no, instructorId: section.instructor_id,
    room: section.room, days: section.days, startTime: section.start_time, endTime: section.end_time,
    capacity: section.capacity, status: section.status, ...req.body,
  });
  if (data.capacity < section.enrolled) throw badRequest(`Capacity cannot be below the ${section.enrolled} enrolled students.`);
  assertRoomFree(section.semester_id, data, section.id);
  run(
    `UPDATE sections SET section_no = ?, instructor_id = ?, room = ?, days = ?, start_time = ?, end_time = ?, capacity = ?, status = ?
      WHERE id = ?`,
    data.sectionNo, data.instructorId ?? null, data.room, data.days, data.startTime, data.endTime, data.capacity, data.status, section.id,
  );
  res.json(one(`${sectionSelect} WHERE sec.id = ?`, section.id));
});

router.delete("/sections/:id", (req, res) => {
  const section = one(`${sectionSelect} WHERE sec.id = ?`, req.params.id);
  if (!section) throw notFound("Section");
  if (section.enrolled > 0) throw new HttpError(409, "This section has students. Set it to cancelled instead.");
  run("DELETE FROM sections WHERE id = ?", section.id);
  res.status(204).end();
});

// ───────────── Gradebook ─────────────

router.get("/sections/:id/roster", (req, res) => {
  const section = one(`${sectionSelect} WHERE sec.id = ?`, req.params.id);
  if (!section) throw notFound("Section");
  const roster = all(
    `SELECT e.id, e.status, e.coursework, e.midterm, e.final, e.letter_grade, e.grade_points, e.published,
            u.first_name || ' ' || u.last_name AS name, s.student_no
       FROM enrollments e JOIN students s ON s.user_id = e.student_id JOIN users u ON u.id = s.user_id
      WHERE e.section_id = ? AND e.status != 'dropped' ORDER BY u.last_name`,
    section.id,
  );
  res.json({ section, roster });
});

// Registrar adds a student to a section directly, e.g. to record grades from earlier semesters.
router.post("/sections/:id/students", (req, res) => {
  const section = one(`${sectionSelect} WHERE sec.id = ?`, req.params.id);
  if (!section) throw notFound("Section");
  const { studentNo } = parse(z.object({ studentNo: z.string().trim().min(1, "Enter a student ID.") }), req.body);
  const student = one("SELECT user_id FROM students WHERE student_no = ?", studentNo);
  if (!student) throw notFound("Student");
  const existing = one("SELECT id, status FROM enrollments WHERE student_id = ? AND section_id = ?", student.user_id, section.id);
  if (existing && existing.status !== "dropped") throw new HttpError(409, "This student is already in the section.");
  if (section.enrolled >= section.capacity) throw new HttpError(409, "The section is full. Increase its capacity first.");
  if (existing) {
    const info = getStudent(student.user_id);
    run("UPDATE enrollments SET status = 'registered', credit_rate = ?, aid_percent = ? WHERE id = ?", info.credit_rate, info.aid_percent, existing.id);
  }
  else run("INSERT INTO enrollments (student_id, section_id) VALUES (?, ?)", student.user_id, section.id);
  audit(req, "section.add-student", `${section.course_code}-${section.section_no}`, { studentNo });
  res.status(201).json({ ok: true });
});

const score = z.union([z.coerce.number().min(0).max(100), z.null()]).optional();

router.put("/sections/:id/grades", (req, res) => {
  const { grades, publish } = parse(
    z.object({
      grades: z.array(z.object({ id: z.number().int(), coursework: score, midterm: score, final: score })),
      publish: z.boolean().optional().default(false),
    }),
    req.body,
  );
  const section = one("SELECT * FROM sections WHERE id = ?", req.params.id);
  if (!section) throw notFound("Section");
  transaction(() => {
    for (const g of grades) {
      const row = one("SELECT * FROM enrollments WHERE id = ? AND section_id = ?", g.id, section.id);
      if (!row) throw badRequest(`Enrollment ${g.id} is not in this section.`);
      const merged = {
        coursework: g.coursework === undefined ? row.coursework : g.coursework,
        midterm: g.midterm === undefined ? row.midterm : g.midterm,
        final: g.final === undefined ? row.final : g.final,
      };
      const { letter, points } = letterFor(totalScore(merged));
      if (publish && !letter) throw badRequest("Enter all three scores for every student before publishing.");
      run(
        `UPDATE enrollments SET coursework = ?, midterm = ?, final = ?, letter_grade = ?, grade_points = ?,
                published = ?, status = CASE WHEN ? THEN 'completed' ELSE status END WHERE id = ?`,
        merged.coursework, merged.midterm, merged.final, letter, points,
        publish ? 1 : row.published, publish ? 1 : 0, row.id,
      );
    }
  });
  audit(req, publish ? "grades.publish" : "grades.save", `${section.course_code}-${section.section_no}`, { semesterId: section.semester_id, grades });
  res.json({ message: publish ? "Grades published to students." : "Grades saved as draft." });
});

// ───────────── Requests ─────────────

router.get("/requests", (req, res) => {
  const status = String(req.query.status || "pending");
  res.json(
    all(
      `SELECT r.*, u.first_name || ' ' || u.last_name AS student_name, s.student_no, p.name AS program_name
         FROM requests r JOIN students s ON s.user_id = r.student_id JOIN users u ON u.id = s.user_id
         JOIN programs p ON p.id = s.program_id
        WHERE (? = 'all' OR r.status = ?) ORDER BY r.created_at DESC, r.id DESC LIMIT 200`,
      status, status,
    ).map(withDetails),
  );
});

router.patch("/requests/:id", (req, res) => {
  const { status, note, aidPercent } = parse(
    z.object({
      status: z.enum(["approved", "rejected"]),
      note: z.string().trim().max(500).optional().default(""),
      aidPercent: z.coerce.number().int().min(0).max(100).optional(),
    }),
    req.body,
  );
  const request = one("SELECT * FROM requests WHERE id = ?", req.params.id);
  if (!request) throw notFound("Request");
  if (request.status !== "pending") throw new HttpError(409, "This request was already decided.");
  const details = JSON.parse(request.details);
  transaction(() => {
    if (status === "approved" && request.type === "major_change") {
      run("UPDATE students SET program_id = ? WHERE user_id = ?", details.programId, request.student_id);
    }
    if (status === "approved" && request.type === "financial_aid") {
      const percent = aidPercent ?? details.percent;
      run("UPDATE students SET aid_percent = ? WHERE user_id = ?", percent, request.student_id);
      applyAidToCurrentSemester(request.student_id, percent);
      details.approvedPercent = percent;
    }
    run(
      `UPDATE requests SET status = ?, decision_note = ?, decided_by = ?, decided_at = datetime('now'), details = ? WHERE id = ?`,
      status, note || null, req.user.id, JSON.stringify(details), request.id,
    );
  });
  audit(req, `request.${status}`, request.id, { type: request.type, details });
  res.json(withDetails(one("SELECT * FROM requests WHERE id = ?", request.id)));
});

// ───────────── Finance ─────────────

router.get("/payments", (req, res) => {
  const q = String(req.query.q || "");
  res.json(
    all(
      `SELECT p.*, u.first_name || ' ' || u.last_name AS student_name, s.student_no, sem.name AS semester
         FROM payments p JOIN students s ON s.user_id = p.student_id JOIN users u ON u.id = s.user_id
         JOIN semesters sem ON sem.id = p.semester_id
        WHERE u.first_name || ' ' || u.last_name LIKE ? OR s.student_no LIKE ? OR p.receipt_no LIKE ?
        ORDER BY p.created_at DESC, p.id DESC LIMIT 100`,
      `%${q}%`, `%${q}%`, `%${q}%`,
    ),
  );
});

router.post("/payments", (req, res) => {
  const data = parse(
    z.object({
      studentId: z.coerce.number().int().positive(),
      semesterId: z.coerce.number().int().positive(),
      amount: z.coerce.number().positive().max(100000),
      method: z.enum(["cash", "card", "bank transfer"]),
      reference: z.string().trim().max(60).optional().default(""),
    }),
    req.body,
  );
  const student = getStudent(data.studentId);
  if (!student) throw notFound("Student");
  const statement = financeSummary(student).statements.find((s) => s.semesterId === data.semesterId);
  if (!statement || statement.balance <= 0) throw badRequest("There is no outstanding balance for that semester.");
  if (data.amount > statement.balance) throw badRequest(`The payment exceeds the ${statement.balance} USD balance.`);
  const receipt = `RC-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
  run(
    "INSERT INTO payments (student_id, semester_id, amount, method, reference, receipt_no, recorded_by) VALUES (?, ?, ?, ?, ?, ?, ?)",
    student.id, data.semesterId, round2(data.amount), data.method, data.reference, receipt, req.user.id,
  );
  audit(req, "payment.record", receipt, { studentNo: student.student_no, semesterId: data.semesterId, amount: data.amount, method: data.method });
  res.status(201).json({ receipt, finance: financeSummary(student) });
});

// ───────────── Semester settings & announcements ─────────────

router.get("/semesters", (_req, res) => res.json(all("SELECT * FROM semesters ORDER BY start_date DESC")));

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date.");
const semesterSchema = z.object({
  name: z.string().trim().min(3, "Enter a name like Fall 2027.").max(40),
  term: z.enum(["Fall", "Spring", "Summer"]).optional(),
  start_date: date, end_date: date,
  registration_start: date, registration_end: date, drop_deadline: date,
  min_credits: z.coerce.number().int().min(0).max(30), max_credits: z.coerce.number().int().min(1).max(30),
  installment_1: date, installment_2: date, installment_3: date, installment_4: date,
});

function checkSemester(d, ignoreId = 0) {
  d.term ??= ["Spring", "Summer"].find((t) => d.name.includes(t)) || "Fall";
  if (d.end_date <= d.start_date) throw badRequest("Classes must end after they start.");
  if (d.registration_end <= d.registration_start) throw badRequest("Registration must close after it opens.");
  if (d.drop_deadline < d.registration_start) throw badRequest("The drop deadline must come after registration opens.");
  if (d.min_credits > d.max_credits) throw badRequest("Minimum credits cannot exceed the maximum.");
  if (!(d.installment_1 < d.installment_2 && d.installment_2 < d.installment_3 && d.installment_3 < d.installment_4))
    throw badRequest("Installment due dates must be in order.");
  if (one("SELECT 1 FROM semesters WHERE name = ? AND id != ?", d.name, ignoreId)) throw new HttpError(409, "A semester with this name already exists.");
}

const semesterValues = (d) => [
  d.name, d.term, d.start_date, d.end_date, d.registration_start, d.registration_end, d.drop_deadline, d.min_credits, d.max_credits,
  d.installment_1, d.installment_2, d.installment_3, d.installment_4,
];

router.post("/semesters", (req, res) => {
  const d = parse(semesterSchema, req.body);
  checkSemester(d);
  const id = transaction(() => {
    const first = !one("SELECT 1 FROM semesters WHERE is_current = 1");
    return run(
      `INSERT INTO semesters (name, term, start_date, end_date, registration_start, registration_end, drop_deadline, min_credits, max_credits,
                              installment_1, installment_2, installment_3, installment_4, is_current)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ...semesterValues(d), first ? 1 : 0,
    ).lastInsertRowid;
  });
  res.status(201).json(one("SELECT * FROM semesters WHERE id = ?", id));
});

router.put("/semesters/:id", (req, res) => {
  const semester = one("SELECT * FROM semesters WHERE id = ?", req.params.id);
  if (!semester) throw notFound("Semester");
  const d = parse(semesterSchema, { ...semester, ...req.body });
  checkSemester(d, semester.id);
  run(
    `UPDATE semesters SET name = ?, term = ?, start_date = ?, end_date = ?, registration_start = ?, registration_end = ?, drop_deadline = ?,
            min_credits = ?, max_credits = ?, installment_1 = ?, installment_2 = ?, installment_3 = ?, installment_4 = ? WHERE id = ?`,
    ...semesterValues(d), semester.id,
  );
  res.json(one("SELECT * FROM semesters WHERE id = ?", semester.id));
});

router.post("/semesters/:id/current", (req, res) => {
  const semester = one("SELECT * FROM semesters WHERE id = ?", req.params.id);
  if (!semester) throw notFound("Semester");
  transaction(() => {
    run("UPDATE semesters SET is_current = 0");
    run("UPDATE semesters SET is_current = 1 WHERE id = ?", semester.id);
  });
  audit(req, "semester.make-current", semester.name);
  res.json(one("SELECT * FROM semesters WHERE id = ?", semester.id));
});

router.delete("/semesters/:id", (req, res) => {
  const semester = one("SELECT * FROM semesters WHERE id = ?", req.params.id);
  if (!semester) throw notFound("Semester");
  const used = one(
    `SELECT (SELECT COUNT(*) FROM sections WHERE semester_id = ?) + (SELECT COUNT(*) FROM payments WHERE semester_id = ?)
          + (SELECT COUNT(*) FROM students WHERE admission_semester_id = ?) AS n`,
    semester.id, semester.id, semester.id,
  ).n;
  if (used) throw new HttpError(409, "This semester already has sections, payments or students, so it cannot be deleted.");
  run("DELETE FROM semesters WHERE id = ?", semester.id);
  res.status(204).end();
});

// ───────────── Instructors ─────────────

const instructorSchema = z.object({
  name: z.string().trim().min(3, "Enter the full name.").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  department: z.string().trim().toUpperCase().min(2, "Enter a department code like CSCI.").max(10),
});

router.get("/instructors", (_req, res) =>
  res.json(
    all(
      `SELECT i.*, (SELECT COUNT(*) FROM sections s WHERE s.instructor_id = i.id) AS sections
         FROM instructors i ORDER BY i.name`,
    ),
  ),
);

router.post("/instructors", (req, res) => {
  const d = parse(instructorSchema, req.body);
  if (one("SELECT 1 FROM instructors WHERE email = ?", d.email)) throw new HttpError(409, "An instructor with this email already exists.");
  const id = run("INSERT INTO instructors (name, email, department) VALUES (?, ?, ?)", d.name, d.email, d.department).lastInsertRowid;
  res.status(201).json(one("SELECT * FROM instructors WHERE id = ?", id));
});

router.patch("/instructors/:id", (req, res) => {
  const current = one("SELECT * FROM instructors WHERE id = ?", req.params.id);
  if (!current) throw notFound("Instructor");
  const d = parse(instructorSchema, { ...current, ...req.body });
  if (one("SELECT 1 FROM instructors WHERE email = ? AND id != ?", d.email, current.id)) throw new HttpError(409, "An instructor with this email already exists.");
  run("UPDATE instructors SET name = ?, email = ?, department = ? WHERE id = ?", d.name, d.email, d.department, current.id);
  res.json(one("SELECT * FROM instructors WHERE id = ?", current.id));
});

router.delete("/instructors/:id", (req, res) => {
  if (one("SELECT 1 FROM sections WHERE instructor_id = ?", req.params.id))
    throw new HttpError(409, "This instructor teaches sections. Reassign them first.");
  run("DELETE FROM instructors WHERE id = ?", req.params.id);
  res.status(204).end();
});

// ───────────── Audit trail ─────────────

router.get("/audit", (req, res) => {
  const q = String(req.query.q || "");
  res.json(
    all(
      `SELECT a.*, u.first_name || ' ' || u.last_name AS by_name, u.email AS by_email
         FROM audit_log a LEFT JOIN users u ON u.id = a.user_id
        WHERE a.action LIKE ? OR a.target LIKE ? OR u.email LIKE ?
        ORDER BY a.id DESC LIMIT 300`,
      `%${q}%`, `%${q}%`, `%${q}%`,
    ),
  );
});

// ───────────── Staff accounts ─────────────

router.get("/staff", (_req, res) =>
  res.json(all("SELECT id, email, first_name, last_name, created_at FROM users WHERE role = 'admin' ORDER BY created_at")),
);

router.post("/staff", (req, res) => {
  const d = parse(
    z.object({
      firstName: z.string().trim().min(1).max(60),
      lastName: z.string().trim().min(1).max(60),
      email: z.string().trim().toLowerCase().email("Enter a valid email address."),
    }),
    req.body,
  );
  if (one("SELECT 1 FROM users WHERE email = ?", d.email)) throw new HttpError(409, "An account with this email already exists.");
  const tempPassword = `Liu-${crypto.randomBytes(4).toString("hex")}1`;
  const id = run(
    "INSERT INTO users (email, password_hash, role, first_name, last_name, must_change_password) VALUES (?, ?, 'admin', ?, ?, 1)",
    d.email, bcrypt.hashSync(tempPassword, 10), d.firstName, d.lastName,
  ).lastInsertRowid;
  audit(req, "staff.create", d.email);
  res.status(201).json({ id: Number(id), email: d.email, tempPassword });
});

router.delete("/staff/:id", (req, res) => {
  if (Number(req.params.id) === req.user.id) throw badRequest("You cannot remove your own account.");
  if (one("SELECT 1 FROM payments WHERE recorded_by = ?", req.params.id) || one("SELECT 1 FROM requests WHERE decided_by = ?", req.params.id))
    throw new HttpError(409, "This account recorded payments or decisions, so it is kept for the audit trail.");
  const removed = one("SELECT email FROM users WHERE id = ? AND role = 'admin'", req.params.id);
  run("DELETE FROM users WHERE id = ? AND role = 'admin'", req.params.id);
  if (removed) audit(req, "staff.remove", removed.email);
  res.status(204).end();
});

router.get("/announcements", (_req, res) => res.json(all("SELECT * FROM announcements ORDER BY created_at DESC, id DESC")));

router.post("/announcements", (req, res) => {
  const data = parse(
    z.object({ title: z.string().trim().min(3).max(120), body: z.string().trim().min(3).max(2000), audience: z.enum(["all", "students", "public"]) }),
    req.body,
  );
  const id = run("INSERT INTO announcements (title, body, audience) VALUES (?, ?, ?)", data.title, data.body, data.audience).lastInsertRowid;
  res.status(201).json(one("SELECT * FROM announcements WHERE id = ?", id));
});

router.delete("/announcements/:id", (req, res) => {
  run("DELETE FROM announcements WHERE id = ?", req.params.id);
  res.status(204).end();
});

export default router;
