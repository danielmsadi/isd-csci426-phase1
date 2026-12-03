/**
 * Graduation planner: builds the fastest term-by-term path to graduation.
 *
 * Rules
 *  - Every remaining required course is placed once; failed courses are retaken.
 *  - A course can only be placed after all its prerequisites (from the student's
 *    curriculum) are passed, in progress, or placed in an EARLIER term.
 *  - A course is placed only in a term type it is offered in (Fall / Spring / Summer).
 *    In the current semester, the real open sections decide.
 *  - Each term respects its credit limit (the semester's own limit when it exists,
 *    otherwise 18 for Fall/Spring and 9 for Summer).
 *  - Priority inside a term: courses at the head of the longest prerequisite chain
 *    first (they decide the graduation date), then courses offered in fewer terms,
 *    then the official study-plan order. Elective slots fill the remaining room.
 */
import { all } from "../db/index.js";
import { today } from "./http.js";
import { academicSummary, currentSemester, electiveNeeds, getHistory, prerequisiteMap, programCourseMap } from "./academic.js";

export const TERMS = ["Fall", "Spring", "Summer"];
const DEFAULT_LIMIT = { Fall: 18, Spring: 18, Summer: 9 };
const MAX_TERMS = 24;

const isElectiveCategory = (category) => /elective/i.test(category || "");
const isGeneral = (text) => /general/i.test(text || "");

/** The term after `term` in `year`, optionally skipping summers. */
export function nextTerm({ term, year }, includeSummer = true) {
  if (term === "Fall") return { term: "Spring", year: year + 1 };
  if (term === "Spring") return includeSummer ? { term: "Summer", year } : { term: "Fall", year };
  return { term: "Fall", year };
}

const termOf = (semester) => ({
  term: semester.term || TERMS.find((t) => semester.name.includes(t)) || "Fall",
  year: Number(semester.name.match(/\d{4}/)?.[0]) || Number(semester.start_date.slice(0, 4)),
});

/** The term that starts after today when no semester is set up yet. */
function termFromDate(date) {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  if (month <= 1) return { term: "Spring", year };
  if (month <= 5) return { term: "Summer", year };
  if (month <= 8) return { term: "Fall", year };
  return { term: "Spring", year: year + 1 };
}

/** For each course: how many terms of prerequisite chain still hang on it (1 = nothing depends on it). */
function chainLengths(remaining, prereqs) {
  const dependents = new Map([...remaining].map((c) => [c, []]));
  for (const c of remaining) for (const p of prereqs.get(c)) if (dependents.has(p)) dependents.get(p).push(c);
  const memo = new Map();
  const visiting = new Set();
  const height = (c) => {
    if (memo.has(c)) return memo.get(c);
    if (visiting.has(c)) return 1; // defensive: a cycle in the data
    visiting.add(c);
    const h = 1 + Math.max(0, ...dependents.get(c).map(height));
    visiting.delete(c);
    memo.set(c, h);
    return h;
  };
  const unlocks = (c) => {
    const seen = new Set();
    const walk = (x) => dependents.get(x).forEach((d) => !seen.has(d) && (seen.add(d), walk(d)));
    walk(c);
    return seen.size;
  };
  return new Map([...remaining].map((c) => [c, { chain: height(c), unlocks: unlocks(c) }]));
}

export async function graduationPlan(student, { includeSummer = true } = {}) {
  const history = await getHistory(student.id);
  const summary = await academicSummary(student, history);
  const program = await programCourseMap(student.program_id);
  const prereqMap = await prerequisiteMap();
  const semester = await currentSemester();
  const now = today();

  const planRows = await all(
    "SELECT term_no, course_code AS code, title, credits FROM program_plan WHERE program_id = ? ORDER BY term_no, id",
    student.program_id,
  );
  const planOrder = new Map();
  for (const r of planRows) if (r.code && !planOrder.has(r.code)) planOrder.set(r.code, r.term_no);

  // Remaining required courses: the study plan's courses, or every non-elective curriculum course when there is no plan.
  const inProgress = new Set(summary.current.map((c) => c.code));
  const done = new Set([...summary.passed, ...inProgress]);
  const requiredCodes = planRows.some((r) => r.code)
    ? [...planOrder.keys()]
    : [...program.values()].filter((c) => !isElectiveCategory(c.category)).map((c) => c.code);
  const remaining = new Set(requiredCodes.filter((c) => program.has(c) && !done.has(c)));

  const info = new Map(
    (await all("SELECT code, name, credits, offered_terms FROM courses")).map((c) => [c.code, { ...c, terms: c.offered_terms.split(",") }]),
  );
  const prereqs = new Map(
    [...remaining].map((c) => [c, (prereqMap.get(c) || []).filter((p) => program.has(p) && !summary.passed.has(p))]),
  );
  const priority = chainLengths(remaining, prereqs);

  // Elective slots still open, each one course of ~3 credits.
  let electives = [];
  if (planRows.some((r) => !r.code)) {
    const needs = await electiveNeeds(student, summary, program);
    const slotCredits = (general) => planRows.find((r) => !r.code && isGeneral(r.title) === general)?.credits || 3;
    electives = [
      ...Array.from({ length: needs.general }, () => ({ title: "General Education Elective", credits: slotCredits(true) })),
      ...Array.from({ length: needs.major }, () => ({ title: "Major Elective", credits: slotCredits(false) })),
    ];
  } else {
    const requiredCredits = [...remaining].reduce((s, c) => s + (info.get(c)?.credits || 0), 0);
    const inProgressCredits = summary.current.reduce((s, c) => s + c.credits, 0);
    let gap = student.program_credits - summary.earnedCredits - inProgressCredits - requiredCredits;
    while (gap > 0) {
      electives.push({ title: "Elective", credits: Math.min(3, gap) });
      gap -= 3;
    }
  }

  // Which term to start from: the current semester while it can still be changed, otherwise the next one.
  let cursor;
  let first = null;
  if (semester && now <= semester.drop_deadline) {
    cursor = termOf(semester);
    const open = new Set(
      (await all("SELECT DISTINCT course_code FROM sections WHERE semester_id = ? AND status = 'open'", semester.id)).map((r) => r.course_code),
    );
    first = { semester, open, used: summary.currentCredits, registrationOpen: now <= semester.registration_end };
  } else if (semester) {
    cursor = nextTerm(termOf(semester), includeSummer);
  } else {
    cursor = termFromDate(now);
  }
  if (!includeSummer && cursor.term === "Summer") cursor = nextTerm(cursor, false);

  const placed = new Set(done);
  const terms = [];
  const order = (a, b) => {
    const pa = priority.get(a);
    const pb = priority.get(b);
    return (
      pb.chain - pa.chain ||
      Number(summary.failed.includes(b)) - Number(summary.failed.includes(a)) ||
      (info.get(a)?.terms.length ?? 2) - (info.get(b)?.terms.length ?? 2) ||
      pb.unlocks - pa.unlocks ||
      (planOrder.get(a) ?? 99) - (planOrder.get(b) ?? 99) ||
      a.localeCompare(b)
    );
  };

  while ((remaining.size || electives.length) && terms.length < MAX_TERMS) {
    const isFirst = first && terms.length === 0;
    const limit = isFirst ? first.semester.max_credits : DEFAULT_LIMIT[cursor.term];
    let credits = isFirst ? first.used : 0;
    const courses = isFirst
      ? summary.current.map((c) => ({ code: c.code, name: c.name, credits: c.credits, registered: true }))
      : [];
    const unlockedBefore = new Set(placed);
    const offeredNow = (code) =>
      isFirst ? first.open.has(code) && first.registrationOpen : (info.get(code)?.terms || []).includes(cursor.term);
    const candidates = [...remaining]
      .filter((c) => offeredNow(c) && prereqs.get(c).every((p) => unlockedBefore.has(p)))
      .sort(order);
    for (const code of candidates) {
      const course = info.get(code);
      if (credits + course.credits > limit) continue;
      const p = priority.get(code);
      courses.push({
        code,
        name: course.name,
        credits: course.credits,
        retake: summary.failed.includes(code),
        unlocks: p.unlocks,
        onlyIn: course.terms.length === 1 ? course.terms[0] : null,
        critical: p.chain > 1,
      });
      credits += course.credits;
      remaining.delete(code);
      placed.add(code);
    }
    if (!isFirst || first.registrationOpen) {
      while (electives.length && credits + electives[0].credits <= limit) {
        const slot = electives.shift();
        courses.push({ code: null, name: slot.title, credits: slot.credits, elective: true });
        credits += slot.credits;
      }
    }
    if (courses.length) {
      terms.push({
        name: isFirst ? first.semester.name : `${cursor.term} ${cursor.year}`,
        term: cursor.term,
        current: Boolean(isFirst),
        credits,
        maxCredits: limit,
        courses,
      });
    }
    // Stop if nothing left can ever be placed (e.g. a course offered in no term).
    const stuck =
      remaining.size &&
      !electives.length &&
      [...remaining].every((c) => !(info.get(c)?.terms || []).length || prereqs.get(c).some((p) => !program.has(p)));
    if (stuck) break;
    cursor = nextTerm(cursor, includeSummer);
  }

  const last = terms.at(-1);
  return {
    includeSummer,
    terms,
    termsLeft: terms.length,
    graduation: remaining.size || electives.length ? null : last?.name ?? null,
    unplaced: [...remaining].map((c) => ({ code: c, name: info.get(c)?.name })),
    remainingCredits: Math.max(student.program_credits - summary.earnedCredits, 0),
  };
}

/** Priority helpers reused by this semester's recommendations. */
export async function chainPriority(student) {
  const summary = await academicSummary(student);
  const program = await programCourseMap(student.program_id);
  const prereqMap = await prerequisiteMap();
  const remaining = new Set([...program.keys()].filter((c) => !summary.passed.has(c)));
  const prereqs = new Map(
    [...remaining].map((c) => [c, (prereqMap.get(c) || []).filter((p) => program.has(p) && !summary.passed.has(p))]),
  );
  return chainLengths(remaining, prereqs);
}
