import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, KeyRound } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { Avatar, Badge, Button, Card, Field, Load, Modal, PageHeader, Stat, useToast } from "../../components/ui";
import { REQUEST_LABELS, money, requestSummary, slot } from "../../lib/format";
import { FinanceView } from "../student/Finance";
import { BookOpen, GraduationCap, TrendingUp, Wallet } from "lucide-react";
import RecordPayment from "./RecordPayment";

export default function StudentDetail() {
  const { id } = useParams();
  const state = useApi(`/admin/students/${id}`);
  return <Load state={state}>{(d) => <View d={d} reload={state.reload} />}</Load>;
}

function View({ d, reload }) {
  const { student: s, summary, finance } = d;
  const notify = useToast();
  const [paying, setPaying] = useState(false);
  const [temp, setTemp] = useState(null);

  const update = async (patch, message) => {
    try {
      await api.patch(`/admin/students/${s.id}`, patch);
      notify(message);
      reload();
    } catch (err) {
      notify(err.message, "danger");
    }
  };
  const reset = async () => setTemp((await api.post(`/admin/students/${s.id}/reset-password`)).tempPassword);

  return (
    <div className="stack-lg">
      <Link to="/admin/students" className="back-link"><ArrowLeft size={16} /> Students</Link>
      <PageHeader
        title={<span className="row-gap"><Avatar name={`${s.first_name} ${s.last_name}`} size={44} /> {s.first_name} {s.last_name}</span>}
        description={`${s.student_no} · ${s.email} · ${s.program_name} · ${s.campus}`}
        actions={<>
          <Button variant="ghost" icon={KeyRound} onClick={reset}>Reset password</Button>
          <Button onClick={() => setPaying(true)} disabled={finance.balance <= 0}>Record payment</Button>
        </>}
      />
      <div className="stats">
        <Stat icon={TrendingUp} label="GPA" value={summary.gpa?.toFixed(2) ?? "—"} hint={summary.standing} />
        <Stat icon={GraduationCap} label="Progress" value={`${summary.progress}%`} hint={`${summary.earnedCredits}/${summary.requiredCredits} credits`} tone="success" />
        <Stat icon={BookOpen} label="Registered now" value={`${summary.currentCredits} cr`} tone="purple" />
        <Stat icon={Wallet} label="Balance" value={money(finance.balance)} hint={finance.hold ? "Financial hold" : "No hold"} tone={finance.hold ? "danger" : "warning"} />
      </div>
      <div className="grid-2">
        <Card title="Account controls">
          <div className="stack">
            <Field label="Status">
              <select value={s.status} onChange={(e) => update({ status: e.target.value }, "Status updated.")}>
                <option value="active">Active</option><option value="suspended">Suspended</option><option value="graduated">Graduated</option>
              </select>
            </Field>
            <Field label="Financial aid (%)">
              <input type="number" min={0} max={100} defaultValue={s.aid_percent} onBlur={(e) => Number(e.target.value) !== s.aid_percent && update({ aidPercent: Number(e.target.value) }, "Aid updated.")} />
            </Field>
            <label className="switch">
              <input type="checkbox" checked={Boolean(s.registration_override)} onChange={(e) => update({ registrationOverride: e.target.checked }, "Registration override updated.")} />
              <span>Allow registration despite a financial hold</span>
            </label>
          </div>
        </Card>
        <Card title="Current registration" padded={false}>
          <ul className="list">
            {summary.current.length === 0 && <li className="muted">No registered courses.</li>}
            {summary.current.map((c) => (
              <li key={c.id}><span className="code">{c.code}</span><div className="grow"><strong className="small">{c.name}</strong><p className="muted small">{slot(c)}</p></div><Badge>{c.credits} cr</Badge></li>
            ))}
          </ul>
        </Card>
      </div>
      {d.requests.length > 0 && (
        <Card title="Requests" padded={false}>
          <ul className="list">
            {d.requests.map((r) => (
              <li key={r.id}><div className="grow"><strong>{REQUEST_LABELS[r.type]}</strong><p className="muted small">{requestSummary(r)}</p></div><Badge tone={r.status === "approved" ? "success" : r.status === "rejected" ? "danger" : "warning"}>{r.status}</Badge></li>
            ))}
          </ul>
        </Card>
      )}
      <h2 className="section-title">Finance</h2>
      <FinanceView d={finance} admin />
      <RecordPayment open={paying} onClose={() => setPaying(false)} student={s} finance={finance} onDone={reload} />
      <Modal open={Boolean(temp)} title="Temporary password" onClose={() => setTemp(null)}>
        <p>Give this password to the student: <code className="code">{temp}</code></p>
      </Modal>
    </div>
  );
}
