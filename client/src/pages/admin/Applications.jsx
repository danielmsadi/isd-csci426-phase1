import { useState } from "react";
import { Check, UserPlus, X } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { Badge, Button, Card, Disclosure, Empty, Field, Load, Modal, PageHeader, Paged, Tabs, useToast } from "../../components/ui";
import { date } from "../../lib/format";

const TONE = { pending: "warning", accepted: "success", rejected: "danger" };

/** Admissions office: reviews online applications and admits students. */
export default function Applications() {
  const [status, setStatus] = useState("pending");
  const state = useApi(`/admin/applications?status=${status}`);
  const [deciding, setDeciding] = useState(null);

  return (
    <div className="stack-lg">
      <PageHeader title="Applications" />
      <Tabs value={status} onChange={setStatus} tabs={["pending", "accepted", "rejected", "all"].map((v) => ({ value: v, label: v === "pending" ? "To review" : v[0].toUpperCase() + v.slice(1) }))} />
      <Load state={state}>
        {(rows) =>
          rows.length ? (
            <Card padded={false}>
              <Paged key={status} rows={rows} cap={200}>
                {(visible) => (
                  <div className="disclosures disclosures-lg">
                    {visible.map((a) => (
                      <Disclosure
                        key={a.id}
                        title={<><strong>{a.first_name} {a.last_name}</strong><span className="muted small">{a.program_name} · {a.campus}</span></>}
                        meta={a.status === "pending" ? null : <Badge tone={TONE[a.status]}>{a.status}</Badge>}
                      >
                        <dl className="answers">
                          <div><dt>Contact</dt><dd>{a.email} · {a.phone}</dd></div>
                          <div><dt>Born</dt><dd>{date(a.date_of_birth)} · {a.gender} · {a.nationality}</dd></div>
                          <div><dt>Previous school</dt><dd>{a.school_name}</dd></div>
                          {a.statement && <div><dt>Statement</dt><dd>{a.statement}</dd></div>}
                          {a.student_no && <div><dt>Student ID</dt><dd>{a.student_no}</dd></div>}
                          {a.decision_note && <div><dt>Your note</dt><dd>{a.decision_note}</dd></div>}
                          <div><dt>Sent</dt><dd>{date(a.created_at)}</dd></div>
                        </dl>
                        {a.status === "pending" && (
                          <div className="row-gap">
                            <Button size="sm" icon={Check} onClick={() => setDeciding({ ...a, decision: "accepted" })}>Accept</Button>
                            <Button size="sm" variant="ghost" icon={X} onClick={() => setDeciding({ ...a, decision: "rejected" })}>Reject</Button>
                          </div>
                        )}
                      </Disclosure>
                    ))}
                  </div>
                )}
              </Paged>
            </Card>
          ) : (
            <Empty icon={UserPlus} title={status === "pending" ? "Nothing to review" : "Nothing here yet"} />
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
