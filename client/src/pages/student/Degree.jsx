import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { GraduationPath } from "../../components/Planner";
import { CheckCircle2, Circle, Clock, XCircle } from "lucide-react";
import { useApi } from "../../lib/useApi";
import { Badge, Card, Load, PageHeader, Progress, Tabs } from "../../components/ui";

const ICONS = { completed: CheckCircle2, "in-progress": Clock, failed: XCircle, remaining: Circle, elective: Circle };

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

  return (
    <div className="stack-lg">
      <PageHeader title="Degree progress" description="Your study plan and every curriculum requirement, with live status." />
      <Card>
        <div className="degree-head">
          <div>
            <p className="stat-label">Credits earned</p>
            <p className="big-number">{summary.earnedCredits}<span>/{summary.requiredCredits}</span></p>
          </div>
          <div className="grow">
            <Progress value={summary.progress} tone="success" />
            <div className="legend">
              {["completed", "in-progress", "failed", "remaining"].map((s) => {
                const Icon = ICONS[s];
                return <span key={s} className={`status-${s}`}><Icon size={14} /> {s.replace("-", " ")}</span>;
              })}
            </div>
          </div>
          <div className="right">
            <p className="stat-label">GPA</p>
            <p className="big-number">{summary.gpa?.toFixed(2) ?? "—"}</p>
          </div>
        </div>
      </Card>
      <Tabs value={tab} onChange={setTab} tabs={[{ value: "path", label: "Fastest path to graduation" }, { value: "plan", label: "Official study plan" }, { value: "requirements", label: "All requirements" }]} />
      {tab === "path" ? (
        <GraduationPath />
      ) : tab === "plan" ? (
        <div className="plan-grid">
          {terms.map((t) => (
            <div key={t.label} className="plan-term">
              <header><strong>{t.label}</strong></header>
              {t.items.map((c, i) => {
                const Icon = ICONS[c.status];
                return (
                  <div key={i} className={`plan-course status-${c.status}`}>
                    <Icon size={15} />
                    <span className={c.code ? "code" : "code code-ghost"}>{c.code || "Elective"}</span>
                    <span className="plan-title">{c.title}</span>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      ) : (
        <div className="stack">
          {d.categories.map((cat) => {
            const done = cat.courses.filter((c) => c.status === "completed").length;
            return (
              <details key={cat.name} className="accordion" open={!cat.elective}>
                <summary>
                  <span>{cat.name}</span>
                  <Badge tone={cat.elective ? "info" : done === cat.courses.length ? "success" : "neutral"}>
                    {cat.elective ? `${done} taken` : `${done}/${cat.courses.length}`}
                  </Badge>
                </summary>
                <div className="req-grid">
                  {cat.courses.map((c) => {
                    const Icon = ICONS[c.status];
                    return (
                      <div key={c.code} className={`req status-${c.status}`}>
                        <Icon size={16} />
                        <span className="code">{c.code}</span>
                        <span className="grow small">{c.name}</span>
                        {c.grade && <Badge>{c.grade}</Badge>}
                      </div>
                    );
                  })}
                </div>
              </details>
            );
          })}
        </div>
      )}
    </div>
  );
}
