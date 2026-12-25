import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { GraduationCap, Pencil, Plus } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { useSearch } from "../../lib/useSearch";
import SearchBox from "../../components/SearchBox";
import Seats from "../../components/Seats";
import { Alert, Badge, Button, Card, Empty, Field, Load, Modal, PageHeader, Paged, useToast } from "../../components/ui";
import { slot } from "../../lib/format";

const TONE = { closed: "warning", cancelled: "danger" };

export default function Sections() {
  const search = useSearch();
  const [editing, setEditing] = useState(null);
  const lookups = useApi("/admin/lookups");
  const semesters = lookups.data?.semesters || [];
  const [semesterId, setSemesterId] = useState("");
  const activeId = semesterId || semesters.find((s) => s.is_current)?.id || semesters[0]?.id || "";
  const state = useApi(`/admin/sections?semester=${activeId}&q=${encodeURIComponent(search.query)}`);

  return (
    <div className="stack-lg">
      <PageHeader
        title="Sections"
        actions={activeId ? <Button icon={Plus} onClick={() => setEditing({})}>New section</Button> : null}
      />
      {lookups.data && !semesters.length ? (
        <Empty title="No semesters yet">Create the first semester in <Link to="/admin/settings">Settings</Link>, then add its sections here.</Empty>
      ) : (
        <div className="toolbar">
          <SearchBox value={search.text} onChange={search.setText} placeholder="Search by course or instructor" />
          <select value={activeId} onChange={(e) => setSemesterId(e.target.value)} aria-label="Semester">
            {semesters.map((s) => <option key={s.id} value={s.id}>{s.name}{s.is_current ? " (current)" : ""}</option>)}
          </select>
        </div>
      )}
      <Card padded={false}>
        <Load state={state}>
          {(rows) =>
            rows.length ? (
              <Paged key={`${activeId}-${search.query}`} rows={rows} cap={300}>
                {(visible) => (
                  <ul className="rows">
                    {visible.map((s) => (
                      <li key={s.id}>
                        <div className="grow">
                          <strong>{s.course_name}</strong>
                          <p className="muted small">{s.course_code}-{s.section_no} · {slot(s)}</p>
                          <p className="muted small">{s.instructor || "Instructor TBA"} · {s.room || "Room TBA"}</p>
                        </div>
                        {s.status !== "open" && <Badge tone={TONE[s.status]}>{s.status}</Badge>}
                        <Seats enrolled={s.enrolled} capacity={s.capacity} />
                        <div className="row-actions">
                          <Link className="icon-btn" to={`/admin/gradebook?section=${s.id}`} aria-label={`Gradebook of ${s.course_code}-${s.section_no}`} title="Gradebook"><GraduationCap size={18} /></Link>
                          <button className="icon-btn" onClick={() => setEditing(s)} aria-label={`Edit ${s.course_code}-${s.section_no}`} title="Edit"><Pencil size={17} /></button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Paged>
            ) : (
              <Empty title={search.query ? "No sections match your search" : "No sections in this semester yet"}>
                {search.query ? null : "Use New section to open the first one."}
              </Empty>
            )
          }
        </Load>
      </Card>
      <SectionForm section={editing} semesterId={activeId} instructors={lookups.data?.instructors || []} onClose={() => setEditing(null)} onDone={state.reload} />
    </div>
  );
}

function SectionForm({ section, semesterId, instructors, onClose, onDone }) {
  const notify = useToast();
  const isNew = section && !section.id;
  const [form, setForm] = useState({});
  const [error, setError] = useState("");
  useEffect(() => {
    if (!section) return;
    setError("");
    setForm({
      courseCode: section.course_code || "", sectionNo: section.section_no || "01", instructorId: section.instructor_id || "",
      room: section.room || "", days: section.days || "MW", startTime: section.start_time || "08:00", endTime: section.end_time || "09:15",
      capacity: section.capacity || 30, status: section.status || "open",
    });
  }, [section]);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    const body = { ...form, semesterId: Number(semesterId), instructorId: form.instructorId ? Number(form.instructorId) : null };
    try {
      if (isNew) await api.post("/admin/sections", body);
      else await api.patch(`/admin/sections/${section.id}`, body);
      notify(isNew ? "Section created." : "Section updated.");
      onDone();
      onClose();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Modal open={Boolean(section)} title={isNew ? "New section" : `Edit ${section?.course_code}-${section?.section_no}`} onClose={onClose} wide>
      <form className="form-grid" onSubmit={submit}>
        {error && <Alert tone="danger">{error}</Alert>}
        <Field label="Course code"><input value={form.courseCode} onChange={set("courseCode")} disabled={!isNew} required /></Field>
        <Field label="Section"><input value={form.sectionNo} onChange={set("sectionNo")} required /></Field>
        <Field label="Instructor" className="span-2">
          <select value={form.instructorId} onChange={set("instructorId")}>
            <option value="">TBA</option>
            {instructors.map((i) => <option key={i.id} value={i.id}>{i.name} · {i.department}</option>)}
          </select>
        </Field>
        <Field label="Days" hint="M T W R F S, e.g. MW or TR">
          <input value={form.days} onChange={(e) => setForm({ ...form, days: e.target.value.toUpperCase() })} required />
        </Field>
        <Field label="Room"><input value={form.room} onChange={set("room")} /></Field>
        <Field label="Starts"><input type="time" value={form.startTime} onChange={set("startTime")} required /></Field>
        <Field label="Ends"><input type="time" value={form.endTime} onChange={set("endTime")} required /></Field>
        <Field label="Capacity"><input type="number" min={1} value={form.capacity} onChange={set("capacity")} required /></Field>
        <Field label="Status">
          <select value={form.status} onChange={set("status")}><option value="open">Open</option><option value="closed">Closed</option><option value="cancelled">Cancelled</option></select>
        </Field>
        <div className="modal-actions span-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit">Save section</Button>
        </div>
      </form>
    </Modal>
  );
}
