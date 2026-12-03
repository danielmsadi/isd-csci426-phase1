import { all, one } from "../db/index.js";
import { gpa, isPassing, standing } from "./grades.js";
import { chainPriority } from "./planner.js";

export const CAMPUSES = ["Beirut", "Bekaa", "Saida", "Nabatieh", "Tripoli", "Tyre", "Rayak", "Mount Lebanon", "Akkar"];

/** Next student ID: two-digit admission year + a running number, e.g. 27000001. Call inside a transaction. */
export async function nextStudentNo(year) {
  const { last } = await one("SELECT MAX(student_no) AS last FROM students WHERE student_no LIKE ? AND length(student_no) = 8", `${year}%`);
  return last ? String(Number(last) + 1) : `${year}000001`;
}

export const currentSemester = () => one("SELECT * FROM semesters WHERE is_current = 1");

export function getStudent(userId) {
  return one(
    `SELECT u.id, u.email, u.first_name, u.last_name, u.phone, u.created_at,
            s.student_no, s.program_id, s.campus, s.status, s.date_of_birth, s.gender,
            s.nationality, s.address, s.aid_percent, s.registration_override,
            s.admission_semester_id, adm.name AS admission_semester,
            p.name AS program_name, p.degree, p.level, p.credits AS program_credits,
            p.credit_rate, p.school_id, sc.name AS school_name
       FROM students s
       JOIN users u ON u.id = s.user_id
       JOIN programs p ON p.id = s.program_id
       JOIN schools sc ON sc.id = p.school_id
       LEFT JOIN semesters adm ON adm.id = s.admission_semester_id
      WHERE s.user_id = ?`,
    userId,
  );
}

/** Every non-dropped enrollment of a student, newest semester first. */
export function getHistory(studentId) {
  return all(
    `SELECT e.id, e.status, e.coursework, e.midterm, e.final, e.letter_grade, e.grade_points,
            e.published, sec.id AS section_id, sec.section_no, sec.days, sec.start_time,
            sec.end_time, sec.room, sem.id AS semester_id, sem.name AS semester,
            sem.start_date, c.code, c.name, c.credits, i.name AS instructor
       FROM enrollments e
       JOIN sections sec ON sec.id = e.section_id
       JOIN semesters sem ON sem.id = sec.semester_id
       JOIN courses c ON c.code = sec.course_code
       LEFT JOIN instructors i ON i.id = sec.instructor_id
      WHERE e.student_id = ? AND e.status != 'dropped'
      ORDER BY sem.start_date DESC, c.code`,
    studentId,
  );
}

/** Every course's prerequisites: Map<course code, [prerequisite codes]>. */
export async function prerequisiteMap() {
  const map = new Map();
  for (const r of await all("SELECT course_code, prereq_code FROM course_prerequisites ORDER BY course_code, prereq_code")) {
    if (!map.has(r.course_code)) map.set(r.course_code, []);
    map.get(r.course_code).push(r.prereq_code);
  }
  return map;
}

export async function programCourseMap(programId) {
  return new Map(
    (await all(
      `SELECT pc.course_code AS code, pc.category, c.name, c.credits
         FROM program_courses pc JOIN courses c ON c.code = pc.course_code
        WHERE pc.program_id = ?`,
      programId,
    )).map((r) => [r.code, r]),
  );
}

/**
 * Prerequisites are enforced when they belong to the student's own curriculum.
 * Codes outside it (remedial English/Math, placement courses) are treated as met.
 */
export function missingPrerequisites(code, passed, programCourses, prereqs) {
  return (prereqs.get(code) || []).filter((p) => programCourses.has(p) && !passed.has(p));
}

/** Course codes the student may take thanks to an approved override request. */
export async function approvedOverrides(studentId) {
  const rows = await all(
    `SELECT details::jsonb ->> 'courseCode' AS code FROM requests
      WHERE student_id = ? AND type = 'course_override' AND status = 'approved'`,
    studentId,
  );
  return new Set(rows.map((r) => r.code));
}

/** Summary numbers used by the dashboard, degree audit and the AI advisor. */
export async function academicSummary(student, history) {
  history ??= await getHistory(student.id);
  const graded = history.filter((h) => h.published && h.letter_grade);
  const passed = new Set(graded.filter((h) => isPassing(h.letter_grade)).map((h) => h.code));
  // A failed course that was later passed no longer counts toward GPA.
  const latestByCourse = new Map();
  for (const row of [...graded].reverse()) latestByCourse.set(row.code, row);
  const gpaRows = [...latestByCourse.values()];
  const value = gpa(gpaRows);
  const earned = gpaRows.filter((r) => isPassing(r.letter_grade)).reduce((s, r) => s + r.credits, 0);
  const semester = await currentSemester();
  const current = history.filter((h) => h.semester_id === semester?.id && h.status === "registered");
  return {
    gpa: value,
    standing: standing(value),
    earnedCredits: earned,
    requiredCredits: student.program_credits,
    progress: Math.min(100, Math.round((earned / student.program_credits) * 100)),
    currentCredits: current.reduce((s, r) => s + r.credits, 0),
    passed,
    current,
    failed: gpaRows.filter((r) => r.letter_grade === "F").map((r) => r.code),
  };
}

/** Degree audit: each curriculum course with its status for this student. */
export async function degreeAudit(student) {
  const history = await getHistory(student.id);
  const summary = await academicSummary(student, history);
  const program = await programCourseMap(student.program_id);
  const byCode = new Map();
  for (const h of history) if (!byCode.has(h.code)) byCode.set(h.code, h);

  const categories = new Map();
  for (const course of program.values()) {
    const h = byCode.get(course.code);
    let status = "remaining";
    if (summary.passed.has(course.code)) status = "completed";
    else if (h?.status === "registered") status = "in-progress";
    else if (h?.letter_grade === "F") status = "failed";
    const list = categories.get(course.category) || [];
    list.push({ ...course, status, grade: h?.published ? h.letter_grade : null });
    categories.set(course.category, list);
  }
  const plan = (await all(
    `SELECT pp.term_no, pp.term_label, pp.course_code AS code, pp.title, pp.credits
       FROM program_plan pp WHERE pp.program_id = ? ORDER BY pp.term_no, pp.id`,
    student.program_id,
  )).map((row) => ({
    ...row,
    status: row.code
      ? summary.passed.has(row.code)
        ? "completed"
        : byCode.get(row.code)?.status === "registered"
          ? "in-progress"
          : "remaining"
      : "elective",
  }));
  return {
    summary: { ...summary, passed: undefined, current: undefined },
    categories: [...categories.entries()].map(([name, courses]) => ({
      name,
      elective: /elective/i.test(name),
      courses: courses.sort((a, b) => a.code.localeCompare(b.code)),
    })),
    plan,
  };
}

export const overlaps = (a, b) =>
  [...a.days].some((d) => b.days.includes(d)) && a.start_time < b.end_time && b.start_time < a.end_time;

const isGeneral = (category) => /general/i.test(category);

/**
 * How many elective slots of each kind the study plan still leaves open,
 * e.g. { general: 1, major: 2 } (each slot is one course).
 */
export async function electiveNeeds(student, summary, program) {
  const slots = await all("SELECT title FROM program_plan WHERE program_id = ? AND course_code IS NULL", student.program_id);
  const need = {
    general: slots.filter((s) => isGeneral(s.title)).length,
    major: slots.filter((s) => !isGeneral(s.title)).length,
  };
  const counted = new Set([...summary.passed, ...summary.current.map((c) => c.code)]);
  const planned = new Set(
    (await all("SELECT course_code FROM program_plan WHERE program_id = ? AND course_code IS NOT NULL", student.program_id)).map((r) => r.course_code),
  );
  for (const code of counted) {
    const course = program.get(code);
    if (!course || planned.has(code) || !/elective/i.test(course.category)) continue;
    if (isGeneral(course.category)) need.general -= 1;
    else need.major -= 1;
  }
  return { general: Math.max(need.general, 0), major: Math.max(need.major, 0) };
}

/** Courses offered this semester that the student is allowed to take now. */
export async function eligibleOfferings(student) {
  const semester = await currentSemester();
  if (!semester) return [];
  const summary = await academicSummary(student);
  const program = await programCourseMap(student.program_id);
  const prereqs = await prerequisiteMap();
  const taking = new Set(summary.current.map((c) => c.code));
  const planOrder = new Map(
    (await all(
      "SELECT course_code, MIN(term_no) AS term FROM program_plan WHERE program_id = ? AND course_code IS NOT NULL GROUP BY course_code",
      student.program_id,
    )).map((r) => [r.course_code, r.term]),
  );
  const sections = await all(
    `SELECT sec.*, c.name, c.credits, i.name AS instructor,
            (SELECT COUNT(*) FROM enrollments e WHERE e.section_id = sec.id AND e.status = 'registered') AS enrolled
       FROM sections sec JOIN courses c ON c.code = sec.course_code
       LEFT JOIN instructors i ON i.id = sec.instructor_id
      WHERE sec.semester_id = ? AND sec.status = 'open'`,
    semester.id,
  );
  const needs = await electiveNeeds(student, summary, program);
  const byCourse = new Map();
  for (const s of sections) {
    const category = program.get(s.course_code)?.category || "";
    if (/elective/i.test(category) && !planOrder.has(s.course_code)) {
      if (isGeneral(category) ? needs.general === 0 : needs.major === 0) continue;
    }
    if (!program.has(s.course_code) || summary.passed.has(s.course_code) || taking.has(s.course_code)) continue;
    if (missingPrerequisites(s.course_code, summary.passed, program, prereqs).length) continue;
    const entry = byCourse.get(s.course_code) || {
      code: s.course_code,
      name: s.name,
      credits: s.credits,
      category: program.get(s.course_code).category,
      planTerm: planOrder.get(s.course_code) ?? 99,
      retake: summary.failed.includes(s.course_code),
      sections: [],
    };
    entry.sections.push({
      id: s.id,
      section_no: s.section_no,
      days: s.days,
      start_time: s.start_time,
      end_time: s.end_time,
      instructor: s.instructor,
      room: s.room,
      seatsLeft: s.capacity - s.enrolled,
    });
    byCourse.set(s.course_code, entry);
  }
  // Courses that head the longest prerequisite chains decide the graduation date, so they go first.
  const chain = await chainPriority(student);
  const height = (c) => chain.get(c.code)?.chain ?? 1;
  return [...byCourse.values()].sort(
    (a, b) =>
      Number(/elective/i.test(a.category)) - Number(/elective/i.test(b.category)) ||
      height(b) - height(a) ||
      Number(b.retake) - Number(a.retake) ||
      Number(isGeneral(a.category)) - Number(isGeneral(b.category)) ||
      a.planTerm - b.planTerm ||
      a.code.localeCompare(b.code),
  );
}

/**
 * Rules-based recommendation: retakes first, then required courses in study-plan
 * order, then electives, without time clashes and within the credit limit.
 */
export async function recommendCourses(student) {
  const semester = await currentSemester();
  const summary = await academicSummary(student);
  const limit = (semester?.max_credits ?? 18) - summary.currentCredits;
  const target = Math.min(limit, 18 - summary.currentCredits);
  const picked = [];
  const schedule = summary.current.map((c) => ({ days: c.days, start_time: c.start_time, end_time: c.end_time }));
  const needs = await electiveNeeds(student, summary, await programCourseMap(student.program_id));
  let credits = 0;
  for (const course of await eligibleOfferings(student)) {
    if (credits + course.credits > target) continue;
    const isElective = /elective/i.test(course.category) && course.planTerm === 99;
    const kind = isGeneral(course.category) ? "general" : "major";
    if (isElective && needs[kind] <= 0) continue;
    const section = course.sections.find((s) => s.seatsLeft > 0 && !schedule.some((x) => overlaps(x, s)));
    if (!section) continue;
    picked.push({ ...course, section, sections: undefined });
    schedule.push(section);
    credits += course.credits;
    if (isElective) needs[kind] -= 1;
  }
  return { courses: picked, credits, currentCredits: summary.currentCredits, maxCredits: semester?.max_credits ?? 18 };
}
