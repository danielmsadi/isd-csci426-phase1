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
