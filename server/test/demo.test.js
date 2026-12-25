import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import request from "supertest";

// The demo data on an online server: the public default passwords must not work.
process.env.DATABASE_DIR = "memory://";
delete process.env.DATABASE_URL;
delete process.env.ANTHROPIC_API_KEY;
process.env.ADMIN_EMAIL = "admin@liu.edu.lb";
process.env.ADMIN_PASSWORD = "OwnAdmin2027";
process.env.DEMO_ADMIN_PASSWORD = "OtherStaff2027";
process.env.DEMO_STUDENT_PASSWORD = "Students2027";

let app;
before(async () => {
  await import("../src/db/demo.js");
  const { createApp } = await import("../src/app.js");
  app = createApp();
});

const login = async (email, password) => (await request(app).post("/api/auth/login").send({ email, password })).status;

describe("demo data with private passwords", () => {
  it("accepts the chosen passwords", async () => {
    assert.equal(await login("admin@liu.edu.lb", "OwnAdmin2027"), 200);
    assert.equal(await login("finance@liu.edu.lb", "OtherStaff2027"), 200);
    assert.equal(await login("student@liu.edu.lb", "Students2027"), 200);
  });

  it("rejects the public default passwords", async () => {
    assert.equal(await login("admin@liu.edu.lb", "Admin@1234"), 401);
    assert.equal(await login("finance@liu.edu.lb", "Admin@1234"), 401);
    assert.equal(await login("student@liu.edu.lb", "Student@1234"), 401);
  });
});
