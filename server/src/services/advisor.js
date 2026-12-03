import Anthropic from "@anthropic-ai/sdk";
import { config } from "../config.js";
import { academicSummary, currentSemester, degreeAudit, eligibleOfferings, getHistory, recommendCourses } from "../lib/academic.js";
import { financeSummary } from "../lib/finance.js";
import { today } from "../lib/http.js";
import { graduationPlan } from "../lib/planner.js";

const client = config.anthropicKey ? new Anthropic({ apiKey: config.anthropicKey }) : null;
export const aiEnabled = () => Boolean(client);

const INSTRUCTIONS = `You are the academic advisor inside a university student portal.
You help one student plan courses, understand degree progress, GPA, prerequisites, registration rules and tuition.

How to answer:
- Base every fact about the student on the STUDENT RECORD provided. Never invent grades, courses, sections or balances.
- Only recommend courses from "Eligible offerings this semester". Mention section times when useful and avoid time clashes with the current schedule.
- The goal is graduating as early as possible. Follow the "Fastest path to graduation": courses that open long prerequisite chains and courses offered only in one term come first, within the credit limit. Do not invent a different order.
- When asked about graduation or a long-term plan, present that path term by term and the expected graduation term.
- If something needs an office (finance hold, major change, prerequisite override), say which request the student can submit in the portal (Requests page).
- Keep answers short and practical: a one-line answer, then a short list when listing courses. Use plain Markdown (bold, bullet lists), no tables.
- Always reply in clear, professional English, even if the student writes in another language.
- You cannot register the student yourself; point them to the Registration page.`;

/** Builds the factual context the model (or the rules engine) works from. */
export async function buildContext(student) {
  const semester = await currentSemester();
  const history = await getHistory(student.id);
  const summary = await academicSummary(student, history);
  const audit = await degreeAudit(student);
  const offerings = await eligibleOfferings(student);
  const finance = await financeSummary(student);
  const recommendation = await recommendCourses(student);
  const path = await graduationPlan(student);
  return { student, semester, history, summary, audit, offerings, finance, recommendation, path };
}

function contextText(ctx) {
  const { student, semester, history, summary, audit, offerings, finance } = ctx;
  const graded = history.filter((h) => h.published && h.letter_grade);
  const remaining = audit.categories
    .filter((c) => !c.elective)
    .flatMap((c) => c.courses.filter((x) => x.status === "remaining" || x.status === "failed").map((x) => `${x.code} ${x.name}`));
  const lines = [
    `STUDENT RECORD (today ${today()})`,
    `Name: ${student.first_name} ${student.last_name} · ID ${student.student_no} · ${student.program_name} (${student.school_name}, ${student.level})`,
    `GPA: ${summary.gpa ?? "none yet"} · Standing: ${summary.standing} · Earned credits: ${summary.earnedCredits}/${summary.requiredCredits} (${summary.progress}%)`,
    `Current semester: ${semester?.name ?? "none"} · Registration ${semester?.registration_start} → ${semester?.registration_end} · Drop deadline ${semester?.drop_deadline} · Credit limits ${semester?.min_credits}-${semester?.max_credits}`,
    `Currently registered (${summary.currentCredits} cr): ${summary.current.map((c) => `${c.code} ${c.name} [${c.days} ${c.start_time}-${c.end_time}]`).join("; ") || "nothing yet"}`,
    `Failed courses to retake: ${summary.failed.join(", ") || "none"}`,
    `Finance: balance $${finance.balance}, overdue $${finance.overdue}, hold: ${finance.hold ? "YES (blocks registration and grades)" : "no"}, aid ${student.aid_percent}%`,
    "",
    "Completed courses: " + (graded.map((h) => `${h.code} ${h.letter_grade} (${h.semester})`).join("; ") || "none"),
    "",
    "Remaining required courses: " + (remaining.join("; ") || "none"),
    "",
    "Study plan (term → courses): " +
      Object.entries(
        audit.plan.reduce((acc, p) => ((acc[p.term_label] ||= []).push(`${p.code || p.title}${p.status === "completed" ? "✓" : ""}`), acc), {}),
      )
        .map(([term, list]) => `${term}: ${list.join(", ")}`)
        .join(" | "),
    "",
    `Fastest path to graduation (computed by the registrar's planner from prerequisites, term offerings and credit limits; summers included): ${
      ctx.path.graduation ? `graduates ${ctx.path.graduation} in ${ctx.path.termsLeft} term(s)` : "no complete path found"
    }`,
    ...ctx.path.terms.map((t) => `- ${t.name} (${t.credits}/${t.maxCredits} cr): ${t.courses.map((c) => `${c.code || c.name}${c.registered ? " [registered]" : ""}${c.onlyIn ? ` [only ${c.onlyIn}]` : ""}`).join(", ")}`),
    ...(ctx.path.unplaced.length ? [`Cannot be placed automatically: ${ctx.path.unplaced.map((u) => u.code).join(", ")}`] : []),
    "",
    "Recommended registration this semester (planner, clash-free): " +
      (ctx.recommendation.courses.map((c) => `${c.code} sec ${c.section.section_no} ${c.section.days} ${c.section.start_time}-${c.section.end_time}`).join("; ") || "none"),
    "",
    "Eligible offerings this semester (prerequisites met):",
    ...offerings.slice(0, 40).map(
      (o) =>
        `- ${o.code} ${o.name} (${o.credits} cr, ${o.category}${o.retake ? ", RETAKE" : ""}) sections: ${o.sections
          .map((s) => `${s.section_no} ${s.days} ${s.start_time}-${s.end_time} ${s.instructor ?? ""} seats ${s.seatsLeft}`)
          .join(" / ")}`,
    ),
  ];
  return lines.join("\n");
}

/** Deterministic answer used when no API key is configured (or the API fails). */
export function rulesReply(ctx, message) {
  const { summary, finance, recommendation, semester, audit } = ctx;
  const text = message.toLowerCase();
  const out = [];
  if (/gpa|average|grade/.test(text)) {
    out.push(`Your cumulative GPA is **${summary.gpa ?? "not available yet"}** (${summary.standing}).`);
  }
  if (/graduat|remaining|left|progress|degree/.test(text)) {
    const remaining = audit.categories.filter((c) => !c.elective).flatMap((c) => c.courses.filter((x) => x.status !== "completed"));
    out.push(
      `You have earned **${summary.earnedCredits} of ${summary.requiredCredits} credits** (${summary.progress}%). ${remaining.length} required courses are still open.`,
    );
  }
  if (/graduat|path|plan|fast|finish|when|summer|year|roadmap/.test(text)) {
    const { path } = ctx;
    if (!path.terms.length) {
      out.push("You have no remaining courses to plan. Check your degree audit with the registrar for graduation clearance.");
    } else {
      out.push(
        path.graduation
          ? `Your fastest path to graduation finishes in **${path.graduation}** (${path.termsLeft} term${path.termsLeft > 1 ? "s" : ""}, summers included). Courses that unlock long prerequisite chains or are offered in only one term come first:`
          : "Here is the furthest plan I can build. Some courses cannot be placed automatically, so check them with the registrar:",
        path.terms
          .map((t) => `- **${t.name}** (${t.credits} cr): ${t.courses.map((c) => (c.code ? `${c.code}${c.registered ? " ✓" : ""}` : c.name)).join(", ")}`)
          .join("\n"),
      );
      if (path.unplaced.length) out.push(`Not placed: ${path.unplaced.map((u) => u.code).join(", ")}.`);
    }
  }
  if (/pay|balance|tuition|fees|money|hold/.test(text)) {
    out.push(
      finance.hold
        ? `You have an **overdue balance of $${finance.overdue}**. It blocks registration and grades until it is settled at the finance office.`
        : `Your balance is **$${finance.balance}** and nothing is overdue.`,
    );
  }
  if (!out.length || /course|register|take|next|semester|recommend|plan/.test(text)) {
    if (finance.hold && !finance.registrationOverride) {
      out.push("Registration is blocked by a financial hold, so settle the overdue balance first.");
    }
    if (recommendation.courses.length) {
      out.push(
        `For **${semester?.name}**, here is a clash-free plan of **${recommendation.credits} credits** on top of the ${recommendation.currentCredits} you already registered:`,
        recommendation.courses
          .map((c) => `- **${c.code}** ${c.name} (${c.credits} cr${c.retake ? ", retake" : ""}) · section ${c.section.section_no}, ${c.section.days} ${c.section.start_time}–${c.section.end_time}`)
          .join("\n"),
        "You can register for these on the Registration page.",
      );
    } else {
      out.push("There are no more eligible courses with open seats that fit your schedule this semester.");
    }
  }
  return out.join("\n\n");
}

export async function advisorReply(student, history, message) {
  const ctx = await buildContext(student);
  if (!client) return { content: rulesReply(ctx, message), source: "rules" };
  try {
    const response = await client.beta.messages.create({
      model: config.advisorModel,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low" },
      system: [
        { type: "text", text: INSTRUCTIONS, cache_control: { type: "ephemeral" } },
        { type: "text", text: contextText(ctx) },
      ],
      messages: [
        ...history.slice(-20).map((m) => ({ role: m.role, content: m.content })),
        { role: "user", content: message },
      ],
    });
    if (response.stop_reason === "refusal") {
      return { content: "I can't help with that one. Ask me about your courses, degree progress or registration.", source: "claude" };
    }
    const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
    return { content: text || rulesReply(ctx, message), source: text ? "claude" : "rules" };
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) console.error("[advisor] Invalid ANTHROPIC_API_KEY");
    else if (error instanceof Anthropic.RateLimitError) console.error("[advisor] Rate limited");
    else console.error("[advisor] API error:", error.message);
    return { content: rulesReply(ctx, message), source: "rules" };
  }
}
