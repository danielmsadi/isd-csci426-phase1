import { useState } from "react";
import { Check, ClipboardList, X } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { Badge, Button, Card, Empty, Field, Load, Modal, PageHeader, Tabs, useToast } from "../../components/ui";
import { REQUEST_LABELS, date, requestSummary } from "../../lib/format";

const TONE = { pending: "warning", approved: "success", rejected: "danger" };

export default function Requests() {
  const [status, setStatus] = useState("pending");
  const state = useApi(`/admin/requests?status=${status}`);
  const [deciding, setDeciding] = useState(null);

  return (
    <div className="stack-lg">
      <PageHeader title="Student requests" description="Approve or reject changes of major, course overrides and financial aid." />
      <Tabs value={status} onChange={setStatus} tabs={["pending", "approved", "rejected", "all"].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }))} />
      <Load state={state}>
        {(rows) =>
          rows.length ? (
            <div className="stack">
              {rows.map((r) => (
                <Card key={r.id}>
                  <div className="request">
                    <div className="grow">
                      <div className="row-gap">
                        <strong>{r.student_name}</strong>
                        <span className="muted small">{r.student_no} · {r.program_name}</span>
                      </div>
                      <p className="row-gap"><Badge tone="info">{REQUEST_LABELS[r.type]}</Badge> {requestSummary(r)}</p>
                      <p className="muted small">“{r.reason}”</p>
                      {r.decision_note && <p className="small"><strong>Note:</strong> {r.decision_note}</p>}
                    </div>
                    <div className="request-side">
                      <time className="muted small">{date(r.created_at)}</time>
                      {r.status === "pending" ? (
                        <div className="row-gap">
                          <Button size="sm" variant="ghost" icon={X} onClick={() => setDeciding({ ...r, decision: "rejected" })}>Reject</Button>
                          <Button size="sm" icon={Check} onClick={() => setDeciding({ ...r, decision: "approved" })}>Approve</Button>
                        </div>
                      ) : (
                        <Badge tone={TONE[r.status]}>{r.status}</Badge>
                      )}
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <Empty icon={ClipboardList} title="Nothing here">No {status === "all" ? "" : status} requests.</Empty>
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
