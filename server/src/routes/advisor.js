import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { all, run } from "../db/index.js";
import { getStudent } from "../lib/academic.js";
import { parse } from "../lib/http.js";
import { advisorReply, aiEnabled, buildContext } from "../services/advisor.js";

const router = Router();
// Per student, not per IP: many students share a campus network.
const limiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 15,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `student-${req.user.id}`,
  message: { message: "You're sending messages too quickly. Wait a minute and try again." },
});

const historyOf = (id) =>
  all("SELECT id, role, content, source, created_at FROM advisor_messages WHERE student_id = ? ORDER BY id", id);

router.get("/", (req, res) => {
  const student = getStudent(req.user.id);
  const ctx = buildContext(student);
  res.json({
    aiEnabled: aiEnabled(),
    messages: historyOf(student.id),
    recommendation: ctx.recommendation,
    summary: { ...ctx.summary, passed: undefined, current: undefined },
    hold: ctx.finance.hold && !ctx.finance.registrationOverride,
  });
});

router.post("/", limiter, async (req, res) => {
  const { message } = parse(z.object({ message: z.string().trim().min(1).max(2000) }), req.body);
  const student = getStudent(req.user.id);
  const history = historyOf(student.id);
  const reply = await advisorReply(student, history, message);
  run("INSERT INTO advisor_messages (student_id, role, content) VALUES (?, 'user', ?)", student.id, message);
  run("INSERT INTO advisor_messages (student_id, role, content, source) VALUES (?, 'assistant', ?, ?)", student.id, reply.content, reply.source);
  res.json({ messages: historyOf(student.id) });
});

router.delete("/", (req, res) => {
  run("DELETE FROM advisor_messages WHERE student_id = ?", req.user.id);
  res.status(204).end();
});

export default router;
