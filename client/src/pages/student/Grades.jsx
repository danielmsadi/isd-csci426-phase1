import { Link } from "react-router-dom";
import { Award, BookOpen, ChevronDown, Printer, TrendingUp } from "lucide-react";
import { useApi } from "../../lib/useApi";
import { Alert, Badge, Button, Disclosure, Empty, Load, PageHeader, Stat } from "../../components/ui";
import { gradeTone, plural } from "../../lib/format";

export default function Grades() {
  const state = useApi("/student/grades");
  return (
    <Load state={state}>
      {(d) =>
        d.restricted ? (
          <div className="stack-lg">
            <PageHeader title="Grades" />
            <Alert tone="danger" title="Your grades are on hold" action={<Link to="/student/finance" className="btn btn-sm btn-danger">See my balance</Link>}>
              {d.message}
            </Alert>
          </div>
        ) : (
          <View d={d} />
        )
      }
    </Load>
  );
}

function View({ d }) {
  // Open the newest semester that has a published grade; the rest stay folded.
  const latest = (d.semesters.find((s) => s.courses.some((c) => c.letter)) ?? d.semesters[0])?.id;
  return (
    <>
      <div className="stack-lg screen-only">
        <PageHeader title="Grades" actions={<Button variant="ghost" icon={Printer} onClick={() => window.print()}>Print transcript</Button>} />
        <div className="stats stats-3">
          <Stat icon={TrendingUp} label="GPA" value={d.gpa?.toFixed(2) ?? "—"} />
          <Stat icon={Award} label="Standing" value={d.standing} tone="success" />
          <Stat icon={BookOpen} label="Credits earned" value={d.earnedCredits} tone="purple" />
        </div>
        {d.semesters.length === 0 && <Empty icon={BookOpen} title="No grades yet">Your grades appear here when they are published.</Empty>}
        <div className="stack">
          {d.semesters.map((s) => (
            <Disclosure
              key={s.id}
              className="card"
              title={s.name}
              open={s.id === latest}
              meta={<span className="muted small">{s.gpa !== null ? `GPA ${s.gpa.toFixed(2)}` : "In progress"}</span>}
            >
              {s.courses.map((c) => <CourseGrade key={c.code} c={c} weights={d.weights} />)}
            </Disclosure>
          ))}
        </div>
      </div>
      <Transcript d={d} />
    </>
  );
}

function CourseGrade({ c, weights }) {
  return (
    <details className="offering">
      <summary>
        <div className="grow">
          <strong>{c.name}</strong>
          <p className="muted small">{c.code} · {plural(c.credits, "credit")}</p>
        </div>
        {c.letter ? <span className={`grade grade-${gradeTone(c.letter)}`}>{c.letter}</span> : <Badge>In progress</Badge>}
        <ChevronDown size={18} className="chev" />
      </summary>
      <dl className="scores">
        {[["Coursework", c.coursework, weights.coursework], ["Midterm", c.midterm, weights.midterm], ["Final", c.final, weights.final]].map(([label, score, weight]) => (
          <div key={label}><dt>{label} <span>{Math.round(weight * 100)}%</span></dt><dd>{score ?? "—"}</dd></div>
        ))}
      </dl>
    </details>
  );
}

/** The full transcript, on paper only. */
function Transcript({ d }) {
  return (
    <div className="print-only">
      <h1>Transcript</h1>
      <p>GPA {d.gpa?.toFixed(2) ?? "—"} · {d.standing} · {d.earnedCredits} credits earned</p>
      {d.semesters.map((s) => (
        <section key={s.id}>
          <h3>{s.name} · {s.credits} credits{s.gpa !== null ? ` · GPA ${s.gpa.toFixed(2)}` : ""}</h3>
          <table className="table table-sm">
            <thead><tr><th>Course</th><th>Credits</th><th>Coursework</th><th>Midterm</th><th>Final</th><th>Grade</th></tr></thead>
            <tbody>
              {s.courses.map((c) => (
                <tr key={c.code}><td>{c.code} {c.name}</td><td>{c.credits}</td><td>{c.coursework ?? "—"}</td><td>{c.midterm ?? "—"}</td><td>{c.final ?? "—"}</td><td>{c.letter ?? "In progress"}</td></tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
}
