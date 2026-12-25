import assert from "node:assert/strict";
import { before, describe, it } from "node:test";

process.env.DATABASE_DIR = "memory://";
delete process.env.DATABASE_URL;

let db, academic, finance, addDemoStudents, shareSections, snapshot, added, existing;
before(async () => {
  await import("../src/db/demo.js");
  db = await import("../src/db/index.js");
  academic = await import("../src/lib/academic.js");
  finance = await import("../src/lib/finance.js");
  ({ addDemoStudents } = await import("../src/db/demo-students.js"));
  ({ shareSections } = await import("../src/db/demo-instructors.js"));
  existing = (await db.one("SELECT MAX(id) AS id FROM users")).id;
  // Everything that belongs to the accounts and sections that were there before.
  const lastSection = (await db.one("SELECT MAX(id) AS id FROM sections")).id;
  snapshot = async () => JSON.stringify([
    await db.all("SELECT * FROM users WHERE id <= ? ORDER BY id", existing),
    await db.all("SELECT * FROM students WHERE user_id <= ? ORDER BY user_id", existing),
    await db.all("SELECT * FROM enrollments WHERE student_id <= ? ORDER BY id", existing),
    await db.all("SELECT * FROM payments WHERE student_id <= ? ORDER BY id", existing),
    await db.all("SELECT * FROM sections WHERE id <= ? ORDER BY id", lastSection),
  ]);
});

describe("extra sample students", () => {
  it("fills the sections without changing anything that was there", async () => {
    const old = await snapshot();
    added = await addDemoStudents();
    assert.equal(await snapshot(), old);
    assert.ok(added.studentsAdded > 1000);
    assert.ok(added.currentSemester.empty < added.currentSemester.sections * 0.02, `${added.currentSemester.empty} empty sections`);
    assert.equal(await addDemoStudents(), null, "a second run adds nothing");
  });

  it("follows the registration rules", async () => {
    const semester = await academic.currentSemester();
    const over = await db.all(
      `SELECT s.id FROM sections s JOIN enrollments e ON e.section_id = s.id AND e.status != 'dropped'
        WHERE EXISTS (SELECT 1 FROM enrollments n WHERE n.section_id = s.id AND n.student_id > ?)
        GROUP BY s.id HAVING COUNT(*) > s.capacity - CASE WHEN s.semester_id = ? THEN 5 ELSE 0 END`,
      existing, semester.id,
    );
    assert.equal(over.length, 0, "seats are left in every section");

    const prereqs = await academic.prerequisiteMap();
    const curricula = new Map();
    const history = Map.groupBy(await db.all(
      `SELECT e.student_id, e.status, e.letter_grade, sec.course_code AS code, sec.days, sec.start_time, sec.end_time,
              sec.semester_id, sem.start_date, c.credits, st.program_id
         FROM enrollments e JOIN sections sec ON sec.id = e.section_id JOIN semesters sem ON sem.id = sec.semester_id
         JOIN courses c ON c.code = sec.course_code JOIN students st ON st.user_id = e.student_id
        WHERE e.student_id > ? ORDER BY sem.start_date`, existing,
    ), (r) => r.student_id);
    for (const [id, rows] of history) {
      if (!curricula.has(rows[0].program_id)) curricula.set(rows[0].program_id, await academic.programCourseMap(rows[0].program_id));
      const curriculum = curricula.get(rows[0].program_id);
      const passed = new Set();
      for (const term of Map.groupBy(rows, (r) => r.semester_id).values()) {
        assert.ok(term.reduce((s, r) => s + r.credits, 0) <= 19, `student ${id}: credit limit`);
        term.forEach((a, i) => {
          assert.ok(!passed.has(a.code), `student ${id}: ${a.code} was already passed`);
          assert.deepEqual(academic.missingPrerequisites(a.code, passed, curriculum, prereqs), [], `student ${id}: ${a.code}`);
          for (const b of term.slice(i + 1)) assert.ok(!academic.overlaps(a, b), `student ${id}: ${a.code} clashes with ${b.code}`);
        });
        for (const r of term) if (r.letter_grade && r.letter_grade !== "F") passed.add(r.code);
      }
    }
  });

  it("gives no instructor two sections at once or more than five in a semester", async () => {
    const sections = await db.all("SELECT * FROM sections WHERE status != 'cancelled'");
    for (const list of Map.groupBy(sections, (s) => `${s.semester_id}|${s.instructor_id}`).values()) {
      assert.ok(list[0].instructor_id, "every section has an instructor");
      assert.ok(list.length <= 5);
      list.forEach((a, i) => list.slice(i + 1).forEach((b) => assert.ok(!academic.overlaps(a, b), `${a.id} and ${b.id}`)));
    }
    assert.deepEqual(await shareSections(), { instructorsAdded: 0, sectionsReassigned: 0 }, "a second run changes nothing");
  });

  it("leaves no new student with an overdue balance", async () => {
    const ids = await db.all("SELECT user_id AS id FROM students WHERE user_id > ? AND user_id % 25 = 0", existing);
    for (const { id } of ids) {
      const summary = await finance.financeSummary(await academic.getStudent(id));
      assert.equal(summary.overdue, 0, `student ${id}`);
      assert.equal(summary.refundDue, 0, `student ${id}`);
    }
  });

  it("lets the portal add accounts afterwards", async () => {
    const { lastInsertRowid } = await db.run(
      "INSERT INTO users (email, password_hash, role, first_name, last_name) VALUES ('new@example.com', 'x', 'applicant', 'New', 'Person')",
    );
    assert.ok(lastInsertRowid > existing + added.studentsAdded);
  });
});
