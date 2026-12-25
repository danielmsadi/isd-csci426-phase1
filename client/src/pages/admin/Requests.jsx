import { useState } from "react";
import { Check, ClipboardList, X } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { Badge, Button, Card, Disclosure, Empty, Field, Load, Modal, PageHeader, Paged, Tabs, useToast } from "../../components/ui";
import { REQUEST_LABELS, date, requestSummary } from "../../lib/format";

const TONE = { pending: "warning", approved: "success", rejected: "danger" };

export default function Requests() {
  const [status, setStatus] = useState("pending");
  const state = useApi(`/admin/requests?status=${status}`);
  const [deciding, setDeciding] = useState(null);

  return (
    <div className="stack-lg">
      <PageHeader title="Requests" />
      <Tabs value={status} onChange={setStatus} tabs={["pending", "approved", "rejected", "all"].map((v) => ({ value: v, label: v === "pending" ? "To review" : v[0].toUpperCase() + v.slice(1) }))} />
      <Load state={state}>
        {(rows) =>
          rows.length ? (
            <Card padded={false}>
              <Paged key={status} rows={rows} cap={200}>
                {(visible) => (
                  <div className="disclosures disclosures-lg">
                    {visible.map((r) => (
                      <Disclosure
                        key={r.id}
                        title={<><strong>{r.student_name}</strong><span className="muted small">{REQUEST_LABELS[r.type]} · {requestSummary(r)}</span></>}
                        meta={r.status === "pending" ? null : <Badge tone={TONE[r.status]}>{r.status}</Badge>}
                      >
                        <dl className="answers">
                          <div><dt>Reason</dt><dd>{r.reason}</dd></div>
                          <div><dt>Student</dt><dd>{r.student_no} · {r.program_name}</dd></div>
                          {r.decision_note && <div><dt>Your note</dt><dd>{r.decision_note}</dd></div>}
                          <div><dt>Sent</dt><dd>{date(r.created_at)}</dd></div>
                        </dl>
                        {r.status === "pending" && (
                          <div className="row-gap">
                            <Button size="sm" icon={Check} onClick={() => setDeciding({ ...r, decision: "approved" })}>Approve</Button>
                            <Button size="sm" variant="ghost" icon={X} onClick={() => setDeciding({ ...r, decision: "rejected" })}>Reject</Button>
                          </div>
                        )}
                      </Disclosure>
                    ))}
                  </div>
                )}
              </Paged>
            </Card>
          ) : (
            <Empty icon={ClipboardList} title={status === "pending" ? "Nothing to review" : "Nothing here yet"} />
          )
        }
      </Load>
      <Decide request={deciding} onClose={() => setDeciding(null)} onDone={state.reload} />
    </div>
  );
}

function Decide({ request, onClose, onDone }) {
  const notify = useToast();
  const [note, setNote] = useState("");
  const [percent, setPercent] = useState("");
  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.patch(`/admin/requests/${request.id}`, { status: request.decision, note, ...(percent ? { aidPercent: Number(percent) } : {}) });
      notify(`Request ${request.decision}.`);
      setNote("");
      setPercent("");
      onDone();
      onClose();
    } catch (err) {
      notify(err.message, "danger");
    }
  };
  const approve = request?.decision === "approved";
  return (
    <Modal open={Boolean(request)} title={`${approve ? "Approve" : "Reject"} ${REQUEST_LABELS[request?.type] ?? ""}`} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <p>{request?.student_name}: {request && requestSummary(request)}</p>
        {approve && request?.type === "financial_aid" && (
          <Field label="Approved aid (%)" hint={`Requested ${request.details.percent}%. Leave empty to approve as requested.`}>
            <input type="number" min={0} max={100} value={percent} onChange={(e) => setPercent(e.target.value)} />
          </Field>
        )}
        {approve && request?.type === "major_change" && <p className="small muted">The student's program will change to {request.details.programName}.</p>}
        <Field label="Note to the student (optional)"><textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <div className="modal-actions">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant={approve ? "primary" : "danger"}>{approve ? "Approve" : "Reject"}</Button>
        </div>
      </form>
    </Modal>
  );
}
