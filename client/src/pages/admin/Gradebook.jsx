import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, ChevronRight, Save, Send, UserPlus } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { useSearch } from "../../lib/useSearch";
import SearchBox from "../../components/SearchBox";
import { Badge, Button, Card, Empty, Load, PageHeader, Paged, useToast } from "../../components/ui";
import { gradeTone, plural } from "../../lib/format";

const W = { coursework: 0.3, midterm: 0.3, final: 0.4 };
const SCALE = [[90, "A"], [85, "B+"], [80, "B"], [75, "C+"], [70, "C"], [65, "D+"], [60, "D"], [0, "F"]];
const preview = (r) => {
  if ([r.coursework, r.midterm, r.final].some((v) => v === "" || v === null || v === undefined)) return null;
  const total = Math.round((r.coursework * W.coursework + r.midterm * W.midterm + r.final * W.final) * 10) / 10;
  return { total, letter: SCALE.find(([min]) => total >= min)[1] };
};

/** First pick a section, then grade it: one step at a time. */
export default function Gradebook() {
  const [params] = useSearchParams();
  const sectionId = params.get("section");
  return sectionId ? <Roster key={sectionId} id={sectionId} /> : <ChooseSection />;
}

function ChooseSection() {
  const search = useSearch();
  const lookups = useApi("/admin/lookups");
  const semesters = lookups.data?.semesters || [];
  const [semesterId, setSemesterId] = useState("");
  const activeId = semesterId || semesters.find((s) => s.is_current)?.id || semesters[0]?.id || "";
  const sections = useApi(`/admin/sections?semester=${activeId}&q=${encodeURIComponent(search.query)}`);

  return (
    <div className="stack-lg">
      <PageHeader title="Gradebook" description="Choose a section to enter its grades." />
      <div className="toolbar">
        <SearchBox value={search.text} onChange={search.setText} placeholder="Search by course or instructor" />
        {semesters.length > 0 && (
          <select value={activeId} onChange={(e) => setSemesterId(e.target.value)} aria-label="Semester">
            {semesters.map((s) => <option key={s.id} value={s.id}>{s.name}{s.is_current ? " (current)" : ""}</option>)}
          </select>
        )}
      </div>
      <Card padded={false}>
        <Load state={sections}>
          {(rows) => !rows.length ? (
            <Empty title="No sections found">
              {semesters.length ? "Try another search, or create sections on the Sections page." : <>Create a semester in <Link to="/admin/settings">Settings</Link> first.</>}
            </Empty>
          ) : (
            <Paged key={`${activeId}-${search.query}`} rows={rows} cap={300}>
              {(visible) => (
                <ul className="rows">
                  {visible.map((s) => (
                    <li key={s.id}>
                      <Link className="row-link" to={`/admin/gradebook?section=${s.id}`}>
                        <div className="grow"><strong>{s.course_name}</strong><p className="muted small">{s.course_code}-{s.section_no} · {s.instructor || "Instructor TBA"}</p></div>
                        <span className="muted small nowrap">{plural(s.enrolled, "student")}</span>
                        <ChevronRight size={18} className="muted" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Paged>
          )}
        </Load>
      </Card>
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
        <div className="stack-lg">
          <Link to="/admin/gradebook" className="back-link"><ArrowLeft size={16} /> All sections</Link>
          <PageHeader
            title={section.course_name}
            description={`${section.course_code}-${section.section_no} · ${section.instructor || "Instructor TBA"} · ${plural(rows.length, "student")}`}
            actions={rows.length > 0 && <>
              <Button variant="ghost" icon={Save} loading={busy === "save"} onClick={() => save(false)}>Save draft</Button>
              <Button icon={Send} loading={busy === "publish"} onClick={() => save(true)}>Publish grades</Button>
            </>}
          />
          <Card padded={false}>
            {rows.length ? (
              <div className="table-wrap">
                <table className="table gradebook">
                  <thead><tr><th>Student</th><th>Coursework 30%</th><th>Midterm 30%</th><th>Final 40%</th><th>Total</th><th>Grade</th></tr></thead>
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
        </div>
      )}
    </Load>
  );
}
