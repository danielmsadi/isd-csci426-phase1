import { all, one, run } from "../db/index.js";
import { round2, today as todayIso } from "./http.js";

export const REGISTRATION_FEE = 150;
export const LATE_PENALTY = 20;

function splitInFour(total) {
  const base = Math.floor((total / 4) * 100) / 100;
  return [base, base, base, round2(total - base * 3)];
}

/** Statement for one semester: charges, four installments, payments and penalties. */
export async function semesterStatement(student, semester, today = todayIso()) {
  const { credits, tuition: gross, aid: aidAmount, rate, aidPercent } = await one(
    `SELECT COALESCE(SUM(c.credits), 0) AS credits,
            COALESCE(SUM(c.credits * e.credit_rate), 0) AS tuition,
            COALESCE(SUM(c.credits * e.credit_rate * e.aid_percent / 100.0), 0) AS aid,
            MAX(e.credit_rate) AS rate, MAX(e.aid_percent) AS "aidPercent"
       FROM enrollments e JOIN sections sec ON sec.id = e.section_id
       JOIN courses c ON c.code = sec.course_code
      WHERE e.student_id = ? AND sec.semester_id = ? AND e.status != 'dropped'`,
    student.id,
    semester.id,
  );
  const payments = await all(
    "SELECT * FROM payments WHERE student_id = ? AND semester_id = ? ORDER BY created_at",
    student.id,
    semester.id,
  );
  const paid = round2(payments.reduce((s, p) => s + p.amount, 0));
  const tuition = round2(gross);
  const aid = round2(aidAmount);
  const fees = credits > 0 ? REGISTRATION_FEE : 0;
  const net = round2(tuition - aid + fees);

  let remainingPaid = paid;
  const installments = splitInFour(net).map((amount, i) => {
    const dueDate = semester[`installment_${i + 1}`];
    const covered = Math.min(amount, Math.max(remainingPaid, 0));
    remainingPaid = round2(remainingPaid - covered);
    const balance = round2(amount - covered);
    const overdue = balance > 0 && dueDate < today;
    return {
      number: i + 1,
      dueDate,
      amount,
      paid: round2(covered),
      balance,
      penalty: overdue ? LATE_PENALTY : 0,
      status: balance === 0 ? "paid" : overdue ? "overdue" : covered > 0 ? "partial" : "upcoming",
    };
  });
  const penalties = installments.reduce((s, i) => s + i.penalty, 0);
  const overdue = round2(installments.filter((i) => i.status === "overdue").reduce((s, i) => s + i.balance + i.penalty, 0));
  return {
    semesterId: semester.id,
    semester: semester.name,
    credits,
    rate: rate ?? student.credit_rate,
    tuition,
    aidPercent: aidPercent ?? student.aid_percent,
    aid,
    fees,
    penalties,
    total: round2(net + penalties),
    paid,
    balance: round2(Math.max(net + penalties - paid, 0)),
    refundDue: round2(Math.max(paid - net - penalties, 0)),
    overdue,
    installments,
    payments,
  };
}

/** Applies a new aid percentage to the student's current-semester registrations (past bills stay as they were). */
export async function applyAidToCurrentSemester(studentId, percent) {
  await run(
    `UPDATE enrollments SET aid_percent = ?
      WHERE student_id = ? AND status = 'registered'
        AND section_id IN (SELECT id FROM sections WHERE semester_id = (SELECT id FROM semesters WHERE is_current = 1))`,
    percent, studentId,
  );
}

export async function financeSummary(student, today = todayIso()) {
  const statements = [];
  for (const sem of await all("SELECT * FROM semesters ORDER BY start_date DESC")) {
    const statement = await semesterStatement(student, sem, today);
    if (statement.total > 0 || statement.paid > 0) statements.push(statement);
  }
  const balance = round2(statements.reduce((s, x) => s + x.balance, 0));
  const overdue = round2(statements.reduce((s, x) => s + x.overdue, 0));
  return {
    balance,
    refundDue: round2(statements.reduce((s, x) => s + x.refundDue, 0)),
    overdue,
    hold: overdue > 0,
    registrationOverride: Boolean(student.registration_override),
    statements,
  };
}
