import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCircle2, Circle, Clock, XCircle } from "lucide-react";
import { GraduationPath } from "../../components/Planner";
import { useApi } from "../../lib/useApi";
import { Badge, Disclosure, Focus, Load, PageHeader, Ring, Tabs } from "../../components/ui";
import { plural } from "../../lib/format";

const STATUS = {
  completed: [CheckCircle2, "Passed"],
  "in-progress": [Clock, "Taking now"],
  failed: [XCircle, "Retake"],
  remaining: [Circle, "To do"],
  elective: [Circle, "Your choice"],
};

export default function Degree() {
  const state = useApi("/student/degree");
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "path";
  const setTab = (t) => setParams({ tab: t }, { replace: true });
  return <Load state={state}>{(d) => <View d={d} tab={tab} setTab={setTab} />}</Load>;
}

function View({ d, tab, setTab }) {
  const { summary } = d;
  const terms = useMemo(() => {
    const map = new Map();
    for (const row of d.plan) map.set(row.term_no, { label: row.term_label, items: [...(map.get(row.term_no)?.items || []), row] });
    return [...map.values()];
  }, [d.plan]);
  const left = Math.max(0, summary.requiredCredits - summary.earnedCredits);

  return (
    <div className="stack-lg">
      <PageHeader title="My degree" />
      <Focus label="Your progress" title={left ? `${plural(left, "credit")} to go` : "All credits completed"} aside={<div className="focus-aside"><Ring value={summary.progress} label="done" /></div>}>
        You earned {summary.earnedCredits} of {summary.requiredCredits} credits{summary.gpa ? `, with a GPA of ${summary.gpa.toFixed(2)}` : ""}.
      </Focus>
      <Tabs value={tab} onChange={setTab} tabs={[{ value: "path", label: "What's left" }, { value: "plan", label: "Study plan" }, { value: "requirements", label: "Requirements" }]} />
      {tab === "path" && <GraduationPath />}
      {tab === "plan" && (
        <Groups groups={terms.map((t) => ({ name: t.label, courses: t.items.map((c) => ({ ...c, name: c.title })) }))} />
      )}
      {tab === "requirements" && <Groups groups={d.categories} />}
    </div>
  );
}

/** Groups of courses. Finished groups stay folded; the first unfinished one is open. */
function Groups({ groups }) {
  const done = (g) => g.courses.filter((c) => c.status === "completed").length;
  const firstOpen = groups.findIndex((g) => !g.elective && done(g) < g.courses.length);
  return (
    <div className="stack">
      {groups.map((g, i) => (
        <Disclosure
          key={g.name}
          className="card"
          title={g.name}
          open={i === firstOpen}
          meta={g.elective ? <Badge tone="info">{done(g)} taken</Badge> : <Badge tone={done(g) === g.courses.length ? "success" : "neutral"}>{done(g)} of {g.courses.length}</Badge>}
        >
          <ul className="rows rows-tight">
            {g.courses.map((c, j) => {
              const [Icon, label] = STATUS[c.status];
              return (
                <li key={c.code || j} className={`status-${c.status}`}>
                  <Icon size={18} className="status-icon" />
                  <div className="grow">
                    <span>{c.name}</span>
                    {c.code && <p className="muted small">{c.code}</p>}
                  </div>
                  <span className="status-label small">{c.grade || label}</span>
                </li>
              );
            })}
          </ul>
        </Disclosure>
      ))}
    </div>
  );
}
