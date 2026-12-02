import { useState } from "react";
import { Link } from "react-router-dom";
import { CalendarCheck2, CheckCircle2, GraduationCap, ListChecks, Sparkles } from "lucide-react";
import { api } from "../lib/api";
import { useApi } from "../lib/useApi";
import { Alert, Badge, Button, Card, Load } from "./ui";
import { slot } from "../lib/format";

/** This semester's suggested registration: exact sections, clash-free, with "Register all". */
export function RecommendedRegistration({ onRegistered, title = "Recommended for this semester", showLink = true, compact = false }) {
  const state = useApi("/student/recommendation");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  const registerAll = async (courses) => {
    setBusy(true);
    setResult(null);
    try {
      const res = await api.post("/student/enrollments/batch", { sectionIds: courses.map((c) => c.section.id) });
      setResult({ tone: "success", text: res.message });
    } catch (err) {
      setResult({ tone: "danger", text: err.message });
    } finally {
      setBusy(false);
      state.reload();
      onRegistered?.();
    }
  };

  return (
    <Load state={state}>
      {(rec) => {
        if (!rec.semester || !rec.open) return null;
        return (
          <Card
            title={<span className="row-gap"><Sparkles size={18} className="gold" /> {title}</span>}
            subtitle={compact ? `${rec.semester.name} · fastest path · clash-free` : `${rec.semester.name} · picked for the fastest graduation · clash-free · within your ${rec.maxCredits}-credit limit`}
            action={
              !compact && rec.courses.length > 0 && (
                <Button icon={ListChecks} loading={busy} disabled={rec.hold} onClick={() => registerAll(rec.courses)}>
                  Register all ({rec.credits} cr)
                </Button>
              )
            }
          >
            {result && <Alert tone={result.tone}>{result.text}</Alert>}
            {rec.hold && <Alert tone="danger">A financial hold blocks registration. Settle your balance at the finance office first.</Alert>}
            {rec.courses.length ? (
              <ul className="rec-list">
                {rec.courses.map((c) => (
                  <li key={c.code}>
                    <div className="grow">
                      <div className="row-gap">
                        <span className="code">{c.code}</span>
                        {c.retake && <Badge tone="danger">Retake</Badge>}
                        {/elective/i.test(c.category) && <Badge tone="info">Elective</Badge>}
                      </div>
                      <strong>{c.name}</strong>
                      <p className="muted small">Section {c.section.section_no} · {slot(c.section)} · {c.section.room || "Room TBA"} · {c.credits} cr</p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">
                {rec.currentCredits > 0
                  ? `You're registered for ${rec.currentCredits} credits. Nothing else fits your schedule or limit this semester.`
                  : "No eligible sections are open for you this semester."}
              </p>
            )}
            {compact && rec.courses.length > 0 && (
              <Button className="btn-block" icon={ListChecks} loading={busy} disabled={rec.hold} onClick={() => registerAll(rec.courses)}>
                Register all ({rec.credits} cr)
              </Button>
            )}
            {showLink && <Link to="/student/degree?tab=path" className="link-arrow">See your full path to graduation</Link>}
          </Card>
        );
      }}
    </Load>
  );
}

/** Term-by-term fastest path to graduation. */
export function GraduationPath() {
  const [summer, setSummer] = useState(true);
  const state = useApi(`/student/plan?summer=${summer ? 1 : 0}`);
  return (
    <Load state={state} label="Planning your path…">
      {(p) => (
        <div className="stack-lg">
          <Card>
            <div className="path-head">
              <span className="path-icon"><GraduationCap size={24} /></span>
              <div className="grow">
                <p className="stat-label">Earliest graduation</p>
                <p className="big-number">{p.graduation ?? (p.terms.length ? "Needs review" : "All courses done")}</p>
                <p className="muted small">
                  {p.terms.length
                    ? `${p.termsLeft} term${p.termsLeft > 1 ? "s" : ""} left · ${p.remainingCredits} credits to go · built from prerequisites, the terms each course is offered and credit limits`
                    : "You have no remaining courses in your study plan."}
                </p>
              </div>
              <label className="switch">
                <input type="checkbox" checked={summer} onChange={(e) => setSummer(e.target.checked)} />
                <span>Include summer terms</span>
              </label>
            </div>
            {p.unplaced.length > 0 && (
              <Alert tone="warning" title="Some courses could not be scheduled">
                {p.unplaced.map((u) => u.code).join(", ")} are not offered in any term or depend on a course outside your program. Ask the registrar.
              </Alert>
            )}
          </Card>
          <div className="path-grid">
            {p.terms.map((t) => (
              <Card key={t.name} title={<span className="row-gap">{t.current ? <CalendarCheck2 size={17} /> : null}{t.name}</span>} subtitle={`${t.credits} of ${t.maxCredits} credits${t.current ? " · this semester" : ""}`}>
                <ul className="path-list">
                  {t.courses.map((c, i) => (
                    <li key={c.code || `${c.name}-${i}`}>
                      {c.registered ? <CheckCircle2 size={15} className="pos" /> : <span className="dot" />}
                      <span className={c.code ? "code" : "code code-ghost"}>{c.code || "Elective"}</span>
                      <div className="grow">
                        <span className="small">{c.name}</span>
                        {(c.retake || c.onlyIn || c.unlocks > 0) && (
                          <div className="row-gap path-tags">
                            {c.retake && <Badge tone="danger">Retake</Badge>}
                            {c.onlyIn && <Badge tone="warning">Only {c.onlyIn}</Badge>}
                            {c.unlocks > 0 && <Badge tone="info">Unlocks {c.unlocks}</Badge>}
                          </div>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
          <p className="muted small">
            Courses that open long prerequisite chains, and courses offered in only one term, are placed first. The plan updates as your grades are published and as the registrar opens new sections.
          </p>
        </div>
      )}
    </Load>
  );
}
