import { Link } from "react-router-dom";
import { Lock, Printer } from "lucide-react";
import { useApi } from "../../lib/useApi";
import { Alert, Badge, Button, Card, Load, PageHeader, Stat } from "../../components/ui";
import { gradeTone } from "../../lib/format";
import { Award, BookOpen, TrendingUp } from "lucide-react";

export default function Grades() {
  const state = useApi("/student/grades");
  return (
    <Load state={state}>
      {(d) =>
        d.restricted ? (
          <div className="stack-lg">
            <PageHeader title="Grades & transcript" />
            <Alert tone="danger" title="Academic records are on hold" action={<Link to="/student/finance" className="btn btn-sm btn-danger">Go to finance</Link>}>
              <Lock size={14} /> {d.message}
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
  return (
    <div className="stack-lg printable">
      <PageHeader
        title="Grades & transcript"
        description={`Coursework ${d.weights.coursework * 100}% · Midterm ${d.weights.midterm * 100}% · Final ${d.weights.final * 100}%`}
        actions={<Button variant="ghost" icon={Printer} onClick={() => window.print()}>Print transcript</Button>}
      />
      <div className="stats stats-3">
        <Stat icon={TrendingUp} label="Cumulative GPA" value={d.gpa?.toFixed(2) ?? "—"} tone="brand" />
        <Stat icon={Award} label="Academic standing" value={d.standing} tone="success" />
        <Stat icon={BookOpen} label="Earned credits" value={d.earnedCredits} tone="purple" />
      </div>
      {d.semesters.map((s) => (
        <Card key={s.id} title={s.name} subtitle={`${s.credits} credits${s.gpa !== null ? ` · Term GPA ${s.gpa.toFixed(2)}` : ""}`} padded={false}>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>Course</th><th>Credits</th><th className="right">Coursework</th><th className="right">Midterm</th><th className="right">Final</th><th className="right">Grade</th></tr>
              </thead>
              <tbody>
                {s.courses.map((c) => (
                  <tr key={c.code}>
                    <td><span className="code">{c.code}</span> {c.name}</td>
                    <td>{c.credits}</td>
                    <td className="right">{c.coursework ?? "—"}</td>
                    <td className="right">{c.midterm ?? "—"}</td>
                    <td className="right">{c.final ?? "—"}</td>
                    <td className="right">{c.letter ? <Badge tone={gradeTone(c.letter)}>{c.letter}</Badge> : <Badge>In progress</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ))}
    </div>
  );
}
