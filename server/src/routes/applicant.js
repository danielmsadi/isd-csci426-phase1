import { Router } from "express";
import { one } from "../db/index.js";
import { notFound } from "../lib/http.js";

// What an applicant (signed up, not yet admitted) can see: their own application.
const router = Router();

router.get("/application", async (req, res) => {
  const application = await one(
    `SELECT a.id, a.status, a.decision_note, a.created_at, a.decided_at, a.campus, a.school_name,
            p.id AS program_id, p.name AS program_name, p.degree, s.name AS school
       FROM applications a JOIN programs p ON p.id = a.program_id JOIN schools s ON s.id = p.school_id
      WHERE a.user_id = ?`,
    req.user.id,
  );
  if (!application) throw notFound("Application");
  res.json(application);
});

export default router;
