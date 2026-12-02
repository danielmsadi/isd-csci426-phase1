import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Save, Search, Send, UserPlus } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { Badge, Button, Card, Empty, Load, PageHeader, useToast } from "../../components/ui";
import { Link } from "react-router-dom";
import { gradeTone, slot } from "../../lib/format";

const W = { coursework: 0.3, midterm: 0.3, final: 0.4 };
const SCALE = [[90, "A"], [85, "B+"], [80, "B"], [75, "C+"], [70, "C"], [65, "D+"], [60, "D"], [0, "F"]];
const preview = (r) => {
  if ([r.coursework, r.midterm, r.final].some((v) => v === "" || v === null || v === undefined)) return null;
  const total = Math.round((r.coursework * W.coursework + r.midterm * W.midterm + r.final * W.final) * 10) / 10;
  return { total, letter: SCALE.find(([min]) => total >= min)[1] };
};

export default function Gradebook() {
  const [params, setParams] = useSearchParams();
  const sectionId = params.get("section");
  const [q, setQ] = useState("");
  const lookups = useApi("/admin/lookups");
  const semesters = lookups.data?.semesters || [];
  const [semesterId, setSemesterId] = useState("");
  const activeId = semesterId || semesters.find((s) => s.is_current)?.id || semesters[0]?.id || "";
  const sections = useApi(`/admin/sections?semester=${activeId}&q=${encodeURIComponent(q)}`);

  return (
    <div className="stack-lg">
      <PageHeader title="Gradebook" description="Enter coursework (30%), midterm (30%) and final (40%) scores, then publish to students." />
      <div className="grid-side">
        <Card title="Sections" padded={false}>
          <div className="card-body stack">
            {semesters.length > 0 && (
              <select value={activeId} onChange={(e) => setSemesterId(e.target.value)} aria-label="Semester">
                {semesters.map((s) => <option key={s.id} value={s.id}>{s.name}{s.is_current ? " (current)" : ""}</option>)}
              </select>
            )}
            <div className="search">
              <Search size={16} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a section" aria-label="Find a section" />
            </div>
          </div>
          <Load state={sections}>
            {(rows) => !rows.length ? (
              <Empty title="No sections">{semesters.length ? "Create sections on the Sections page." : <>Create a semester in <Link to="/admin/settings">Settings</Link> first.</>}</Empty>
            ) : (
              <ul className="list selectable">
                {rows.slice(0, 40).map((s) => (
                  <li key={s.id} className={String(s.id) === sectionId ? "active" : ""} onClick={() => setParams({ section: s.id })}>
                    <div className="grow">
                      <span className="code">{s.course_code}-{s.section_no}</span>
                      <p className="small muted">{s.course_name}</p>
                    </div>
                    <Badge>{s.enrolled}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Load>
        </Card>
        {sectionId ? <Roster key={sectionId} id={sectionId} /> : <Empty title="Choose a section">Pick a section on the left to open its gradebook.</Empty>}
      </div>
    </div>
  );
}

function Roster({ id }) {
  const notify = useToast();
  const state = useApi(`/admin/sections/${id}/roster`);
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState("");
  useEffect(() => {
    if (state.data) setRows(state.data.roster.map((r) => ({ ...r, coursework: r.coursework ?? "", midterm: r.midterm ?? "", final: r.final ?? "" })));
  }, [state.data]);

  const [studentNo, setStudentNo] = useState("");
  const addStudent = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/admin/sections/${id}/students`, { studentNo });
      notify("Student added to the section.");
      setStudentNo("");
      state.reload();
    } catch (err) {
      notify(err.message, "danger");
    }
  };
  const change = (i, k, v) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const save = async (publish) => {
    setBusy(publish ? "publish" : "save");
    try {
      const grades = rows.map((r) => ({
        id: r.id,
        ...Object.fromEntries(["coursework", "midterm", "final"].map((k) => [k, r[k] === "" ? null : Number(r[k])])),
      }));
      const res = await api.put(`/admin/sections/${id}/grades`, { grades, publish });
      notify(res.message);
      state.reload();
    } catch (err) {
      notify(err.message, "danger");
    } finally {
      setBusy("");
    }
  };

  return (
    <Load state={state}>
      {({ section }) => (
        <Card
          title={`${section.course_code}-${section.section_no} · ${section.course_name}`}
          subtitle={`${slot(section)} · ${section.instructor || "TBA"} · ${rows.length} students`}
          action={rows.length > 0 && (
            <div className="row-gap">
              <Button variant="ghost" size="sm" icon={Save} loading={busy === "save"} onClick={() => save(false)}>Save draft</Button>
              <Button size="sm" icon={Send} loading={busy === "publish"} onClick={() => save(true)}>Publish</Button>
            </div>
          )}
          padded={false}
        >
          {rows.length ? (
            <div className="table-wrap">
              <table className="table gradebook">
                <thead><tr><th>Student</th><th>Coursework</th><th>Midterm</th><th>Final</th><th>Total</th><th>Grade</th></tr></thead>
                <tbody>
                  {rows.map((r, i) => {
                    const p = preview(r);
                    return (
                      <tr key={r.id}>
                        <td><strong className="small">{r.name}</strong><p className="muted small">{r.student_no}</p></td>
                        {["coursework", "midterm", "final"].map((k) => (
                          <td key={k}><input type="number" min={0} max={100} value={r[k]} onChange={(e) => change(i, k, e.target.value)} aria-label={`${k} for ${r.name}`} /></td>
                        ))}
                        <td>{p?.total ?? "—"}</td>
                        <td>
                          {p ? <Badge tone={gradeTone(p.letter)}>{p.letter}</Badge> : "—"}
                          {r.published ? <span className="small muted"> · published</span> : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="No students in this section" />
          )}
          <form className="card-body roster-add" onSubmit={addStudent}>
            <input value={studentNo} onChange={(e) => setStudentNo(e.target.value)} placeholder="Student ID, e.g. 27000001" aria-label="Student ID" required />
            <Button type="submit" variant="soft" size="sm" icon={UserPlus}>Add student</Button>
          </form>
        </Card>
      )}
    </Load>
  );
}
