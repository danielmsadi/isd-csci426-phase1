/**
 * OPTIONAL DEMO DATA. Never run this on a real deployment: it wipes the database.
 *
 * Loads the official catalog, then adds generated students, instructors,
 * sections, grades and payments so the portal can be shown without real
 * records. A real installation starts empty (see setup.js) and the
 * university enters its own data.
 *
 *   npm run demo
 *
 * The default passwords below are public (they are in the README), so an online
 * server must set DEMO_ADMIN_PASSWORD and DEMO_STUDENT_PASSWORD. With ADMIN_EMAIL
 * and ADMIN_PASSWORD, your own administrator account is added too.
 */
import bcrypt from "bcryptjs";
import { db, run, one, all, resetDatabase, transaction } from "./index.js";
import { letterFor, totalScore } from "../lib/grades.js";
import { semesterStatement } from "../lib/finance.js";
import { getStudent } from "../lib/academic.js";
import { loadCatalog } from "./catalog.js";
import { config } from "../config.js";
import { createAdmin } from "./setup.js";
import { shareSections } from "./demo-instructors.js";

const { DEMO_ADMIN_PASSWORD, DEMO_STUDENT_PASSWORD, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (config.isProduction && !(DEMO_ADMIN_PASSWORD && DEMO_STUDENT_PASSWORD)) {
  throw new Error("Set DEMO_ADMIN_PASSWORD and DEMO_STUDENT_PASSWORD: the default demo passwords are public. Nothing was changed.");
}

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
await resetDatabase();

const FIRST = ["Karim", "Maya", "Ali", "Rana", "Hadi", "Lea", "Omar", "Nour", "Jad", "Sara", "Hassan", "Lara", "Rami", "Yara", "Ziad", "Dana", "Fadi", "Mira", "Tarek", "Joelle", "Ahmad", "Rita", "Samir", "Hiba", "Elie", "Zeina", "Bilal", "Nadine", "Majd", "Aya", "Wael", "Farah", "Khaled", "Christelle", "Mohammad", "Layal", "Georges", "Reem", "Hussein", "Celine"];
const LAST = ["Haddad", "Khoury", "Saleh", "Nassar", "Hamdan", "Aoun", "Mansour", "Fakhoury", "Zein", "Harb", "Chehab", "Daher", "Ghanem", "Hijazi", "Itani", "Jaber", "Karam", "Moussa", "Najjar", "Rizk", "Sabbagh", "Tannous", "Yassine", "Zaher", "Assaf", "Bazzi", "Chamoun", "Dib", "Fares", "Hobeika"];
const CAMPUSES = ["Beirut", "Bekaa", "Saida", "Nabatieh", "Tripoli", "Tyre", "Rayak", "Mount Lebanon", "Akkar"];

const today = new Date().toISOString().slice(0, 10);

await loadCatalog();

await transaction(async () => {
  // ── semesters (the current one is placed around today's date) ──
  const past = [
    ["Fall 2024", "2024-09-16", "2025-01-20"],
    ["Spring 2025", "2025-02-10", "2025-06-10"],
    ["Fall 2025", "2025-09-15", "2026-01-19"],
    ["Spring 2026", "2026-02-09", "2026-06-09"],
    ["Fall 2026", "2026-09-14", "2026-11-28"],
  ];
  const semesterIds = [];
  for (const [name, start, end] of past) semesterIds.push(
    Number((await run(
      `INSERT INTO semesters (name, start_date, end_date, registration_start, registration_end, drop_deadline,
                              installment_1, installment_2, installment_3, installment_4)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      name, start, end, addDays(start, -30), addDays(start, 7), addDays(start, 14),
      addDays(start, 14), addDays(start, 44), addDays(start, 74), addDays(start, 104),
    )).lastInsertRowid),
  );
  const currentId = Number((await run(
    `INSERT INTO semesters (name, start_date, end_date, registration_start, registration_end, drop_deadline,
                            installment_1, installment_2, installment_3, installment_4, is_current)
     VALUES ('Spring 2027', ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    addDays(today, 40), addDays(today, 160), addDays(today, -10), addDays(today, 50), addDays(today, 60),
    addDays(today, 45), addDays(today, 75), addDays(today, 105), addDays(today, 135),
  )).lastInsertRowid);

  await run(`UPDATE semesters SET term = CASE WHEN name LIKE '%Spring%' THEN 'Spring' WHEN name LIKE '%Summer%' THEN 'Summer' ELSE 'Fall' END`);

  // ── instructors ──
  const departments = (await all("SELECT DISTINCT department FROM courses")).map((d) => d.department);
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
      ids.push(Number((await run("INSERT INTO instructors (name, email, department) VALUES (?, ?, ?)", `Dr. ${first} ${last}`, email, dept)).lastInsertRowid));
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
  const courseInfo = new Map((await all("SELECT code, credits, department FROM courses")).map((c) => [c.code, c]));

  async function createSection(semesterId, code, sectionNo, capacity) {
    const course = courseInfo.get(code);
    const isLab = /L$/.test(code) || course.credits <= 1;
    const [days, start, end] = pick(isLab ? LAB_SLOTS : LECTURE_SLOTS);
    const key = `${semesterId}|${days}|${start}`;
    const used = roomUse.get(key) || 0;
    roomUse.set(key, used + 1);
    const room = isLab ? `Lab ${(used % 24) + 1}` : rooms[used % rooms.length];
    return Number((await run(
      `INSERT INTO sections (semester_id, course_code, section_no, instructor_id, room, days, start_time, end_time, capacity)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      semesterId, code, sectionNo, pick(instructorsByDept.get(course.department)), room, days, start, end, capacity,
    )).lastInsertRowid);
  }

  // Current semester: every course used by a study plan or a required category, plus some electives.
  const offered = new Set((await all("SELECT DISTINCT course_code AS c FROM program_plan WHERE course_code IS NOT NULL")).map((r) => r.c));
  for (const r of await all("SELECT course_code AS c, category FROM program_courses")) {
    if (!/elective/i.test(r.category) || rand() < 0.35) offered.add(r.c);
  }
  const popularity = new Map((await all("SELECT course_code AS c, COUNT(*) AS n FROM program_courses GROUP BY course_code")).map((r) => [r.c, r.n]));
  for (const code of [...offered].sort()) {
    const count = (popularity.get(code) || 1) >= 6 ? 2 : 1;
    for (let s = 1; s <= count; s++) await createSection(currentId, code, `${s}`.padStart(2, "0"), pick([25, 30, 35, 40]));
  }

  // Past-semester sections are created on demand when students' history needs them.
  const pastSection = new Map();
  const sectionFor = async (semesterId, code) => {
    const key = `${semesterId}|${code}`;
    if (!pastSection.has(key)) pastSection.set(key, await createSection(semesterId, code, "01", 40));
    return pastSection.get(key);
  };
  const currentSections = async (code) => (await all("SELECT id FROM sections WHERE semester_id = ? AND course_code = ?", currentId, code)).map((r) => r.id);

  // ── users ──
  const adminHash = bcrypt.hashSync(DEMO_ADMIN_PASSWORD || "Admin@1234", 10);
  const studentHash = bcrypt.hashSync(DEMO_STUDENT_PASSWORD || "Student@1234", 10);
  await run("INSERT INTO users (email, password_hash, role, first_name, last_name, phone) VALUES ('admin@liu.edu.lb', ?, 'admin', 'Registrar', 'Office', '+961 1 706881')", adminHash);
  await run("INSERT INTO users (email, password_hash, role, first_name, last_name, phone) VALUES ('finance@liu.edu.lb', ?, 'admin', 'Finance', 'Office', '+961 1 706882')", adminHash);

  const programsWithPlan = await all("SELECT program_id AS id, MAX(term_no) AS terms FROM program_plan GROUP BY program_id HAVING MAX(term_no) >= 4");
  let counter = 0;

  async function createStudent({ first, last, email, programId, admitIndex, ability, campus, gender }) {
    counter += 1;
    const studentNo = `${24 + Math.floor(admitIndex / 2)}${String(1000 + counter).padStart(6, "0")}`;
    const userId = Number((await run(
      "INSERT INTO users (email, password_hash, role, first_name, last_name, phone) VALUES (?, ?, 'student', ?, ?, ?)",
      email || `${studentNo}@students.liu.edu.lb`, studentHash, first, last, `+961 ${pick(["3", "70", "71", "76", "81"])} ${Math.floor(between(100000, 999999))}`,
    )).lastInsertRowid);
    await run(
      `INSERT INTO students (user_id, student_no, program_id, campus, admission_semester_id, date_of_birth, gender, nationality, address)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'Lebanese', ?)`,
      userId, studentNo, programId, campus || pick(CAMPUSES), admitIndex < semesterIds.length ? semesterIds[admitIndex] : currentId,
      `${2000 + Math.floor(between(1, 7))}-0${Math.floor(between(1, 9))}-1${Math.floor(between(0, 9))}`,
      gender || pick(["Female", "Male"]), `${pick(CAMPUSES)}, Lebanon`,
    );

    // Completed semesters follow the program's study plan.
    const plan = await all("SELECT * FROM program_plan WHERE program_id = ? ORDER BY term_no, id", programId);
    const electives = await all("SELECT course_code AS code, category FROM program_courses WHERE program_id = ? AND category LIKE '%lective%'", programId);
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
        await run(
          `INSERT INTO enrollments (student_id, section_id, status, coursework, midterm, final, letter_grade, grade_points, published)
           VALUES (?, ?, 'completed', ?, ?, ?, ?, ?, 1)`,
          userId, await sectionFor(semesterIds[k], code), scores.coursework, scores.midterm, scores.final, letter, points,
        );
      }
    }
    return userId;
  }

  // Demo student 1: final-year Computer Science student (has a failed course to retake).
  const karim = await createStudent({ first: "Karim", last: "Haddad", email: "student@liu.edu.lb", programId: "arts-sciences-computer-science", admitIndex: 0, ability: 86, campus: "Beirut", gender: "Male" });
  await run(
    `UPDATE enrollments SET coursework = 55, midterm = 48, final = 52, letter_grade = 'F', grade_points = 0
      WHERE student_id = ? AND section_id IN (SELECT id FROM sections WHERE course_code = 'MATH375')`,
    karim,
  );
  // Karim is registered in two final-year courses (fixed, clash-free times for the demo).
  const karimSlots = { CSCI490: ["TR", "09:30", "10:45", "Block C · 301"], CSCI451: ["TR", "11:00", "12:15", "Block C · 302"] };
  for (const [code, [days, start, end, room]] of Object.entries(karimSlots)) {
    const [sectionId] = await currentSections(code);
    if (!sectionId) continue;
    await run("UPDATE sections SET days = ?, start_time = ?, end_time = ?, room = ? WHERE id = ?", days, start, end, room, sectionId);
    await run("INSERT INTO enrollments (student_id, section_id) VALUES (?, ?)", karim, sectionId);
  }

  // Demo student 2: Business student with an overdue balance (financial hold).
  const maya = await createStudent({ first: "Maya", last: "Khoury", email: "maya@liu.edu.lb", programId: "business-business-management", admitIndex: 2, ability: 78, campus: "Saida", gender: "Female" });

  // Everyone else.
  const others = [];
  for (let i = 0; i < 140; i++) {
    const program = pick(programsWithPlan);
    others.push(await createStudent({ first: pick(FIRST), last: pick(LAST), programId: program.id, admitIndex: Math.floor(rand() * 6), ability: between(62, 94) }));
  }

  // Current-semester registrations for most students: their next study-plan term.
  for (const id of others) {
    if (rand() < 0.25) continue;
    const s = await getStudent(id);
    const done = new Set((await all(
      `SELECT sec.course_code AS c FROM enrollments e JOIN sections sec ON sec.id = e.section_id WHERE e.student_id = ?`, id,
    )).map((r) => r.c));
    const nextTerm = (await one(
      `SELECT MIN(term_no) AS t FROM program_plan WHERE program_id = ? AND course_code IS NOT NULL
          AND course_code NOT IN (SELECT sec.course_code FROM enrollments e JOIN sections sec ON sec.id = e.section_id WHERE e.student_id = ?)`,
      s.program_id, id,
    )).t;
    if (!nextTerm) continue;
    const busy = [];
    for (const item of await all("SELECT course_code AS c FROM program_plan WHERE program_id = ? AND term_no = ? AND course_code IS NOT NULL", s.program_id, nextTerm)) {
      if (done.has(item.c)) continue;
      const free = (await all(
        `SELECT sec.* FROM sections sec WHERE sec.semester_id = ? AND sec.course_code = ?
            AND (SELECT COUNT(*) FROM enrollments e WHERE e.section_id = sec.id) < sec.capacity`,
        currentId, item.c,
      )).find((sec) => !busy.some((b) => [...b.days].some((d) => sec.days.includes(d)) && b.start_time < sec.end_time && sec.start_time < b.end_time));
      if (!free) continue;
      busy.push(free);
      await run("INSERT INTO enrollments (student_id, section_id) VALUES (?, ?)", id, free.id);
    }
  }

  // ── payments ──
  let receipt = 1000;
  const pay = async (studentId, semesterId, amount, date) =>
    await run(
      "INSERT INTO payments (student_id, semester_id, amount, method, reference, receipt_no, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, 2, ?)",
      studentId, semesterId, amount, pick(["cash", "card", "bank transfer"]), "", `RC-${++receipt}`, `${date} 10:${String(receipt % 60).padStart(2, "0")}:00`,
    );
  const semesters = await all("SELECT * FROM semesters ORDER BY start_date");
  for (const { id } of await all("SELECT user_id AS id FROM students")) {
    const student = await getStudent(id);
    for (const sem of semesters) {
      const st = await semesterStatement(student, sem, sem.start_date);
      if (st.total <= 0) continue;
      if (sem.is_current) {
        if (rand() < 0.5) await pay(id, sem.id, st.installments[0].amount, addDays(today, -Math.floor(between(1, 9))));
      } else if (id === maya && sem.name === "Fall 2026") {
        await pay(id, sem.id, st.installments[0].amount, sem.installment_1);
      } else {
        const half = Math.round(st.total / 2 * 100) / 100;
        await pay(id, sem.id, half, sem.installment_1);
        await pay(id, sem.id, Math.round((st.total - half) * 100) / 100, sem.installment_3);
      }
    }
  }

  // ── requests & announcements ──
  const ask = async (studentId, type, details, reason, status = "pending", note = null, daysAgo = 2) =>
    await run(
      `INSERT INTO requests (student_id, type, details, reason, status, decision_note, decided_by, decided_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      studentId, type, JSON.stringify(details), reason, status, note, status === "pending" ? null : 1,
      status === "pending" ? null : `${addDays(today, -daysAgo + 1)} 12:00:00`, `${addDays(today, -daysAgo)} 09:30:00`,
    );
  await ask(karim, "financial_aid", { percent: 20 }, "I maintain a GPA above 3.3 and my family's income dropped this year.", "pending", null, 1);
  await ask(maya, "course_override", { courseCode: "MGMT300", courseName: "Principles of Management" }, "I need this course to stay on track for graduation.", "rejected", "Please settle the overdue balance first.", 6);
  await ask(others[3], "major_change", { programId: "arts-sciences-information-technology", programName: "Information Technology" }, "I discovered I enjoy networking and systems more than my current major.", "pending", null, 3);
  await ask(others[7], "financial_aid", { percent: 30 }, "I am supporting my younger siblings and work part time.", "pending", null, 2);
  await ask(others[12], "course_override", { courseCode: "CSCI390", courseName: "Web Programming" }, "I completed an equivalent course at my previous university.", "approved", "Equivalent course verified.", 9);

  const announce = async (title, body, audience, daysAgo) =>
    await run("INSERT INTO announcements (title, body, audience, created_at) VALUES (?, ?, ?, ?)", title, body, audience, `${addDays(today, -daysAgo)} 08:00:00`);
  await announce("Spring 2027 registration is open", "Register through the student portal before the registration deadline. Use the AI advisor to plan a clash-free schedule.", "all", 9);
  await announce("First installment due date", "The first Spring 2027 tuition installment is due on the date shown in your Finance page. A $20 penalty applies to late installments.", "students", 5);
  await announce("Career fair on the Beirut campus", "Meet more than 40 employers from tech, banking and healthcare in the main hall.", "all", 3);
  await announce("Library extended hours", "During the final exam period, the library stays open until midnight.", "students", 1);
  await shareSections();
});

if (ADMIN_EMAIL && ADMIN_PASSWORD) {
  const email = ADMIN_EMAIL.trim().toLowerCase();
  // Using one of the sample addresses takes that account over.
  const taken = await one("SELECT id, role FROM users WHERE email = ?", email);
  if (!taken) {
    await createAdmin({ email, password: ADMIN_PASSWORD, firstName: "System", lastName: "Administrator" });
  } else if (taken.role === "admin") {
    await run("UPDATE users SET password_hash = ? WHERE id = ?", await bcrypt.hash(ADMIN_PASSWORD, 10), taken.id);
  } else {
    throw new Error(`${email} belongs to a demo student. Use another ADMIN_EMAIL.`);
  }
  console.log(`Your administrator account: ${email}`);
}

const counts = await one(
  `SELECT (SELECT COUNT(*) FROM programs) AS programs, (SELECT COUNT(*) FROM courses) AS courses,
          (SELECT COUNT(*) FROM students) AS students, (SELECT COUNT(*) FROM sections) AS sections,
          (SELECT COUNT(*) FROM enrollments) AS enrollments, (SELECT COUNT(*) FROM payments) AS payments`,
);
console.log("Demo data loaded:", counts);
if (DEMO_ADMIN_PASSWORD || DEMO_STUDENT_PASSWORD) {
  console.log("Demo accounts → admin@liu.edu.lb · student@liu.edu.lb · maya@liu.edu.lb (with the passwords you set)");
} else {
  console.log("Demo logins → admin@liu.edu.lb / Admin@1234 · student@liu.edu.lb / Student@1234 · maya@liu.edu.lb / Student@1234");
}
if (process.argv[1]?.endsWith("demo.js")) await db.close();
