import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CalendarPlus, Pencil, Plus, Trash2, UserPlus } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { date as fmtDate, plural, shortDate } from "../../lib/format";
import { Alert, Avatar, Badge, Button, Card, Empty, Field, Load, Modal, PageHeader, Paged, Tabs, useToast } from "../../components/ui";

export default function Settings() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "semesters";
  return (
    <div className="stack-lg">
      <PageHeader title="Settings" />
      <Tabs
        value={tab}
        onChange={(t) => setParams({ tab: t })}
        tabs={[
          { value: "semesters", label: "Semesters" },
          { value: "instructors", label: "Instructors" },
          { value: "staff", label: "Administrators" },
          { value: "activity", label: "Activity log" },
        ]}
      />
      {tab === "semesters" && <Semesters />}
      {tab === "instructors" && <Instructors />}
      {tab === "staff" && <Staff />}
      {tab === "activity" && <Activity />}
    </div>
  );
}

// ───────────── Semesters ─────────────

const SEMESTER_FIELDS = [
  ["name", "Name", "text", "e.g. Spring 2027"],
  ["start_date", "Classes start", "date"], ["end_date", "Classes end", "date"],
  ["registration_start", "Registration opens", "date"], ["registration_end", "Registration closes", "date"],
  ["drop_deadline", "Drop & full refund deadline", "date"],
  ["min_credits", "Minimum credits", "number"], ["max_credits", "Maximum credits", "number"],
  ["installment_1", "Installment 1 due", "date"], ["installment_2", "Installment 2 due", "date"],
  ["installment_3", "Installment 3 due", "date"], ["installment_4", "Installment 4 due", "date"],
];

function Semesters() {
  const notify = useToast();
  const state = useApi("/admin/semesters");
  const [editing, setEditing] = useState(null);

  const makeCurrent = async (s) => {
    try {
      await api.post(`/admin/semesters/${s.id}/current`);
      notify(`${s.name} is now the current semester.`);
      state.reload();
    } catch (err) {
      notify(err.message, "danger");
    }
  };
  const remove = async (s) => {
    try {
      await api.delete(`/admin/semesters/${s.id}`);
      notify("Semester deleted.");
      state.reload();
    } catch (err) {
      notify(err.message, "danger");
    }
  };

  return (
    <Card
      title="Semesters"
      action={<Button size="sm" icon={CalendarPlus} onClick={() => setEditing({ term: "Fall", min_credits: 12, max_credits: 18 })}>New semester</Button>}
      padded={false}
    >
      <Load state={state}>
        {(rows) =>
          rows.length ? (
            <ul className="rows">
              {rows.map((s) => (
                <li key={s.id}>
                  <div className="grow">
                    <strong>{s.name}</strong>
                    <p className="muted small">{shortDate(s.start_date)} – {shortDate(s.end_date)}</p>
                  </div>
                  {s.is_current ? <Badge tone="success">Current</Badge> : <Button variant="ghost" size="sm" onClick={() => makeCurrent(s)}>Make current</Button>}
                  <div className="row-actions">
                    <button className="icon-btn" onClick={() => setEditing(s)} aria-label={`Edit ${s.name}`} title="All dates and limits"><Pencil size={17} /></button>
                    {!s.is_current && <button className="icon-btn danger" onClick={() => remove(s)} aria-label={`Delete ${s.name}`} title="Delete"><Trash2 size={17} /></button>}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="No semesters yet">Create the first semester to open registration. It becomes the current semester automatically.</Empty>
          )
        }
      </Load>
      <SemesterForm semester={editing} onClose={() => setEditing(null)} onDone={state.reload} />
    </Card>
  );
}

function SemesterForm({ semester, onClose, onDone }) {
  const notify = useToast();
  const isNew = semester && !semester.id;
  const [form, setForm] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setForm(semester || {});
    setError("");
  }, [semester]);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (isNew) await api.post("/admin/semesters", form);
      else await api.put(`/admin/semesters/${semester.id}`, form);
      notify(isNew ? "Semester created." : "Semester saved.");
      onDone();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={Boolean(semester)} title={isNew ? "New semester" : `Edit ${semester?.name}`} onClose={onClose} wide>
      <form className="form-grid" onSubmit={submit}>
        {error && <Alert tone="danger">{error}</Alert>}
        <Field label="Term" hint="Used to plan which courses students can take in it.">
          <select value={form.term || "Fall"} onChange={(e) => setForm({ ...form, term: e.target.value })}>
            <option>Fall</option><option>Spring</option><option>Summer</option>
          </select>
        </Field>
        {SEMESTER_FIELDS.map(([key, label, type, placeholder]) => (
          <Field key={key} label={label}>
            <input type={type} value={form[key] ?? ""} placeholder={placeholder} onChange={(e) => setForm({ ...form, [key]: e.target.value })} required />
          </Field>
        ))}
        <div className="modal-actions span-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>{isNew ? "Create semester" : "Save semester"}</Button>
        </div>
      </form>
    </Modal>
  );
}

// ───────────── Instructors ─────────────

function Instructors() {
  const notify = useToast();
  const state = useApi("/admin/instructors");
  const [editing, setEditing] = useState(null);
  const remove = async (i) => {
    try {
      await api.delete(`/admin/instructors/${i.id}`);
      notify("Instructor removed.");
      state.reload();
    } catch (err) {
      notify(err.message, "danger");
    }
  };

  return (
    <Card title="Instructors" action={<Button size="sm" icon={Plus} onClick={() => setEditing({})}>Add instructor</Button>} padded={false}>
      <Load state={state}>
        {(rows) =>
          rows.length ? (
            <Paged rows={rows}>
              {(visible) => (
                <ul className="rows">
                  {visible.map((i) => (
                    <li key={i.id}>
                      <div className="grow"><strong>{i.name}</strong><p className="muted small">{i.department} · {i.email}</p></div>
                      <span className="muted small hide-sm">{plural(i.sections, "section")}</span>
                      <div className="row-actions">
                        <button className="icon-btn" onClick={() => setEditing(i)} aria-label={`Edit ${i.name}`} title="Edit"><Pencil size={17} /></button>
                        <button className="icon-btn danger" onClick={() => remove(i)} aria-label={`Remove ${i.name}`} title="Remove"><Trash2 size={17} /></button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Paged>
          ) : (
            <Empty title="No instructors yet">Add the faculty members who teach this semester.</Empty>
          )
        }
      </Load>
      <InstructorForm instructor={editing} onClose={() => setEditing(null)} onDone={state.reload} />
    </Card>
  );
}

function InstructorForm({ instructor, onClose, onDone }) {
  const notify = useToast();
  const isNew = instructor && !instructor.id;
  const [form, setForm] = useState({});
  const [error, setError] = useState("");
  useEffect(() => {
    setForm({ name: instructor?.name || "", email: instructor?.email || "", department: instructor?.department || "" });
    setError("");
  }, [instructor]);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    try {
      if (isNew) await api.post("/admin/instructors", form);
      else await api.patch(`/admin/instructors/${instructor.id}`, form);
      notify(isNew ? "Instructor added." : "Instructor saved.");
      onDone();
      onClose();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Modal open={Boolean(instructor)} title={isNew ? "Add instructor" : `Edit ${instructor?.name}`} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        {error && <Alert tone="danger">{error}</Alert>}
        <Field label="Full name"><input value={form.name ?? ""} onChange={set("name")} placeholder="Dr. First Last" required /></Field>
        <Field label="Email"><input type="email" value={form.email ?? ""} onChange={set("email")} required /></Field>
        <Field label="Department code" hint="The course prefix they teach, e.g. CSCI, MATH, MGMT.">
          <input value={form.department ?? ""} onChange={(e) => setForm({ ...form, department: e.target.value.toUpperCase() })} required />
        </Field>
        <div className="modal-actions">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit">Save</Button>
        </div>
      </form>
    </Modal>
  );
}

// ───────────── Activity log ─────────────

const ACTIONS = {
  "student.create": "Created student", "student.update": "Updated student", "student.reset-password": "Reset student password",
  "section.add-student": "Added student to section", "grades.save": "Saved grades (draft)", "grades.publish": "Published grades",
  "request.approved": "Approved request", "request.rejected": "Rejected request", "payment.record": "Recorded payment",
  "staff.create": "Added administrator", "staff.remove": "Removed administrator", "semester.make-current": "Changed current semester",
  "enrollment.drop": "Student dropped a course",
};

function Activity() {
  const [q, setQ] = useState("");
  const state = useApi(`/admin/audit?q=${encodeURIComponent(q)}`);
  return (
    <Card title="Activity log" subtitle="Who changed what, and when." padded={false}>
      <div className="card-body">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by action, student ID, receipt or staff email" aria-label="Filter activity" />
      </div>
      <Load state={state}>
        {(rows) =>
          rows.length ? (
            <Paged key={q} rows={rows} cap={300}>
              {(visible) => (
                <ul className="rows">
                  {visible.map((r) => (
                    <li key={r.id}>
                      <div className="grow"><strong>{ACTIONS[r.action] || r.action}</strong><p className="muted small">{r.by_name || "System"} · {r.target}</p></div>
                      <span className="muted small nowrap">{r.created_at.replace("T", " ").slice(0, 16)} UTC</span>
                    </li>
                  ))}
                </ul>
              )}
            </Paged>
          ) : (
            <Empty title="No activity yet">Actions such as publishing grades or recording payments appear here.</Empty>
          )
        }
      </Load>
    </Card>
  );
}

// ───────────── Administrators ─────────────

function Staff() {
  const notify = useToast();
  const state = useApi("/admin/staff");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ firstName: "", lastName: "", email: "" });
  const [created, setCreated] = useState(null);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    try {
      setCreated(await api.post("/admin/staff", form));
      setForm({ firstName: "", lastName: "", email: "" });
      state.reload();
    } catch (err) {
      setError(err.message);
    }
  };
  const remove = async (u) => {
    try {
      await api.delete(`/admin/staff/${u.id}`);
      notify("Account removed.");
      state.reload();
    } catch (err) {
      notify(err.message, "danger");
    }
  };
  const close = () => {
    setOpen(false);
    setCreated(null);
    setError("");
  };

  return (
    <Card title="Administrators" action={<Button size="sm" icon={UserPlus} onClick={() => setOpen(true)}>Add administrator</Button>} padded={false}>
      <Load state={state}>
        {(rows) => (
          <ul className="rows">
            {rows.map((u) => (
              <li key={u.id}>
                <Avatar name={`${u.first_name} ${u.last_name}`} />
                <div className="grow"><strong>{u.first_name} {u.last_name}</strong><p className="muted small">{u.email} · since {fmtDate(u.created_at)}</p></div>
                <button className="icon-btn danger" onClick={() => remove(u)} aria-label={`Remove ${u.email}`} title="Remove"><Trash2 size={17} /></button>
              </li>
            ))}
          </ul>
        )}
      </Load>
      <Modal open={open} title="Add administrator" onClose={close}>
        {created ? (
          <div className="stack">
            <Alert tone="success" title="Account created">Give these sign-in details to the staff member. They should change the password after signing in.</Alert>
            <dl className="facts">
              <div><dt>Email</dt><dd>{created.email}</dd></div>
              <div><dt>Temporary password</dt><dd className="code">{created.tempPassword}</dd></div>
            </dl>
            <div className="modal-actions"><Button onClick={close}>Done</Button></div>
          </div>
        ) : (
          <form className="stack" onSubmit={submit}>
            {error && <Alert tone="danger">{error}</Alert>}
            <div className="form-grid">
              <Field label="First name"><input value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} required /></Field>
              <Field label="Last name"><input value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} required /></Field>
            </div>
            <Field label="Work email"><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></Field>
            <div className="modal-actions">
              <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
              <Button type="submit">Create account</Button>
            </div>
          </form>
        )}
      </Modal>
    </Card>
  );
}
