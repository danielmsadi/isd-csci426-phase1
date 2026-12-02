import { useEffect, useState } from "react";
import { Pencil, Plus, Search } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { Alert, Button, Card, Empty, Field, Load, Modal, PageHeader, useToast } from "../../components/ui";

export default function Courses() {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(null);
  useEffect(() => {
    const t = setTimeout(() => setQuery(q), 250);
    return () => clearTimeout(t);
  }, [q]);
  const state = useApi(`/admin/courses?q=${encodeURIComponent(query)}`);

  return (
    <div className="stack-lg">
      <PageHeader title="Course catalog" description="Courses come from the official curricula. Add new ones or update titles and credits." actions={<Button icon={Plus} onClick={() => setEditing({})}>New course</Button>} />
      <div className="search">
        <Search size={16} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by code or title" aria-label="Search courses" />
      </div>
      <Card padded={false}>
        <Load state={state}>
          {(rows) =>
            rows.length ? (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Code</th><th>Title</th><th>Credits</th><th>Prerequisites</th><th>Offered</th><th>Sections now</th><th /></tr></thead>
                  <tbody>
                    {rows.map((c) => (
                      <tr key={c.code}>
                        <td className="code">{c.code}</td>
                        <td>{c.name}</td>
                        <td>{c.credits}</td>
                        <td className="muted">{c.prerequisites || "—"}</td>
                        <td className="small">{(c.offered_terms || "").replace(/,/g, " · ")}</td>
                        <td>{c.sections}</td>
                        <td className="right"><button className="icon-btn" onClick={() => setEditing(c)} aria-label={`Edit ${c.code}`}><Pencil size={16} /></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty title="No courses found" />
            )
          }
        </Load>
      </Card>
      <CourseForm course={editing} onClose={() => setEditing(null)} onDone={state.reload} />
    </div>
  );
}

function CourseForm({ course, onClose, onDone }) {
  const notify = useToast();
  const isNew = course && !course.code;
  const [form, setForm] = useState({});
  const [error, setError] = useState("");
  useEffect(() => {
    if (course) setForm({
      code: course.code || "", name: course.name || "", credits: course.credits ?? 3, description: course.description || "",
      prerequisites: course.prerequisites || "", offeredTerms: (course.offered_terms || "Fall,Spring").split(","),
    });
    setError("");
  }, [course]);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    try {
      if (isNew) {
        await api.post("/admin/courses", { ...form, prerequisites: form.prerequisites.split(/[,\s]+/).filter(Boolean) });
      } else {
        await api.patch(`/admin/courses/${course.code}`, { name: form.name, credits: form.credits, description: form.description, offeredTerms: form.offeredTerms });
      }
      notify(isNew ? "Course created." : "Course updated.");
      onDone();
      onClose();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Modal open={Boolean(course)} title={isNew ? "New course" : `Edit ${course?.code}`} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        {error && <Alert tone="danger">{error}</Alert>}
        {isNew && <Field label="Code"><input value={form.code} onChange={set("code")} placeholder="CSCI495" required /></Field>}
        <Field label="Title"><input value={form.name} onChange={set("name")} required /></Field>
        <Field label="Credits"><input type="number" min={0} max={12} value={form.credits} onChange={set("credits")} required /></Field>
        {isNew && <Field label="Prerequisites" hint="Comma-separated codes"><input value={form.prerequisites} onChange={set("prerequisites")} /></Field>}
        <Field label="Offered in" hint="Students' graduation plans only place the course in these terms.">
          <div className="row-gap">
            {["Fall", "Spring", "Summer"].map((t) => (
              <label key={t} className="switch">
                <input
                  type="checkbox"
                  checked={(form.offeredTerms || []).includes(t)}
                  onChange={(e) => setForm({ ...form, offeredTerms: e.target.checked ? [...(form.offeredTerms || []), t] : form.offeredTerms.filter((x) => x !== t) })}
                />
                <span>{t}</span>
              </label>
            ))}
          </div>
        </Field>
        <Field label="Description"><textarea rows={3} value={form.description} onChange={set("description")} /></Field>
        <div className="modal-actions">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit">Save</Button>
        </div>
      </form>
    </Modal>
  );
}
