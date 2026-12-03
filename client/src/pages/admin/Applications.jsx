import { useState } from "react";
import { Check, UserPlus, X } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { Badge, Button, Card, Empty, Field, Load, Modal, PageHeader, Tabs, useToast } from "../../components/ui";
import { date } from "../../lib/format";

const TONE = { pending: "warning", accepted: "success", rejected: "danger" };

/** Admissions office: reviews online applications and admits students. */
export default function Applications() {
  const [status, setStatus] = useState("pending");
  const state = useApi(`/admin/applications?status=${status}`);
  const [deciding, setDeciding] = useState(null);

  return (
    <div className="stack-lg">
      <PageHeader title="Applications" description="People who signed up online. Accepting an application creates the student record and a student ID." />
      <Tabs value={status} onChange={setStatus} tabs={["pending", "accepted", "rejected", "all"].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }))} />
      <Load state={state}>
        {(rows) =>
          rows.length ? (
            <div className="stack">
              {rows.map((a) => (
                <Card key={a.id}>
                  <div className="request">
                    <div className="grow">
                      <div className="row-gap">
                        <strong>{a.first_name} {a.last_name}</strong>
                        <span className="muted small">{a.email} · {a.phone}</span>
                      </div>
                      <p className="row-gap"><Badge tone="info">{a.program_name}</Badge> {a.campus} campus</p>
                      <p className="muted small">
                        Born {date(a.date_of_birth)} · {a.gender} · {a.nationality} · Previous school: {a.school_name}
                      </p>
                      {a.statement && <p className="muted small">“{a.statement}”</p>}
                      {a.student_no && <p className="small"><strong>Student ID:</strong> {a.student_no}</p>}
                      {a.decision_note && <p className="small"><strong>Note:</strong> {a.decision_note}</p>}
                    </div>
                    <div className="request-side">
                      <time className="muted small">{date(a.created_at)}</time>
                      {a.status === "pending" ? (
                        <div className="row-gap">
                          <Button size="sm" variant="ghost" icon={X} onClick={() => setDeciding({ ...a, decision: "rejected" })}>Reject</Button>
                          <Button size="sm" icon={Check} onClick={() => setDeciding({ ...a, decision: "accepted" })}>Accept</Button>
                        </div>
                      ) : (
                        <Badge tone={TONE[a.status]}>{a.status}</Badge>
                      )}
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <Empty icon={UserPlus} title="Nothing here">No {status === "all" ? "" : status} applications.</Empty>
          )
        }
      </Load>
      <Decide application={deciding} onClose={() => setDeciding(null)} onDone={state.reload} />
    </div>
  );
}

function Decide({ application, onClose, onDone }) {
  const notify = useToast();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const accept = application?.decision === "accepted";
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const result = await api.patch(`/admin/applications/${application.id}`, { status: application.decision, note });
      notify(accept ? `Admitted. Student ID ${result.student_no}.` : "Application rejected.");
      setNote("");
      onDone();
      onClose();
    } catch (err) {
      notify(err.message, "danger");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={Boolean(application)} title={`${accept ? "Accept" : "Reject"} application`} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <p>
          {application?.first_name} {application?.last_name}: {application?.program_name}
        </p>
        {accept && <p className="small muted">A student record and ID are created. The applicant keeps the same email and password and is notified by email.</p>}
        <Field label="Note to the applicant (optional)"><textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <div className="modal-actions">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy} variant={accept ? "primary" : "danger"}>{accept ? "Accept" : "Reject"}</Button>
        </div>
      </form>
    </Modal>
  );
}
