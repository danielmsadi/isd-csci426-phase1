/**
 * OPTIONAL DEMO DATA. Shares the sample sections between enough instructors, so
 * that nobody teaches two sections at the same time or too many in a semester.
 *
 *   npm run demo:instructors
 *
 * demo.js and demo-students.js already do this. Run it alone to repair a demo
 * database that was loaded before. It adds sample instructors where a department
 * needs them and changes only which instructor teaches a section: times, rooms,
 * students, grades and payments stay the same. A section keeps its instructor when
 * that is possible, so running it again changes nothing.
 */
import { all, db, insertMany, one, run, transaction } from "./index.js";
import { overlaps } from "../lib/academic.js";

const MAX_SECTIONS = 5; // per instructor and semester

const FIRST = ["Adel", "Amal", "Antoine", "Bassam", "Carole", "Dalal", "Dima", "Fouad", "Ghada", "Habib", "Hanan", "Hisham", "Imad", "Jihad", "Kamal", "Lina", "Maher", "Mazen", "Michel", "Mona", "Nada", "Nizar", "Paul", "Randa", "Riad", "Roula", "Salma", "Samar", "Sami", "Tony", "Wafaa", "Zeinab"];
const LAST = ["Abi Nader", "Akl", "Atallah", "Badr", "Baroudi", "Chidiac", "Dagher", "Doumit", "El Amine", "Fayad", "Freiha", "Ghosn", "Hachem", "Halabi", "Jabbour", "Kanaan", "Kfoury", "Makki", "Mroueh", "Nakhle", "Osman", "Rahme", "Saade", "Sfeir", "Shehadeh", "Tohme", "Trad", "Zakka"];

/** Fictional names in a fixed order that spreads first and last names. */
function* sampleNames() {
  for (let i = 0; i < FIRST.length * LAST.length; i++) {
    yield [FIRST[i % FIRST.length], LAST[((i % FIRST.length) * 5 + Math.floor(i / FIRST.length)) % LAST.length]];
  }
}

export async function shareSections() {
  return transaction(async () => {
    const demoStudent = await one("SELECT id FROM users WHERE email = 'student@liu.edu.lb' AND role = 'student'");
    if (!demoStudent || !await one("SELECT 1 FROM users WHERE email = 'maya@liu.edu.lb'")) {
      throw new Error("The demo data is not loaded here, so nothing was changed. This command never runs on a real installation.");
    }
    const instructors = await all("SELECT id, email, department FROM instructors ORDER BY id");
    const emails = new Set(instructors.map((i) => i.email));
    const byDepartment = Map.groupBy(instructors, (i) => i.department);
    let nextId = Math.max(0, ...instructors.map((i) => i.id)) + 1;
    const names = sampleNames();
    const added = [];
    const hire = (department) => {
      for (let next = names.next(); !next.done; next = names.next()) {
        const [first, last] = next.value;
        const email = `${first}.${last}`.toLowerCase().replaceAll(" ", "") + "@liu.edu.lb";
        if (emails.has(email)) continue;
        emails.add(email);
        const person = { id: nextId++, name: `Dr. ${first} ${last}`, email, department };
        added.push(person);
        byDepartment.set(department, [...(byDepartment.get(department) || []), person]);
        return person;
      }
      throw new Error("There are not enough sample names for the instructors. Nothing was changed.");
    };

    // The demo students' own sections choose first, so their timetables keep the same instructors.
    const sections = await all(
      `SELECT s.id, s.semester_id, s.instructor_id, s.days, s.start_time, s.end_time, c.department
         FROM sections s JOIN courses c ON c.code = s.course_code
        WHERE s.status != 'cancelled'
        ORDER BY EXISTS (SELECT 1 FROM enrollments e JOIN users u ON u.id = e.student_id
                          WHERE e.section_id = s.id AND u.email IN ('student@liu.edu.lb', 'maya@liu.edu.lb')) DESC, s.id`,
    );
    const teaching = new Map(); // "semester|instructor" → sections
    const load = (s, id) => teaching.get(`${s.semester_id}|${id}`) || [];
    const isFree = (s, id) => load(s, id).length < MAX_SECTIONS && !load(s, id).some((x) => overlaps(x, s));
    const assign = (s, id) => teaching.set(`${s.semester_id}|${id}`, [...load(s, id), s]);

    const waiting = [];
    for (const s of sections) {
      if (s.instructor_id && isFree(s, s.instructor_id)) assign(s, s.instructor_id);
      else waiting.push(s);
    }
    for (const s of waiting) {
      const person = (byDepartment.get(s.department) || [])
        .filter((i) => isFree(s, i.id))
        .sort((a, b) => load(s, a.id).length - load(s, b.id).length)[0] ?? hire(s.department);
      assign(s, person.id);
      s.new_instructor = person.id;
    }

    await insertMany("instructors", ["id", "name", "email", "department"], added.map((i) => [i.id, i.name, i.email, i.department]));
    if (added.length) await one("SELECT setval(pg_get_serial_sequence('instructors', 'id'), (SELECT MAX(id) FROM instructors))");
    await run(
      `UPDATE sections s SET instructor_id = n.instructor_id
         FROM unnest(?::int[], ?::int[]) AS n (section_id, instructor_id) WHERE s.id = n.section_id`,
      waiting.map((s) => s.id), waiting.map((s) => s.new_instructor),
    );
    return { instructorsAdded: added.length, sectionsReassigned: waiting.length };
  });
}

if (process.argv[1]?.endsWith("demo-instructors.js")) {
  try {
    console.log("Sections shared between instructors:", await shareSections());
  } finally {
    await db.close();
  }
}
