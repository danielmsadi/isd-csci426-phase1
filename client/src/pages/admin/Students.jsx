import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, UserPlus } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { useDialogParam } from "../../lib/useDialogParam";
import { useSearch } from "../../lib/useSearch";
import SearchBox from "../../components/SearchBox";
import { Alert, Avatar, Badge, Button, Card, Empty, Field, Load, Modal, PageHeader, Paged } from "../../components/ui";

const TONE = { suspended: "danger", graduated: "info" };

export default function Students() {
  const search = useSearch();
  const [program, setProgram] = useState("");
  const [open, setOpen] = useDialogParam();
  const state = useApi(`/admin/students?q=${encodeURIComponent(search.query)}&program=${program}`);
  const lookups = useApi("/admin/lookups");

  return (
    <div className="stack-lg">
      <PageHeader title="Students" actions={<Button icon={UserPlus} onClick={() => setOpen(true)}>New student</Button>} />
      <div className="toolbar">
        <SearchBox value={search.text} onChange={search.setText} placeholder="Search by name, ID or email" />
        <select value={program} onChange={(e) => setProgram(e.target.value)} aria-label="Program">
          <option value="">All programs</option>
          {(lookups.data?.programs || []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>
      <Card padded={false}>
        <Load state={state}>
          {(rows) =>
            rows.length ? (
              <Paged key={`${search.query}-${program}`} rows={rows} cap={200}>
                {(visible) => (
                  <ul className="rows">
                    {visible.map((s) => (
                      <li key={s.id}>
                        <Link to={`/admin/students/${s.id}`} className="row-link">
                          <Avatar name={`${s.first_name} ${s.last_name}`} size={40} />
                          <div className="grow">
                            <strong>{s.first_name} {s.last_name}</strong>
                            <p className="muted small">{s.student_no} · {s.program_name}</p>
                          </div>
                          {s.status !== "active" && <Badge tone={TONE[s.status]}>{s.status}</Badge>}
                          <ChevronRight size={18} className="muted" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Paged>
            ) : (
              <Empty title="No students found">Try another name or program.</Empty>
            )
          }
        </Load>
      </Card>
      <NewStudent open={open} onClose={() => setOpen(false)} lookups={lookups.data} onDone={state.reload} />
    </div>
  );
}

function NewStudent({ open, onClose, lookups, onDone }) {
  const empty = { firstName: "", lastName: "", programId: "", campus: "Beirut", phone: "", dateOfBirth: "", gender: "", nationality: "Lebanese" };
  const [form, setForm] = useState(empty);
  const [created, setCreated] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      setCreated(await api.post("/admin/students", form));
      setForm(empty);
      onDone();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const close = () => (setCreated(null), onClose());

  return (
    <Modal open={open} title={created ? "Student account created" : "New student"} onClose={close} wide>
      {created ? (
        <div className="stack">
          <Alert tone="success" title="Share these credentials with the student">They should change the password after the first sign-in.</Alert>
          <dl className="facts">
            <div><dt>Student ID</dt><dd>{created.studentNo}</dd></div>
            <div><dt>Email</dt><dd>{created.email}</dd></div>
            <div><dt>Temporary password</dt><dd className="code">{created.tempPassword}</dd></div>
          </dl>
        </div>
      ) : (
        <form className="form-grid" onSubmit={submit}>
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="First name"><input value={form.firstName} onChange={set("firstName")} required /></Field>
          <Field label="Last name"><input value={form.lastName} onChange={set("lastName")} required /></Field>
          <Field label="Program" className="span-2">
            <select value={form.programId} onChange={set("programId")} required>
              <option value="">Choose…</option>
              {(lookups?.programs || []).map((p) => <option key={p.id} value={p.id}>{p.name} · {p.level}</option>)}
            </select>
          </Field>
          <Field label="Campus">
            <select value={form.campus} onChange={set("campus")}>{(lookups?.campuses || []).map((c) => <option key={c}>{c}</option>)}</select>
          </Field>
          <Field label="Phone"><input value={form.phone} onChange={set("phone")} /></Field>
          <Field label="Date of birth"><input type="date" value={form.dateOfBirth} onChange={set("dateOfBirth")} /></Field>
          <Field label="Gender">
            <select value={form.gender} onChange={set("gender")}><option value="">—</option><option>Female</option><option>Male</option></select>
          </Field>
          <div className="modal-actions span-2">
            <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
            <Button type="submit" loading={busy}>Create account</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
