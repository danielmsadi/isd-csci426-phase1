import { useState } from "react";
import { ClipboardList, Plus } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { Badge, Button, Card, Disclosure, Empty, Field, Load, Modal, PageHeader, useToast } from "../../components/ui";
import { REQUEST_LABELS, date, requestSummary } from "../../lib/format";

const TONE = { pending: "warning", approved: "success", rejected: "danger" };

export default function Requests() {
  const state = useApi("/student/requests");
  const programs = useApi("/public/programs");
  const [open, setOpen] = useState(false);
  return (
    <div className="stack-lg">
      <PageHeader
        title="Requests"
        actions={<Button icon={Plus} onClick={() => setOpen(true)}>New request</Button>}
      />
      <Load state={state}>
        {(rows) =>
          rows.length ? (
            <Card padded={false}>
              <div className="disclosures disclosures-lg">
                {rows.map((r) => (
                  <Disclosure
                    key={r.id}
                    title={<><strong>{REQUEST_LABELS[r.type]}</strong><span className="muted small">{requestSummary(r)}</span></>}
                    meta={<Badge tone={TONE[r.status]}>{r.status}</Badge>}
                  >
                    <dl className="answers">
                      <div><dt>Sent</dt><dd>{date(r.created_at)}</dd></div>
                      <div><dt>Your reason</dt><dd>{r.reason}</dd></div>
                      {r.decision_note && <div><dt>Registrar's answer</dt><dd>{r.decision_note}</dd></div>}
                    </dl>
                  </Disclosure>
                ))}
              </div>
            </Card>
          ) : (
            <Empty icon={ClipboardList} title="No requests yet">Ask here for a change of major, a course override or financial aid.</Empty>
          )
        }
      </Load>
      <NewRequest open={open} onClose={() => setOpen(false)} programs={programs.data || []} onDone={state.reload} />
    </div>
  );
}

function NewRequest({ open, onClose, programs, onDone }) {
  const notify = useToast();
  const [form, setForm] = useState({ type: "course_override", courseCode: "", programId: "", percent: 20, reason: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.post("/student/requests", form);
      notify("Request submitted. You will see the decision here.");
      onDone();
      onClose();
      setForm({ ...form, reason: "" });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} title="New request" onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <Field label="Request type">
          <select value={form.type} onChange={set("type")}>
            {Object.entries(REQUEST_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        {form.type === "course_override" && (
          <Field label="Course code" hint="Use this when a prerequisite or program rule blocks a course you need.">
            <input value={form.courseCode} onChange={set("courseCode")} placeholder="e.g. CSCI390" required />
          </Field>
        )}
        {form.type === "major_change" && (
          <Field label="New program" hint="Approved changes apply from the next semester.">
            <select value={form.programId} onChange={set("programId")} required>
              <option value="">Choose a program…</option>
              {programs.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.level}</option>)}
            </select>
          </Field>
        )}
        {form.type === "financial_aid" && (
          <Field label="Requested aid (%)">
            <input type="number" min={5} max={100} step={5} value={form.percent} onChange={set("percent")} required />
          </Field>
        )}
        <Field label="Reason" error={error}>
          <textarea rows={4} value={form.reason} onChange={set("reason")} placeholder="Explain your situation…" required />
        </Field>
        <div className="modal-actions">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>Submit request</Button>
        </div>
      </form>
    </Modal>
  );
}
