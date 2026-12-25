/**
 * OPTIONAL DEMO DATA. Adds more sample students to a database that already holds
 * the demo data (demo.js), so that courses and sections look populated.
 *
 *   npm run demo:students
 *
 * It only adds rows: existing accounts, passwords, registrations, grades and
 * payments stay exactly as they are, and it is safe to run while the site is up.
 * Everything is one transaction. Running it again adds nothing. The new students share the demo student's current password.
 *
 * The students follow the portal's own rules: prerequisites, study plan, elective
 * slots, credit limit, seats and no time clashes.
 */
import { all, db, insertMany, one, transaction } from "./index.js";
import { shareSections } from "./demo-instructors.js";
import { CAMPUSES, currentSemester, missingPrerequisites, overlaps, prerequisiteMap } from "../lib/academic.js";
import { REGISTRATION_FEE } from "../lib/finance.js";
import { isPassing, letterFor, totalScore } from "../lib/grades.js";
import { round2 } from "../lib/http.js";

const FIRST = {
  Female: ["Maya", "Rana", "Lea", "Nour", "Sara", "Lara", "Yara", "Dana", "Mira", "Joelle", "Rita", "Hiba", "Zeina", "Nadine", "Aya", "Farah", "Christelle", "Layal", "Reem", "Celine", "Ghida", "Jana", "Lynn", "Mariam", "Perla", "Rasha", "Sirine", "Tala", "Yasmine", "Zahraa", "Batoul", "Carla", "Diala", "Elissa", "Fatima", "Hala", "Joanna", "Lama", "Malak", "Racha"],
  Male: ["Ali", "Hadi", "Omar", "Jad", "Hassan", "Rami", "Ziad", "Fadi", "Tarek", "Ahmad", "Samir", "Elie", "Bilal", "Majd", "Wael", "Khaled", "Mohammad", "Georges", "Hussein", "Adam", "Anthony", "Bassel", "Charbel", "Daniel", "Firas", "Ghassan", "Ibrahim", "Joseph", "Karl", "Mahdi", "Marwan", "Nabil", "Nader", "Patrick", "Ralph", "Rayan", "Salim", "Toufic", "Walid", "Youssef"],
};
const LAST = ["Haddad", "Khoury", "Saleh", "Nassar", "Hamdan", "Aoun", "Mansour", "Fakhoury", "Zein", "Harb", "Chehab", "Daher", "Ghanem", "Hijazi", "Itani", "Jaber", "Karam", "Moussa", "Najjar", "Rizk", "Sabbagh", "Tannous", "Yassine", "Zaher", "Assaf", "Bazzi", "Chamoun", "Dib", "Fares", "Hobeika", "Abboud", "Awad", "Azar", "Barakat", "Bitar", "Darwish", "Eid", "Farhat", "Gemayel", "Hajj", "Issa", "Jomaa", "Kassem", "Lahoud", "Maalouf", "Matar", "Nehme", "Obeid", "Qassir", "Raad", "Saab", "Salameh", "Shaheen", "Sleiman", "Tabbara", "Wehbe", "Younes", "Zeidan", "Ziadeh", "Zoghbi"];

// Summer terms that some engineering plans need. The demo semesters only have Fall and Spring.
const SUMMERS = [
  ["Summer 2025", "2025-06-23", "2025-09-05"],
  ["Summer 2026", "2026-06-22", "2026-09-04"],
];
const PAST_CAPACITY = 40;
const SEATS_KEPT_FREE = 5; // so that registration still works everywhere during a presentation
const MAX_NEW_STUDENTS = 3000;
const ALREADY_FILLED = 1000; // demo.js alone creates 142 students

const LECTURE_SLOTS = [
  ["MW", "08:00", "09:15"], ["MW", "09:30", "10:45"], ["MW", "11:00", "12:15"], ["MW", "12:30", "13:45"], ["MW", "14:00", "15:15"],
  ["TR", "08:00", "09:15"], ["TR", "09:30", "10:45"], ["TR", "11:00", "12:15"], ["TR", "12:30", "13:45"], ["TR", "14:00", "15:15"],
  ["MW", "15:30", "16:45"], ["TR", "15:30", "16:45"], ["F", "09:00", "11:45"],
];
const LAB_SLOTS = [["M", "17:00", "19:00"], ["T", "17:00", "19:00"], ["W", "17:00", "19:00"], ["R", "17:00", "19:00"], ["F", "12:00", "14:00"]];

const isElective = (category) => /elective/i.test(category || "");
const slotKind = (text) => (/general/i.test(text) ? "general" : "major");
const addDays = (date, days) => {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** Deterministic random numbers, so every run gives the same data. */
function randomizer(seed) {
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    rand,
    pick: (list) => list[Math.floor(rand() * list.length)],
    between: (min, max) => min + rand() * (max - min),
  };
}

const { rand, pick, between } = randomizer(2027);
const score = (value) => Math.max(0, Math.min(100, Math.round(value)));

/** The program's official study plan, or one built from its curriculum when it has none. */
function planTerms(programId, planRows, curriculum, prereqs, credits) {
  const rows = planRows.filter((r) => r.program_id === programId);
  if (rows.length) {
    const terms = [];
    for (const r of rows) (terms[r.term_no - 1] ||= { summer: /summer/i.test(r.term_label), items: [] }).items.push(r);
    return terms;
  }
  const left = [...curriculum.values()].sort((a, b) => Number(isElective(a.category)) - Number(isElective(b.category)) || a.code.localeCompare(b.code));
  const terms = [];
  const placed = new Set();
  while (left.length) {
    const items = [];
    let load = 0;
    for (const c of [...left]) {
      if (load + c.credits > credits) continue;
      if (missingPrerequisites(c.code, placed, curriculum, prereqs).length) continue;
      items.push({ course_code: c.code });
      load += c.credits;
      left.splice(left.indexOf(c), 1);
    }
    if (!items.length) break;
    items.forEach((i) => placed.add(i.course_code));
    terms.push({ summer: false, items });
  }
  return terms;
}

/** Past semesters for the terms before `term`, ending just before the current one; null when history is too short. */
function pastSemesters(terms, term, semesters) {
  for (let start = semesters.length; start >= 0; start--) {
    const used = [];
    let at = start;
    for (const t of terms.slice(0, term - 1)) {
      while (!t.summer && semesters[at]?.term === "Summer") at++;
      if (!semesters[at]) break;
      used.push(semesters[at++]);
    }
    if (used.length === term - 1) return used;
  }
  return null;
}

export async function addDemoStudents() {
  return transaction(async () => {
    const demoStudent = await one("SELECT id, password_hash FROM users WHERE email = 'student@liu.edu.lb' AND role = 'student'");
    const semester = await currentSemester();
    if (!demoStudent || !semester || !await one("SELECT 1 FROM users WHERE email = 'maya@liu.edu.lb'")) {
      throw new Error("The demo data is not loaded here, so nothing was added. This command never runs on a real installation.");
    }
    if ((await one("SELECT COUNT(*) AS n FROM students")).n >= ALREADY_FILLED) return null;
    const cashier = (await one("SELECT id FROM users WHERE role = 'admin' ORDER BY (email = 'finance@liu.edu.lb') DESC, id LIMIT 1"))?.id ?? null;

    // ── what is already there ──
    const programs = await all("SELECT id, level, credit_rate FROM programs ORDER BY id");
    const planRows = await all("SELECT * FROM program_plan ORDER BY program_id, term_no, id");
    const prereqs = await prerequisiteMap();
    const courses = new Map((await all("SELECT code, credits, department FROM courses")).map((c) => [c.code, c]));
    const curricula = new Map(programs.map((p) => [p.id, new Map()]));
    for (const r of await all("SELECT program_id, course_code AS code, category FROM program_courses ORDER BY course_code")) {
      curricula.get(r.program_id).set(r.code, { ...r, credits: courses.get(r.code).credits });
    }
    const instructors = new Map();
    for (const i of await all("SELECT id, department FROM instructors ORDER BY id")) {
      instructors.set(i.department, [...(instructors.get(i.department) || []), i.id]);
    }

    for (const [name, start, end] of SUMMERS) {
      if (start >= semester.start_date) continue;
      await insertMany(
        "semesters",
        ["name", "term", "start_date", "end_date", "registration_start", "registration_end", "drop_deadline", "installment_1", "installment_2", "installment_3", "installment_4"],
        [[name, "Summer", start, end, addDays(start, -14), addDays(start, 5), addDays(start, 10), addDays(start, 7), addDays(start, 21), addDays(start, 35), addDays(start, 49)]],
        "ON CONFLICT (name) DO NOTHING",
      );
    }
    const past = await all("SELECT * FROM semesters WHERE start_date < ? ORDER BY start_date", semester.start_date);

    const bySemesterCourse = new Map();
    const sectionsOf = (semesterId, code) => {
      const key = `${semesterId}|${code}`;
      if (!bySemesterCourse.has(key)) bySemesterCourse.set(key, []);
      return bySemesterCourse.get(key);
    };
    const roomBookings = new Map();
    const bookRoom = (s) => {
      const key = `${s.semester_id}|${s.room}`;
      roomBookings.set(key, [...(roomBookings.get(key) || []), s]);
    };
    let nextSectionId = 1;
    for (const s of await all(
      `SELECT s.*, (SELECT COUNT(*) FROM enrollments e WHERE e.section_id = s.id AND e.status != 'dropped') AS enrolled
         FROM sections s ORDER BY s.id`,
    )) {
      nextSectionId = Math.max(nextSectionId, s.id + 1);
      bookRoom(s);
      if (s.status !== "open") continue;
      s.goal = Math.min(Math.round(between(5, 11)), s.capacity - SEATS_KEPT_FREE);
      sectionsOf(s.semester_id, s.course_code).push(s);
    }

    // ── past sections: join one with a free seat and no clash, or open another ──
    const newSections = [];
    const pastSectionFor = (semesterId, code, schedule) => {
      const options = sectionsOf(semesterId, code);
      const free = options.find((s) => s.enrolled < s.capacity && !schedule.some((x) => overlaps(x, s)));
      if (free) return free;
      const isLab = /L$/.test(code) || courses.get(code).credits <= 1;
      const slots = (isLab ? LAB_SLOTS : LECTURE_SLOTS).map(([days, start_time, end_time]) => ({ days, start_time, end_time }));
      const open = slots.filter((s) => !schedule.some((x) => overlaps(x, s)));
      if (!open.length) return null;
      const slot = pick(open);
      let room;
      for (let n = 0; !room; n++) {
        const name = isLab ? `Lab ${n + 1}` : `Block ${"ABCDEF"[Math.floor(n / 30) % 6]} · ${101 + (n % 30) + 100 * Math.floor(n / 180)}`;
        if (!(roomBookings.get(`${semesterId}|${name}`) || []).some((x) => overlaps(x, slot))) room = name;
      }
      const taken = new Set(options.map((s) => s.section_no));
      let no = 1;
      while (taken.has(String(no).padStart(2, "0"))) no++;
      const section = {
        id: nextSectionId++, semester_id: semesterId, course_code: code, section_no: String(no).padStart(2, "0"),
        instructor_id: pick(instructors.get(courses.get(code).department) || [null]), room, ...slot, capacity: PAST_CAPACITY, enrolled: 0,
      };
      options.push(section);
      bookRoom(section);
      newSections.push(section);
      return section;
    };

    // ── new rows, collected in memory ──
    const rows = { users: [], students: [], enrollments: [], payments: [] };
    let nextUserId = (await one("SELECT COALESCE(MAX(id), 0) + 1 AS id FROM users")).id;
    let receipt = (await one("SELECT COALESCE(MAX(substring(receipt_no FROM '^RC-([0-9]{1,8})$')::int), 1000) AS n FROM payments")).n;
    const lastNo = new Map();
    for (const { student_no: no } of await all("SELECT student_no FROM students WHERE student_no ~ '^[0-9]{8}$'")) {
      lastNo.set(no.slice(0, 2), Math.max(lastNo.get(no.slice(0, 2)) || 0, Number(no)));
    }
    const names = new Set((await all("SELECT first_name || ' ' || last_name AS name FROM users")).map((r) => r.name));
    const now = new Date();
    const today = now.toISOString().slice(0, 10);

    const deficit = (s) => Math.max(0, s.goal - s.enrolled);
    const currentSections = (code) => sectionsOf(semester.id, code);
    const wanted = (code) => currentSections(code).some((s) => deficit(s) > 0);

    // One group per program and study-plan term that students can be in this semester.
    const groups = [];
    for (const program of programs) {
      const curriculum = curricula.get(program.id);
      const terms = planTerms(program.id, planRows, curriculum, prereqs, program.level === "Graduate" ? 12 : 16);
      terms.forEach((term, i) => {
        const history = pastSemesters(terms, i + 1, past);
        if (history) groups.push({ program, curriculum, terms, term: i + 1, history, failures: 0 });
      });
    }

    /** Builds one student of a group in memory. Returns null when it would not help to fill any section. */
    const buildStudent = ({ program, curriculum, terms, term, history }) => {
      const ability = between(68, 95);
      const passed = new Set();
      const taken = new Set();
      const slots = { general: 0, major: 0 }; // elective slots still open
      for (const t of terms) for (const item of t.items) if (!item.course_code) slots[slotKind(item.title)] += 1;
      const planned = new Set(terms.flatMap((t) => t.items.map((i) => i.course_code)).filter(Boolean));
      const electives = [...curriculum.values()].filter((c) => isElective(c.category) && !planned.has(c.code));
      const allowed = (code) => !taken.has(code) && !missingPrerequisites(code, passed, curriculum, prereqs).length;

      const completed = [];
      history.forEach((sem, k) => {
        const schedule = [];
        const results = [];
        for (const item of terms[k].items) {
          let code = item.course_code;
          if (!code) {
            if (rand() < 0.35) continue; // some students leave an elective for later
            const kind = slotKind(item.title);
            code = pick(electives.filter((c) => slotKind(c.category) === kind && allowed(c.code)))?.code;
            if (code) slots[kind] -= 1;
          }
          if (!code || !allowed(code)) continue;
          const section = pastSectionFor(sem.id, code, schedule);
          if (!section) continue;
          schedule.push(section);
          taken.add(code);
          const target = ability + between(-9, 9);
          const marks = { coursework: score(target + between(-4, 8)), midterm: score(target + between(-9, 6)), final: score(target + between(-9, 8)) };
          const { letter, points } = letterFor(totalScore(marks));
          results.push({ code, sem, section, marks, letter, points });
        }
        for (const r of results) if (isPassing(r.letter)) passed.add(r.code);
        completed.push(...results);
        for (const r of results) r.section.enrolled += 1;
      });
      for (const r of completed) if (!isPassing(r.letter)) taken.delete(r.code); // may be retaken now

      // This semester: the plan's next term first, then electives and other open courses that need students.
      const maxCredits = program.level === "Graduate" ? 12 : Math.min(semester.max_credits, 18);
      const enough = program.level === "Graduate" ? 9 : 15;
      const schedule = [];
      let credits = 0;
      let helped = 0;
      const register = (code, onlyWanted) => {
        const c = curriculum.get(code) || courses.get(code);
        if (!allowed(code) || credits + c.credits > maxCredits) return false;
        const section = currentSections(code)
          .filter((s) => s.enrolled < s.capacity - SEATS_KEPT_FREE && (!onlyWanted || deficit(s) > 0) && !schedule.some((x) => overlaps(x, s)))
          .sort((a, b) => deficit(b) - deficit(a))[0];
        if (!section) return false;
        if (deficit(section) > 0) helped += 1;
        schedule.push(section);
        taken.add(code);
        credits += c.credits;
        return true;
      };
      const next = terms[term - 1].items.map((i) => i.course_code).filter((c) => c && curriculum.has(c));
      // Courses that need students choose their time first, so two plan courses that clash both get their turn.
      const need = (code) => Math.max(0, ...currentSections(code).map((s) => deficit(s) / s.goal));
      for (const code of next.map((c) => [c, need(c)]).sort((a, b) => b[1] - a[1]).map(([c]) => c)) register(code, false);
      const fillers = [...curriculum.values()]
        .filter((c) => wanted(c.code))
        .map((c) => ({ ...c, need: Math.max(...currentSections(c.code).map(deficit)) + rand() }))
        .sort((a, b) => b.need - a.need);
      for (const c of fillers) {
        if (credits >= enough) break;
        const slot = isElective(c.category) && !planned.has(c.code) ? slotKind(c.category) : null;
        if (slot && slots[slot] <= 0) continue;
        if (register(c.code, true) && slot) slots[slot] -= 1;
      }
      for (const s of schedule) s.enrolled += 1;
      const undo = () => {
        for (const s of schedule) s.enrolled -= 1;
        for (const r of completed) r.section.enrolled -= 1;
      };
      if (!helped) {
        undo();
        return null;
      }
      return { program, history, completed, schedule };
    };

    const save = ({ program, history, completed, schedule }) => {
      const gender = rand() < 0.5 ? "Female" : "Male";
      let first, last;
      do {
        first = pick(FIRST[gender]);
        last = pick(LAST);
      } while (names.has(`${first} ${last}`));
      names.add(`${first} ${last}`);

      const id = nextUserId++;
      const admission = history[0] ?? semester;
      const year = Number(admission.start_date.slice(0, 4)) - (admission.term === "Fall" ? 0 : 1); // academic year
      const yy = String(year).slice(2);
      const studentNo = String((lastNo.get(yy) || Number(`${yy}000000`)) + 1);
      lastNo.set(yy, Number(studentNo));
      const born = year - (program.level === "Undergraduate" ? 18 : 22) - Math.floor(rand() * 2);
      const campus = pick(CAMPUSES);
      rows.users.push([
        id, `${studentNo}@students.liu.edu.lb`, demoStudent.password_hash, "student", first, last,
        `+961 ${pick(["3", "70", "71", "76", "81"])} ${Math.floor(between(100000, 999999))}`,
        `${admission === semester ? addDays(today, -5) : addDays(admission.start_date, -20)} 09:00:00`,
      ]);
      rows.students.push([
        id, studentNo, program.id, campus, admission.id,
        `${born}-${String(1 + Math.floor(rand() * 12)).padStart(2, "0")}-${String(1 + Math.floor(rand() * 28)).padStart(2, "0")}`,
        gender, "Lebanese", `${campus}, Lebanon`,
      ]);
      for (const r of completed) {
        rows.enrollments.push([
          id, r.section.id, "completed", r.marks.coursework, r.marks.midterm, r.marks.final, r.letter, r.points, 1,
          `${addDays(r.sem.start_date, -7)} 10:00:00`,
        ]);
      }
      const registeredOn = `${addDays(today, -1 - Math.floor(rand() * 8))} 11:00:00`;
      for (const s of schedule) rows.enrollments.push([id, s.id, "registered", null, null, null, null, null, 0, registeredOn]);

      // Past semesters are paid in two halves; about half have paid the first installment of the current one.
      const pay = (semesterId, amount, date) => rows.payments.push([
        id, semesterId, amount, pick(["cash", "card", "bank transfer"]), "", `RC-${++receipt}`, cashier, `${date} 10:${String(receipt % 60).padStart(2, "0")}:00`,
      ]);
      const bill = (codes) => round2(codes.reduce((sum, code) => sum + courses.get(code).credits, 0) * program.credit_rate + REGISTRATION_FEE);
      for (const sem of history) {
        const codes = completed.filter((r) => r.sem === sem).map((r) => r.code);
        if (!codes.reduce((sum, code) => sum + courses.get(code).credits, 0)) continue;
        const total = bill(codes);
        const half = round2(total / 2);
        pay(sem.id, half, sem.installment_1);
        pay(sem.id, round2(total - half), sem.installment_3);
      }
      if (rand() < 0.5) {
        const total = bill(schedule.map((s) => s.course_code));
        pay(semester.id, Math.floor((total / 4) * 100) / 100, addDays(today, -1 - Math.floor(rand() * 8)));
      }
    };

    // ── always add to the group whose courses need students the most ──
    while (rows.users.length < MAX_NEW_STUDENTS) {
      let best = null;
      let bestNeed = 0;
      for (const g of groups) {
        if (g.failures >= 5) continue;
        const codes = new Set(g.terms[g.term - 1].items.map((i) => i.course_code).filter(Boolean));
        let need = [...codes].filter(wanted).length;
        // Electives and other open courses count less: they only fill the rest of a timetable.
        for (const c of g.curriculum.values()) if (!codes.has(c.code) && wanted(c.code)) need += 0.05;
        need -= g.failures;
        if (need > bestNeed) [best, bestNeed] = [g, need];
      }
      if (!best) break;
      const student = buildStudent(best);
      if (student) {
        best.failures = 0;
        save(student);
      } else best.failures += 1;
    }

    // ── write everything ──
    const usedSections = new Set(rows.enrollments.map((e) => e[1]));
    const sectionColumns = ["id", "semester_id", "course_code", "section_no", "instructor_id", "room", "days", "start_time", "end_time", "capacity"];
    await insertMany("sections", sectionColumns, newSections.filter((s) => usedSections.has(s.id)).map((s) => sectionColumns.map((c) => s[c])));
    await insertMany("users", ["id", "email", "password_hash", "role", "first_name", "last_name", "phone", "created_at"], rows.users);
    await insertMany("students", ["user_id", "student_no", "program_id", "campus", "admission_semester_id", "date_of_birth", "gender", "nationality", "address"], rows.students);
    await insertMany("enrollments", ["student_id", "section_id", "status", "coursework", "midterm", "final", "letter_grade", "grade_points", "published", "created_at"], rows.enrollments);
    await insertMany("payments", ["student_id", "semester_id", "amount", "method", "reference", "receipt_no", "recorded_by", "created_at"], rows.payments);
    for (const table of ["users", "sections"]) {
      await one(`SELECT setval(pg_get_serial_sequence('${table}', 'id'), (SELECT MAX(id) FROM ${table}))`);
    }
    await shareSections();

    const filled = await one(
      `SELECT COUNT(*) AS sections, COUNT(*) FILTER (WHERE n = 0) AS empty, ROUND(AVG(n), 1) AS average
         FROM (SELECT (SELECT COUNT(*) FROM enrollments e WHERE e.section_id = s.id AND e.status = 'registered') AS n
                 FROM sections s WHERE s.semester_id = ? AND s.status = 'open') t`,
      semester.id,
    );
    return { studentsAdded: rows.users.length, registrationsAndGradesAdded: rows.enrollments.length, paymentsAdded: rows.payments.length, currentSemester: filled };
  });
}

if (process.argv[1]?.endsWith("demo-students.js")) {
  try {
    const added = await addDemoStudents();
    console.log(added ? "Sample students added:" : "The sample students are already here. Nothing was added.", added ?? "");
  } finally {
    await db.close();
  }
}
