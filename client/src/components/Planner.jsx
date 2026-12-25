import { useState } from "react";
import { CheckCircle2, ListChecks, Plus } from "lucide-react";
import { api } from "../lib/api";
import { useApi } from "../lib/useApi";
import { Alert, Badge, Button, Card, Empty, Load, useToast } from "./ui";
import { plural, slot } from "../lib/format";

/** This semester's suggested registration: exact sections, clash-free, added one by one or all at once. */
export function RecommendedRegistration({ onRegistered }) {
  const state = useApi("/student/recommendation");
  const notify = useToast();
  const [busy, setBusy] = useState(null);

  // `key` says which button is working: one course's code, or "all".
  const register = async (courses, key) => {
    setBusy(key);
    try {
      const res = await api.post("/student/enrollments/batch", { sectionIds: courses.map((c) => c.section.id) });
      notify(res.message);
    } catch (err) {
      notify(err.message, "danger");
    } finally {
      setBusy(null);
      state.reload();
      onRegistered?.();
    }
  };

  return (
    <Load state={state} label="Choosing your courses…">
      {(rec) =>
        rec.courses.length ? (
          <Card
            title="Best for you now"
            subtitle="Chosen to graduate sooner, with no time clashes."
            action={
              rec.courses.length > 1 && (
                <Button icon={ListChecks} loading={busy === "all"} disabled={rec.hold || Boolean(busy)} onClick={() => register(rec.courses, "all")}>
                  Add all {rec.courses.length}
                </Button>
              )
            }
            padded={false}
          >
            <ul className="rows">
              {rec.courses.map((c) => (
                <li key={c.code}>
                  <div className="grow">
                    <strong>{c.name}</strong> {c.retake && <Badge tone="danger">Retake</Badge>}
                    <p className="small"><b>Section {c.section.section_no}</b> · {slot(c.section)}</p>
                    <p className="muted small">{c.code} · {plural(c.credits, "credit")} · {c.section.room || "Room TBA"}</p>
                  </div>
                  <Button variant="soft" size="sm" icon={Plus} loading={busy === c.code} disabled={rec.hold || Boolean(busy)} onClick={() => register([c], c.code)} aria-label={`Add ${c.name}, section ${c.section.section_no}`}>Add</Button>
                </li>
              ))}
            </ul>
          </Card>
        ) : (
          <Empty icon={CheckCircle2} title={rec.currentCredits > 0 ? "You're all set" : "Nothing to recommend yet"}>
            {rec.currentCredits > 0
              ? `You have ${rec.currentCredits} credits. Nothing else fits your schedule or credit limit this semester.`
              : "No eligible sections are open for you this semester."}
          </Empty>
        )
      }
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
        <div className="stack">
          <div className="toolbar">
            <p className="path-goal">
              {p.graduation ? <>You can graduate in <strong>{p.graduation}</strong></> : p.terms.length ? "Ask the registrar to review your plan" : "You have finished every course"}
            </p>
            <label className="switch">
              <input type="checkbox" checked={summer} onChange={(e) => setSummer(e.target.checked)} />
              <span>Include summer</span>
            </label>
          </div>
          {p.unplaced.length > 0 && (
            <Alert tone="warning" title="Some courses could not be scheduled">
              Ask the registrar about {p.unplaced.map((u) => u.code).join(", ")}. They are not offered in any term, or depend on a course outside your program.
            </Alert>
          )}
          <div className="path-grid">
            {p.terms.map((t) => (
              <Card key={t.name} title={t.name} subtitle={plural(t.credits, "credit")} action={t.current && <Badge tone="brand">Now</Badge>} padded={false}>
                <ul className="rows rows-tight">
                  {t.courses.map((c, i) => (
                    <li key={c.code || `${c.name}-${i}`} title={c.unlocks > 0 ? `Opens the way to ${plural(c.unlocks, "later course")}` : undefined}>
                      <div className="grow">
                        <span>{c.name}</span>
                        <p className="muted small">{c.code || "Elective"}{c.onlyIn ? ` · only in ${c.onlyIn}` : ""}</p>
                      </div>
                      {c.registered ? <CheckCircle2 size={18} className="pos" aria-label="Registered" /> : c.retake && <Badge tone="danger">Retake</Badge>}
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
        </div>
      )}
    </Load>
  );
}
