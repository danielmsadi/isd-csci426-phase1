/**
 * Resets the database and fills it with realistic demo data.
 * Programs, courses, prerequisites and study plans come from the official
 * curriculum PDFs (extracted into data/curricula.json). Students, sections,
 * grades and payments are generated with a fixed random seed.
 *
 *   npm run seed
 */
import bcrypt from "bcryptjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { db, run, one, all, transaction } from "./index.js";
import { letterFor, totalScore } from "../lib/grades.js";
import { semesterStatement } from "../lib/finance.js";
import { getStudent } from "../lib/academic.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const programsJson = JSON.parse(fs.readFileSync(path.join(here, "data/programs.json"), "utf8"));
const curricula = JSON.parse(fs.readFileSync(path.join(here, "data/curricula.json"), "utf8"));

// ── deterministic random ──
let seed = 426;
const rand = () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = (list) => list[Math.floor(rand() * list.length)];
const between = (min, max) => min + rand() * (max - min);
const clamp = (v) => Math.max(0, Math.min(100, Math.round(v)));
const addDays = (date, days) => {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

// ── reset ──
const tables = all("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").map((t) => t.name);
db.exec("PRAGMA foreign_keys = OFF;");
for (const t of tables) db.exec(`DROP TABLE IF EXISTS ${t};`);
db.exec("PRAGMA foreign_keys = ON;");
db.exec(fs.readFileSync(path.join(here, "schema.sql"), "utf8"));

const SCHOOLS = [
  ["arts-sciences", "School of Arts & Sciences", "Arts & Sciences", "Connect creative expression, scientific discovery and digital thinking.", "Science · Creativity · Technology", 169, 190],
  ["business", "School of Business", "Business", "Find your direction in management, markets and the business of tomorrow.", "Management · Finance · Strategy", 179, 225],
  ["education", "School of Education", "Education", "Explore learning, language and the possibilities of teaching.", "Teaching · Language · Leadership", 169, 190],
  ["engineering", "School of Engineering", "Engineering", "Explore the systems, technologies and structures that shape our world.", "Computing · Energy · Design", 215, 285],
  ["pharmacy", "School of Pharmacy", "Pharmacy", "Explore pharmaceutical education and the science behind patient care.", "Pharmaceutical Science · Practice", 299, 299],
];

const FIRST = ["Karim", "Maya", "Ali", "Rana", "Hadi", "Lea", "Omar", "Nour", "Jad", "Sara", "Hassan", "Lara", "Rami", "Yara", "Ziad", "Dana", "Fadi", "Mira", "Tarek", "Joelle", "Ahmad", "Rita", "Samir", "Hiba", "Elie", "Zeina", "Bilal", "Nadine", "Majd", "Aya", "Wael", "Farah", "Khaled", "Christelle", "Mohammad", "Layal", "Georges", "Reem", "Hussein", "Celine"];
const LAST = ["Haddad", "Khoury", "Saleh", "Nassar", "Hamdan", "Aoun", "Mansour", "Fakhoury", "Zein", "Harb", "Chehab", "Daher", "Ghanem", "Hijazi", "Itani", "Jaber", "Karam", "Moussa", "Najjar", "Rizk", "Sabbagh", "Tannous", "Yassine", "Zaher", "Assaf", "Bazzi", "Chamoun", "Dib", "Fares", "Hobeika"];
const CAMPUSES = ["Beirut", "Bekaa", "Saida", "Nabatieh", "Tripoli", "Tyre", "Rayak", "Mount Lebanon", "Akkar"];

const today = new Date().toISOString().slice(0, 10);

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
    const isCs = /computer-science|information-technology/.test(p.id);
    const rate = isCs ? (p.level === "Graduate" ? 285 : 215) : rates[p.school][p.level];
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

  // ── semesters (the current one is placed around today's date) ──
  const past = [
    ["Fall 2024", "2024-09-16", "2025-01-20"],
    ["Spring 2025", "2025-02-10", "2025-06-10"],
    ["Fall 2025", "2025-09-15", "2026-01-19"],
    ["Spring 2026", "2026-02-09", "2026-06-09"],
    ["Fall 2026", "2026-09-14", "2026-11-28"],
  ];
  const semesterIds = past.map(([name, start, end]) =>
    Number(run(
      `INSERT INTO semesters (name, start_date, end_date, registration_start, registration_end, drop_deadline,
                              installment_1, installment_2, installment_3, installment_4)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      name, start, end, addDays(start, -30), addDays(start, 7), addDays(start, 14),
      addDays(start, 14), addDays(start, 44), addDays(start, 74), addDays(start, 104),
    ).lastInsertRowid),
  );
  const currentId = Number(run(
    `INSERT INTO semesters (name, start_date, end_date, registration_start, registration_end, drop_deadline,
                            installment_1, installment_2, installment_3, installment_4, is_current)
     VALUES ('Spring 2027', ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    addDays(today, 40), addDays(today, 160), addDays(today, -10), addDays(today, 50), addDays(today, 60),
    addDays(today, 45), addDays(today, 75), addDays(today, 105), addDays(today, 135),
  ).lastInsertRowid);

  // ── instructors ──
  const departments = all("SELECT DISTINCT department FROM courses").map((d) => d.department);
  const instructorsByDept = new Map();
  const usedEmails = new Set();
  for (const dept of departments) {
    const ids = [];
    for (let i = 0; i < 2; i++) {
      let first, last, email;
      do {
        first = pick(FIRST);
        last = pick(LAST);
        email = `${first}.${last}`.toLowerCase() + "@liu.edu.lb";
      } while (usedEmails.has(email));
      usedEmails.add(email);
      ids.push(Number(run("INSERT INTO instructors (name, email, department) VALUES (?, ?, ?)", `Dr. ${first} ${last}`, email, dept).lastInsertRowid));
    }
    instructorsByDept.set(dept, ids);
  }

  // ── sections ──
  const LECTURE_SLOTS = [
    ["MW", "08:00", "09:15"], ["MW", "09:30", "10:45"], ["MW", "11:00", "12:15"], ["MW", "12:30", "13:45"], ["MW", "14:00", "15:15"],
    ["TR", "08:00", "09:15"], ["TR", "09:30", "10:45"], ["TR", "11:00", "12:15"], ["TR", "12:30", "13:45"], ["TR", "14:00", "15:15"],
    ["F", "09:00", "11:45"], ["MW", "15:30", "16:45"], ["TR", "15:30", "16:45"],
  ];
  const LAB_SLOTS = [["M", "15:30", "17:30"], ["T", "15:30", "17:30"], ["W", "15:30", "17:30"], ["R", "15:30", "17:30"], ["F", "12:00", "14:00"]];
  const rooms = ["A", "B", "C", "D", "E", "F"].flatMap((b) => Array.from({ length: 30 }, (_, i) => `Block ${b} · ${100 + i + 1}`));
  const roomUse = new Map();
  const courseInfo = new Map(all("SELECT code, credits, department FROM courses").map((c) => [c.code, c]));

  function createSection(semesterId, code, sectionNo, capacity) {
    const course = courseInfo.get(code);
    const isLab = /L$/.test(code) || course.credits <= 1;
    const [days, start, end] = pick(isLab ? LAB_SLOTS : LECTURE_SLOTS);
    const key = `${semesterId}|${days}|${start}`;
    const used = roomUse.get(key) || 0;
    roomUse.set(key, used + 1);
    const room = isLab ? `Lab ${(used % 24) + 1}` : rooms[used % rooms.length];
    return Number(run(
      `INSERT INTO sections (semester_id, course_code, section_no, instructor_id, room, days, start_time, end_time, capacity)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      semesterId, code, sectionNo, pick(instructorsByDept.get(course.department)), room, days, start, end, capacity,
    ).lastInsertRowid);
  }

  // Current semester: every course used by a study plan or a required category, plus some electives.
  const offered = new Set(all("SELECT DISTINCT course_code AS c FROM program_plan WHERE course_code IS NOT NULL").map((r) => r.c));
  for (const r of all("SELECT course_code AS c, category FROM program_courses")) {
    if (!/elective/i.test(r.category) || rand() < 0.35) offered.add(r.c);
  }
  const popularity = new Map(all("SELECT course_code AS c, COUNT(*) AS n FROM program_courses GROUP BY course_code").map((r) => [r.c, r.n]));
  for (const code of [...offered].sort()) {
    const count = (popularity.get(code) || 1) >= 6 ? 2 : 1;
    for (let s = 1; s <= count; s++) createSection(currentId, code, `${s}`.padStart(2, "0"), pick([25, 30, 35, 40]));
  }

  // Past-semester sections are created on demand when students' history needs them.
  const pastSection = new Map();
  const sectionFor = (semesterId, code) => {
    const key = `${semesterId}|${code}`;
    if (!pastSection.has(key)) pastSection.set(key, createSection(semesterId, code, "01", 40));
    return pastSection.get(key);
  };
  const currentSections = (code) => all("SELECT id FROM sections WHERE semester_id = ? AND course_code = ?", currentId, code).map((r) => r.id);

  // ── users ──
  const adminHash = bcrypt.hashSync("Admin@1234", 10);
  const studentHash = bcrypt.hashSync("Student@1234", 10);
  run("INSERT INTO users (email, password_hash, role, first_name, last_name, phone) VALUES ('admin@liu.edu.lb', ?, 'admin', 'Registrar', 'Office', '+961 1 706881')", adminHash);
  run("INSERT INTO users (email, password_hash, role, first_name, last_name, phone) VALUES ('finance@liu.edu.lb', ?, 'admin', 'Finance', 'Office', '+961 1 706882')", adminHash);

  const programsWithPlan = all("SELECT program_id AS id, MAX(term_no) AS terms FROM program_plan GROUP BY program_id HAVING terms >= 4");
  let counter = 0;

  function createStudent({ first, last, email, programId, admitIndex, ability, campus, gender }) {
    counter += 1;
    const studentNo = `${24 + Math.floor(admitIndex / 2)}${String(1000 + counter).padStart(6, "0")}`;
    const userId = Number(run(
      "INSERT INTO users (email, password_hash, role, first_name, last_name, phone) VALUES (?, ?, 'student', ?, ?, ?)",
      email || `${studentNo}@students.liu.edu.lb`, studentHash, first, last, `+961 ${pick(["3", "70", "71", "76", "81"])} ${Math.floor(between(100000, 999999))}`,
    ).lastInsertRowid);
    run(
      `INSERT INTO students (user_id, student_no, program_id, campus, admission_semester_id, date_of_birth, gender, nationality, address)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'Lebanese', ?)`,
      userId, studentNo, programId, campus || pick(CAMPUSES), admitIndex < semesterIds.length ? semesterIds[admitIndex] : currentId,
      `${2000 + Math.floor(between(1, 7))}-0${Math.floor(between(1, 9))}-1${Math.floor(between(0, 9))}`,
      gender || pick(["Female", "Male"]), `${pick(CAMPUSES)}, Lebanon`,
    );

    // Completed semesters follow the program's study plan.
    const plan = all("SELECT * FROM program_plan WHERE program_id = ? ORDER BY term_no, id", programId);
    const electives = all("SELECT course_code AS code, category FROM program_courses WHERE program_id = ? AND category LIKE '%lective%'", programId);
    const taken = new Set();
    const terms = Math.max(...plan.map((p) => p.term_no));
    for (let k = admitIndex, term = 1; k < semesterIds.length && term <= terms; k++, term++) {
      for (const item of plan.filter((p) => p.term_no === term)) {
        let code = item.course_code;
        if (!code) {
          const wantGenEd = /general/i.test(item.title);
          const options = electives.filter((e) => !taken.has(e.code) && /general/i.test(e.category) === wantGenEd);
          code = (options.length ? pick(options) : null)?.code;
        }
        if (!code || taken.has(code)) continue;
        taken.add(code);
        const target = ability + between(-9, 9);
        const scores = { coursework: clamp(target + between(-5, 8)), midterm: clamp(target + between(-10, 6)), final: clamp(target + between(-10, 8)) };
        const { letter, points } = letterFor(totalScore(scores));
        run(
          `INSERT INTO enrollments (student_id, section_id, status, coursework, midterm, final, letter_grade, grade_points, published)
           VALUES (?, ?, 'completed', ?, ?, ?, ?, ?, 1)`,
          userId, sectionFor(semesterIds[k], code), scores.coursework, scores.midterm, scores.final, letter, points,
        );
      }
    }
    return userId;
  }

  // Demo student 1: final-year Computer Science student (has a failed course to retake).
  const karim = createStudent({ first: "Karim", last: "Haddad", email: "student@liu.edu.lb", programId: "arts-sciences-computer-science", admitIndex: 0, ability: 86, campus: "Beirut", gender: "Male" });
  db.prepare(
    `UPDATE enrollments SET coursework = 55, midterm = 48, final = 52, letter_grade = 'F', grade_points = 0
      WHERE student_id = ? AND section_id IN (SELECT id FROM sections WHERE course_code = 'MATH375')`,
  ).run(karim);
  // Karim is registered in two final-year courses (fixed, clash-free times for the demo).
  const karimSlots = { CSCI490: ["TR", "09:30", "10:45", "Block C · 301"], CSCI451: ["TR", "11:00", "12:15", "Block C · 302"] };
  for (const [code, [days, start, end, room]] of Object.entries(karimSlots)) {
    const [sectionId] = currentSections(code);
    if (!sectionId) continue;
    run("UPDATE sections SET days = ?, start_time = ?, end_time = ?, room = ? WHERE id = ?", days, start, end, room, sectionId);
    run("INSERT INTO enrollments (student_id, section_id) VALUES (?, ?)", karim, sectionId);
  }

  // Demo student 2: Business student with an overdue balance (financial hold).
  const maya = createStudent({ first: "Maya", last: "Khoury", email: "maya@liu.edu.lb", programId: "business-business-management", admitIndex: 2, ability: 78, campus: "Saida", gender: "Female" });

  // Everyone else.
  const others = [];
  for (let i = 0; i < 140; i++) {
    const program = pick(programsWithPlan);
    others.push(createStudent({ first: pick(FIRST), last: pick(LAST), programId: program.id, admitIndex: Math.floor(rand() * 6), ability: between(62, 94) }));
  }

  // Current-semester registrations for most students: their next study-plan term.
  for (const id of others) {
    if (rand() < 0.25) continue;
    const s = getStudent(id);
    const done = new Set(all(
      `SELECT sec.course_code AS c FROM enrollments e JOIN sections sec ON sec.id = e.section_id WHERE e.student_id = ?`, id,
    ).map((r) => r.c));
    const nextTerm = one(
      `SELECT MIN(term_no) AS t FROM program_plan WHERE program_id = ? AND course_code IS NOT NULL
          AND course_code NOT IN (SELECT sec.course_code FROM enrollments e JOIN sections sec ON sec.id = e.section_id WHERE e.student_id = ?)`,
      s.program_id, id,
    ).t;
    if (!nextTerm) continue;
    const busy = [];
    for (const item of all("SELECT course_code AS c FROM program_plan WHERE program_id = ? AND term_no = ? AND course_code IS NOT NULL", s.program_id, nextTerm)) {
      if (done.has(item.c)) continue;
      const free = all(
        `SELECT sec.* FROM sections sec WHERE sec.semester_id = ? AND sec.course_code = ?
            AND (SELECT COUNT(*) FROM enrollments e WHERE e.section_id = sec.id) < sec.capacity`,
        currentId, item.c,
      ).find((sec) => !busy.some((b) => [...b.days].some((d) => sec.days.includes(d)) && b.start_time < sec.end_time && sec.start_time < b.end_time));
      if (!free) continue;
      busy.push(free);
      run("INSERT INTO enrollments (student_id, section_id) VALUES (?, ?)", id, free.id);
    }
  }

  // ── payments ──
  let receipt = 1000;
  const pay = (studentId, semesterId, amount, date) =>
    run(
      "INSERT INTO payments (student_id, semester_id, amount, method, reference, receipt_no, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, 2, ?)",
      studentId, semesterId, amount, pick(["cash", "card", "bank transfer"]), "", `RC-${++receipt}`, `${date} 10:${String(receipt % 60).padStart(2, "0")}:00`,
    );
  const semesters = all("SELECT * FROM semesters ORDER BY start_date");
  for (const { id } of all("SELECT user_id AS id FROM students")) {
    const student = getStudent(id);
    for (const sem of semesters) {
      const st = semesterStatement(student, sem, sem.start_date);
      if (st.total <= 0) continue;
      if (sem.is_current) {
        if (rand() < 0.5) pay(id, sem.id, st.installments[0].amount, addDays(today, -Math.floor(between(1, 9))));
      } else if (id === maya && sem.name === "Fall 2026") {
        pay(id, sem.id, st.installments[0].amount, sem.installment_1);
      } else {
        const half = Math.round(st.total / 2 * 100) / 100;
        pay(id, sem.id, half, sem.installment_1);
        pay(id, sem.id, Math.round((st.total - half) * 100) / 100, sem.installment_3);
      }
    }
  }

  // ── requests & announcements ──
  const ask = (studentId, type, details, reason, status = "pending", note = null, daysAgo = 2) =>
    run(
      `INSERT INTO requests (student_id, type, details, reason, status, decision_note, decided_by, decided_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      studentId, type, JSON.stringify(details), reason, status, note, status === "pending" ? null : 1,
      status === "pending" ? null : `${addDays(today, -daysAgo + 1)} 12:00:00`, `${addDays(today, -daysAgo)} 09:30:00`,
    );
  ask(karim, "financial_aid", { percent: 20 }, "I maintain a GPA above 3.3 and my family's income dropped this year.", "pending", null, 1);
  ask(maya, "course_override", { courseCode: "MGMT300", courseName: "Principles of Management" }, "I need this course to stay on track for graduation.", "rejected", "Please settle the overdue balance first.", 6);
  ask(others[3], "major_change", { programId: "arts-sciences-information-technology", programName: "Information Technology" }, "I discovered I enjoy networking and systems more than my current major.", "pending", null, 3);
  ask(others[7], "financial_aid", { percent: 30 }, "I am supporting my younger siblings and work part time.", "pending", null, 2);
  ask(others[12], "course_override", { courseCode: "CSCI390", courseName: "Web Programming" }, "I completed an equivalent course at my previous university.", "approved", "Equivalent course verified.", 9);

  const announce = (title, body, audience, daysAgo) =>
    run("INSERT INTO announcements (title, body, audience, created_at) VALUES (?, ?, ?, ?)", title, body, audience, `${addDays(today, -daysAgo)} 08:00:00`);
  announce("Spring 2027 registration is open", "Register through the student portal before the registration deadline. Use the AI advisor to plan a clash-free schedule.", "all", 9);
  announce("First installment due date", "The first Spring 2027 tuition installment is due on the date shown in your Finance page. A $20 penalty applies to late installments.", "students", 5);
  announce("Career fair on the Beirut campus", "Meet more than 40 employers from tech, banking and healthcare in the main hall.", "all", 3);
  announce("Library extended hours", "During the final exam period, the library stays open until midnight.", "students", 1);
});

const counts = one(
  `SELECT (SELECT COUNT(*) FROM programs) AS programs, (SELECT COUNT(*) FROM courses) AS courses,
          (SELECT COUNT(*) FROM students) AS students, (SELECT COUNT(*) FROM sections) AS sections,
          (SELECT COUNT(*) FROM enrollments) AS enrollments, (SELECT COUNT(*) FROM payments) AS payments`,
);
console.log("Database seeded:", counts);
console.log("Demo logins → admin@liu.edu.lb / Admin@1234 · student@liu.edu.lb / Student@1234 · maya@liu.edu.lb / Student@1234");
