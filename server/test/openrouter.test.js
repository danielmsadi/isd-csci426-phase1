import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

// The advisor through OpenRouter, with the network call replaced by a fake one.
process.env.DATABASE_DIR = "memory://";
delete process.env.DATABASE_URL;
delete process.env.ANTHROPIC_API_KEY;
delete process.env.ADVISOR_MODEL;
process.env.OPENROUTER_API_KEY = "sk-or-test";

const realFetch = globalThis.fetch;
let advisorReply, student, sent, answer;
before(async () => {
  await import("../src/db/demo.js");
  const { one } = await import("../src/db/index.js");
  const { getStudent } = await import("../src/lib/academic.js");
  ({ advisorReply } = await import("../src/services/advisor.js"));
  student = await getStudent((await one("SELECT id FROM users WHERE email = 'student@liu.edu.lb'")).id);
  globalThis.fetch = async (url, options) => {
    sent = { url, options, body: JSON.parse(options.body) };
    return new Response(JSON.stringify(answer.body), { status: answer.status });
  };
});
after(() => {
  globalThis.fetch = realFetch;
});

describe("advisor through OpenRouter", () => {
  it("sends the student's context privately and returns the reply", async () => {
    answer = { status: 200, body: { model: "m", choices: [{ finish_reason: "stop", message: { content: " Hello Karim! " } }] } };
    const reply = await advisorReply(student, [{ role: "user", content: "a" }, { role: "assistant", content: "b" }], "hi");
    assert.deepEqual(reply, { content: "Hello Karim!", source: "ai" });
    assert.equal(sent.body.model, "anthropic/claude-haiku-5.5");
    assert.equal(sent.body.provider.data_collection, "deny");
    assert.deepEqual(sent.body.messages.map((m) => m.role), ["system", "user", "assistant", "user"]);
    assert.ok(!sent.options.body.includes("sk-or-test"));
    assert.match(sent.body.messages[0].content.split("\n").at(-1), /every word of the reply in English/);
  });

  it("keeps failed courses apart and marks electives as required", async () => {
    const record = sent.body.messages[0].content;
    assert.doesNotMatch(record.match(/^Passed courses: .*$/m)[0], / F \(/);
    assert.match(record, /^Failed attempts .*: MATH375 F \(/m);
    assert.match(record, /^Electives still required to graduate .*: major [1-9]/m);
  });

  it("falls back to the rules when OpenRouter fails", async () => {
    answer = { status: 402, body: { error: { code: 402, message: "Insufficient credits" } } };
    const reply = await advisorReply(student, [], "What is my GPA?");
    assert.equal(reply.source, "rules");
    assert.match(reply.content, /GPA/);
  });
});
