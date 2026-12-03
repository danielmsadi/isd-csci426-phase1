import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, BookOpen, Clock, DollarSign, GraduationCap } from "lucide-react";
import { useApi } from "../../lib/useApi";
import { Badge, Load, Tabs } from "../../components/ui";
import { money } from "../../lib/format";

export default function ProgramDetail() {
  const { id } = useParams();
  const state = useApi(`/public/programs/${id}`);
  const [tab, setTab] = useState("plan");

  return (
    <Load state={state} label="Loading program…">
      {({ program, courses, plan }) => <Detail {...{ program, courses, plan, tab, setTab }} />}
    </Load>
  );
}

function Detail({ program, courses, plan, tab, setTab }) {
  const terms = useMemo(() => {
    const map = new Map();
    for (const row of plan) {
      const t = map.get(row.term_no) || { label: row.term_label, items: [], credits: 0 };
      t.items.push(row);
      t.credits += row.credits;
      map.set(row.term_no, t);
    }
    return [...map.values()];
  }, [plan]);
  const categories = useMemo(() => {
    const map = new Map();
    for (const c of courses) map.set(c.category, [...(map.get(c.category) || []), c]);
    return [...map.entries()];
  }, [courses]);
  const years = program.level === "Undergraduate" ? Math.ceil(terms.length / 2) || 3 : program.level === "Diploma" ? 1 : 2;

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <Link to="/programs" className="back-link"><ArrowLeft size={16} /> All programs</Link>
          <p className="eyebrow eyebrow-gold">{program.school_name}</p>
          <h1>{program.name}</h1>
          {program.degree && <p>{program.degree}</p>}
          <div className="fact-row">
            <span><GraduationCap size={18} /> {program.level}</span>
            <span><BookOpen size={18} /> {program.credits} credits</span>
            <span><Clock size={18} /> About {years} year{years > 1 ? "s" : ""}</span>
            <span><DollarSign size={18} /> {money(program.credit_rate)} per credit</span>
          </div>
        </div>
      </section>
      <section className="section container">
        {program.description && <p className="lead program-desc">{program.description}</p>}
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "plan", label: "Study plan", count: terms.length || undefined },
            { value: "curriculum", label: "Curriculum", count: courses.length },
          ]}
        />
        {tab === "plan" &&
          (terms.length ? (
            <div className="plan-grid">
              {terms.map((t, i) => (
                <div key={i} className="plan-term">
                  <header>
                    <strong>{t.label}</strong>
                    <span className="muted small">{t.credits} cr</span>
                  </header>
                  {t.items.map((c, j) => (
                    <div key={j} className="plan-course">
                      <span className={c.code ? "code" : "code code-ghost"}>{c.code || "Elective"}</span>
                      <span className="plan-title">{c.title}</span>
                      <span className="muted small">{c.credits}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          ) : (
            <p className="muted">A term-by-term plan is not published for this program. See the curriculum tab.</p>
          ))}
        {tab === "curriculum" && (
          <div className="stack">
            {categories.map(([name, list]) => (
              <details key={name} className="accordion" open={!/elective/i.test(name)}>
                <summary>
                  <span>{name}</span>
                  <Badge>{list.length} courses</Badge>
                </summary>
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr><th>Code</th><th>Course</th><th>Credits</th><th>Prerequisites</th></tr>
                    </thead>
                    <tbody>
                      {list.map((c) => (
                        <tr key={c.code}>
                          <td className="code">{c.code}</td>
                          <td>{c.name}</td>
                          <td>{c.credits}</td>
                          <td className="muted">{c.prerequisites || "None"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            ))}
          </div>
        )}
        <div className="callout">
          <div>
            <h3>Interested in {program.name}?</h3>
            <p className="muted">Check the admission requirements, then apply online in a few minutes.</p>
          </div>
          <div className="row-gap">
            <Link to="/admissions" className="btn btn-ghost">Admission requirements</Link>
            <Link to={`/apply?program=${program.id}`} className="btn btn-primary">Apply to this program</Link>
          </div>
        </div>
      </section>
    </>
  );
}
