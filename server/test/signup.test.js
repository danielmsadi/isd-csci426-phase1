import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import request from "supertest";

// Sign-up, role-based access control and the admissions workflow on a fresh database.
process.env.DATABASE_DIR = "memory://";
delete process.env.DATABASE_URL;
delete process.env.ANTHROPIC_API_KEY;

let app;
let admin;
before(async () => {
  const { ensureCatalog, createAdmin } = await import("../src/db/setup.js");
  await ensureCatalog();
  await createAdmin({ email: "registrar@liu.edu.lb", password: "Admin@1234", firstName: "Reg", lastName: "Office" });
  const { createApp } = await import("../src/app.js");
  app = createApp();
  admin = request.agent(app);
  await admin.post("/api/auth/login").send({ email: "registrar@liu.edu.lb", password: "Admin@1234" });
});

const applicant = {
  firstName: "Nour", lastName: "Saleh", email: "Nour.Saleh@Example.com", password: "Welcome123", phone: "+961 70 123456",
  programId: "arts-sciences-computer-science", campus: "Beirut", dateOfBirth: "2006-05-10", gender: "Female",
  nationality: "Lebanese", schoolName: "Beirut High School", statement: "I enjoy programming.",
};

describe("sign-up and admissions", () => {
  it("validates the sign-up form field by field", async () => {
    const res = await request(app).post("/api/auth/signup").send({ ...applicant, email: "not-an-email", password: "short", campus: "Paris" });
    assert.equal(res.status, 400);
    const fields = res.body.details.map((d) => d.field);
    for (const f of ["email", "password", "campus"]) assert.ok(fields.includes(f), f);
  });

  it("creates an applicant account that can only see its own application", async () => {
    const agent = request.agent(app);
    const res = await agent.post("/api/auth/signup").send(applicant);
    assert.equal(res.status, 201, res.body.message);
    assert.equal(res.body.user.role, "applicant");
    assert.equal(res.body.user.email, "nour.saleh@example.com");
    assert.ok(res.body.token, "a token is returned for the GitHub Pages website");

    const mine = await agent.get("/api/applicant/application");
    assert.equal(mine.body.status, "pending");
    assert.equal((await agent.get("/api/student/dashboard")).status, 403);
    assert.equal((await agent.get("/api/admin/applications")).status, 403);

    const again = await request(app).post("/api/auth/signup").send(applicant);
    assert.equal(again.status, 409);
  });

  it("accepts the application: the account becomes a student with a student ID", async () => {
    const list = (await admin.get("/api/admin/applications")).body;
    const app1 = list.find((a) => a.email === "nour.saleh@example.com");
    const res = await admin.patch(`/api/admin/applications/${app1.id}`).send({ status: "accepted", note: "Welcome" });
    assert.equal(res.status, 200, res.body.message);
    assert.match(res.body.student_no, /^\d{8}$/);

    const twice = await admin.patch(`/api/admin/applications/${app1.id}`).send({ status: "rejected" });
    assert.equal(twice.status, 409);

    const student = request.agent(app);
    const login = await student.post("/api/auth/login").send({ email: "nour.saleh@example.com", password: "Welcome123" });
    assert.equal(login.body.user.role, "student");
    const profile = await student.get("/api/student/profile");
    assert.equal(profile.status, 200);
    assert.equal(profile.body.program_id, "arts-sciences-computer-science");
  });

  it("accepts a Bearer token instead of the cookie", async () => {
    const { body } = await request(app).post("/api/auth/login").send({ email: "registrar@liu.edu.lb", password: "Admin@1234" });
    const res = await request(app).get("/api/admin/dashboard").set("Authorization", `Bearer ${body.token}`);
    assert.equal(res.status, 200);
    assert.equal((await request(app).get("/api/admin/dashboard").set("Authorization", "Bearer forged")).status, 401);
  });

  it("answers bad ids with a clear 400 instead of a server error", async () => {
    const res = await admin.get("/api/admin/students/abc");
    assert.equal(res.status, 400);
  });
});
