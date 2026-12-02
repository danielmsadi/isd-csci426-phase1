import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { before, describe, it } from "node:test";
import request from "supertest";

// A fresh installation: only the official catalog, no people or records.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "isd-setup-"));
process.env.DATABASE_FILE = path.join(dir, "fresh.db");
delete process.env.ANTHROPIC_API_KEY;

let app;
before(async () => {
  const { ensureCatalog } = await import("../src/db/setup.js");
  ensureCatalog();
  const { createApp } = await import("../src/app.js");
  app = createApp();
});

describe("fresh installation", () => {
  it("starts with the catalog and no invented records", async () => {
    const { one } = await import("../src/db/index.js");
    const c = one(`SELECT (SELECT COUNT(*) FROM programs) AS programs, (SELECT COUNT(*) FROM users) AS users,
                          (SELECT COUNT(*) FROM semesters) AS semesters, (SELECT COUNT(*) FROM sections) AS sections,
                          (SELECT COUNT(*) FROM announcements) AS announcements`);
    assert.ok(c.programs > 0);
    assert.deepEqual([c.users, c.semesters, c.sections, c.announcements], [0, 0, 0, 0]);
  });

  it("creates the first administrator once, then locks setup", async () => {
    assert.equal((await request(app).get("/api/auth/setup")).body.needed, true);
    const admin = request.agent(app);
    const weak = await admin.post("/api/auth/setup").send({ firstName: "N", lastName: "H", email: "reg@liu.edu.lb", password: "short" });
    assert.equal(weak.status, 400);
    const ok = await admin.post("/api/auth/setup").send({ firstName: "N", lastName: "H", email: "reg@liu.edu.lb", password: "Registrar2027" });
    assert.equal(ok.status, 201);
    assert.equal((await request(app).get("/api/auth/setup")).body.needed, false);
    const again = await request(app).post("/api/auth/setup").send({ firstName: "X", lastName: "Y", email: "x@liu.edu.lb", password: "Another2027" });
    assert.equal(again.status, 409);

    // Every admin page works on an empty system.
    for (const url of ["/api/admin/dashboard", "/api/admin/sections", "/api/admin/students", "/api/admin/semesters", "/api/admin/instructors"]) {
      assert.equal((await admin.get(url)).status, 200, url);
    }

    // Registrar builds the term from scratch.
    const noTerm = await admin.post("/api/admin/sections").send({ courseCode: "CSCI250", sectionNo: "01", days: "MW", startTime: "08:00", endTime: "09:15", capacity: 30 });
    assert.equal(noTerm.status, 400);
    const today = new Date();
    const d = (days) => new Date(today.getTime() + days * 864e5).toISOString().slice(0, 10);
    const term = await admin.post("/api/admin/semesters").send({
      name: "Next Term", start_date: d(30), end_date: d(150), registration_start: d(-5), registration_end: d(40), drop_deadline: d(45),
      min_credits: 12, max_credits: 19, installment_1: d(35), installment_2: d(65), installment_3: d(95), installment_4: d(125),
    });
    assert.equal(term.status, 201);
    assert.equal(term.body.is_current, 1);
    const teacher = await admin.post("/api/admin/instructors").send({ name: "Dr. Test Teacher", email: "t@liu.edu.lb", department: "CSCI" });
    assert.equal(teacher.status, 201);
    const section = await admin.post("/api/admin/sections").send({ courseCode: "CSCI250", sectionNo: "01", instructorId: teacher.body.id, days: "MW", startTime: "08:00", endTime: "09:15", capacity: 30 });
    assert.equal(section.status, 201);
    const student = await admin.post("/api/admin/students").send({ firstName: "New", lastName: "Student", programId: "arts-sciences-computer-science", campus: "Beirut" });
    assert.equal(student.status, 201);
    const added = await admin.post(`/api/admin/sections/${section.body.id}/students`).send({ studentNo: student.body.studentNo });
    assert.equal(added.status, 201);
    assert.equal((await admin.get(`/api/admin/sections/${section.body.id}/roster`)).body.roster.length, 1);
  });

  it("forces a new password after a temporary one and signs out old sessions", async () => {
    const admin = request.agent(app);
    await admin.post("/api/auth/login").send({ email: "reg@liu.edu.lb", password: "Registrar2027" });
    const created = await admin.post("/api/admin/students").send({ firstName: "Temp", lastName: "Pass", programId: "arts-sciences-computer-science", campus: "Beirut" });
    const laptop = request.agent(app);
    const phone = request.agent(app);
    for (const agent of [laptop, phone]) {
      const res = await agent.post("/api/auth/login").send({ email: created.body.email, password: created.body.tempPassword });
      assert.equal(res.body.user.mustChangePassword, true);
    }
    const blocked = await laptop.get("/api/student/dashboard");
    assert.equal(blocked.status, 403);
    assert.equal(blocked.body.details.code, "PASSWORD_CHANGE_REQUIRED");
    const changed = await laptop.post("/api/auth/password").send({ current: created.body.tempPassword, next: "MyOwnPass2027" });
    assert.equal(changed.status, 200);
    assert.equal((await laptop.get("/api/student/dashboard")).status, 200);
    assert.equal((await phone.get("/api/student/dashboard")).status, 401, "other sessions are signed out");

    // Suspension ends access immediately.
    await admin.patch(`/api/admin/students/${created.body.id}`).send({ status: "suspended" });
    assert.equal((await laptop.get("/api/student/dashboard")).status, 401);
  });

  it("keeps past bills unchanged when aid is approved later", async () => {
    const { run, one } = await import("../src/db/index.js");
    const { financeSummary } = await import("../src/lib/finance.js");
    const { getStudent } = await import("../src/lib/academic.js");
    const admin = request.agent(app);
    await admin.post("/api/auth/login").send({ email: "reg@liu.edu.lb", password: "Registrar2027" });
    const s = await admin.post("/api/admin/students").send({ firstName: "Aid", lastName: "Check", programId: "arts-sciences-computer-science", campus: "Beirut" });
    const past = await admin.post("/api/admin/semesters").send({
      name: "Past Term", start_date: "2025-02-01", end_date: "2025-06-01", registration_start: "2025-01-01", registration_end: "2025-02-10", drop_deadline: "2025-02-15",
      min_credits: 12, max_credits: 19, installment_1: "2025-02-15", installment_2: "2025-03-15", installment_3: "2025-04-15", installment_4: "2025-05-15",
    });
    const sec = await admin.post("/api/admin/sections").send({ semesterId: past.body.id, courseCode: "CSCI250", sectionNo: "01", days: "TR", startTime: "08:00", endTime: "09:15", capacity: 30 });
    await admin.post(`/api/admin/sections/${sec.body.id}/students`).send({ studentNo: s.body.studentNo });
    const before = financeSummary(getStudent(s.body.id)).statements.find((x) => x.semesterId === past.body.id).total;
    await admin.patch(`/api/admin/students/${s.body.id}`).send({ aidPercent: 50 });
    run("UPDATE programs SET credit_rate = credit_rate + 100 WHERE id = 'arts-sciences-computer-science'");
    const after = financeSummary(getStudent(s.body.id)).statements.find((x) => x.semesterId === past.body.id).total;
    assert.equal(after, before);
    assert.ok(one("SELECT credit_rate FROM enrollments WHERE student_id = ?", s.body.id).credit_rate > 0);
  });
});

describe("graduation planner", () => {
  it("orders courses by prerequisite chains and term offerings", async () => {
    const { graduationPlan, nextTerm } = await import("../src/lib/planner.js");
    const { getStudent } = await import("../src/lib/academic.js");
    const { one } = await import("../src/db/index.js");
    assert.deepEqual(nextTerm({ term: "Fall", year: 2026 }), { term: "Spring", year: 2027 });
    assert.deepEqual(nextTerm({ term: "Spring", year: 2027 }, false), { term: "Fall", year: 2027 });

    const id = one("SELECT user_id FROM students WHERE program_id = 'arts-sciences-computer-science' ORDER BY user_id DESC").user_id;
    const student = getStudent(id);
    const withSummer = graduationPlan(student);
    const noSummer = graduationPlan(student, { includeSummer: false });
    assert.ok(withSummer.graduation, "a complete path exists");
    assert.equal(withSummer.unplaced.length, 0);
    const when = (name) => Number(name.match(/\d{4}/)[0]) * 3 + ["Spring", "Summer", "Fall"].findIndex((t) => name.includes(t));
    assert.ok(when(withSummer.graduation) <= when(noSummer.graduation), "summers never delay graduation");

    // Every course comes after its prerequisites and only in a term it is offered in.
    const termIndex = new Map();
    withSummer.terms.forEach((t, i) => t.courses.forEach((c) => c.code && termIndex.set(c.code, i)));
    const { all } = await import("../src/db/index.js");
    for (const t of withSummer.terms) {
      assert.ok(t.credits <= t.maxCredits, `${t.name} within the credit limit`);
      for (const c of t.courses.filter((x) => x.code && !x.registered)) {
        const offered = one("SELECT offered_terms FROM courses WHERE code = ?", c.code).offered_terms.split(",");
        if (!t.current) assert.ok(offered.includes(t.term), `${c.code} offered in ${t.term}`);
        for (const { prereq_code: p } of all("SELECT prereq_code FROM course_prerequisites WHERE course_code = ?", c.code)) {
          if (termIndex.has(p)) assert.ok(termIndex.get(p) < termIndex.get(c.code), `${p} before ${c.code}`);
        }
      }
    }
  });
});

describe("go-live safeguards", () => {
  it("slows password guessing on one account without locking out others on the same network", async () => {
    for (let i = 0; i < 10; i++) await request(app).post("/api/auth/login").send({ email: "reg@liu.edu.lb", password: "wrong" });
    const blocked = await request(app).post("/api/auth/login").send({ email: "reg@liu.edu.lb", password: "wrong" });
    assert.equal(blocked.status, 429);
    const other = await request(app).post("/api/auth/login").send({ email: "someone-else@liu.edu.lb", password: "wrong" });
    assert.equal(other.status, 401);
  });

  it("keeps an audit trail of sensitive actions", async () => {
    const { all } = await import("../src/db/index.js");
    const actions = new Set(all("SELECT action FROM audit_log").map((r) => r.action));
    for (const a of ["student.create", "student.update", "section.add-student"]) assert.ok(actions.has(a), a);
  });
});
