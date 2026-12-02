import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Copy, Search, UserPlus } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { Alert, Avatar, Badge, Button, Card, Empty, Field, Load, Modal, PageHeader, useToast } from "../../components/ui";

const TONE = { active: "success", suspended: "danger", graduated: "info" };

export default function Students() {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [program, setProgram] = useState("");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setQuery(q), 250);
    return () => clearTimeout(t);
  }, [q]);
  const state = useApi(`/admin/students?q=${encodeURIComponent(query)}&program=${program}`);
  const lookups = useApi("/admin/lookups");

  return (
    <div className="stack-lg">
      <PageHeader title="Students" description="Search, create and manage student accounts." actions={<Button icon={UserPlus} onClick={() => setOpen(true)}>New student</Button>} />
      <div className="toolbar">
        <div className="search grow">
          <Search size={16} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, ID or email" aria-label="Search students" />
        </div>
        <select value={program} onChange={(e) => setProgram(e.target.value)} aria-label="Program">
          <option value="">All programs</option>
          {(lookups.data?.programs || []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>
      <Card padded={false}>
        <Load state={state}>
          {(rows) =>
            rows.length ? (
              <div className="table-wrap">
                <table className="table table-hover">
                  <thead><tr><th>Student</th><th>ID</th><th>Program</th><th>Campus</th><th>Status</th></tr></thead>
                  <tbody>
                    {rows.map((s) => (
                      <tr key={s.id}>
                        <td>
                          <Link to={`/admin/students/${s.id}`} className="person">
                            <Avatar name={`${s.first_name} ${s.last_name}`} size={32} />
                            <span><strong>{s.first_name} {s.last_name}</strong><small className="muted">{s.email}</small></span>
                          </Link>
                        </td>
                        <td className="code">{s.student_no}</td>
                        <td>{s.program_name}</td>
                        <td>{s.campus}</td>
                        <td><Badge tone={TONE[s.status]}>{s.status}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty title="No students found" />
            )
          }
        </Load>
      </Card>
      <NewStudent open={open} onClose={() => setOpen(false)} lookups={lookups.data} onDone={state.reload} />
    </div>
  );
}

function NewStudent({ open, onClose, lookups, onDone }) {
  const notify = useToast();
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
          <Button variant="soft" icon={Copy} onClick={() => (navigator.clipboard?.writeText(`${created.email} / ${created.tempPassword}`), notify("Copied."))}>Copy credentials</Button>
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
