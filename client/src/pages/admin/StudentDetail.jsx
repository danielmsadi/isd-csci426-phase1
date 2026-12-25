import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, GraduationCap, KeyRound, TrendingUp, Wallet } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { Avatar, Badge, Button, Card, Empty, Field, Load, Modal, Stat, Tabs, useToast } from "../../components/ui";
import { REQUEST_LABELS, money, plural, requestSummary } from "../../lib/format";
import CourseList from "../../components/CourseList";
import { FinanceView } from "../student/Finance";
import RecordPayment from "./RecordPayment";

export default function StudentDetail() {
  const { id } = useParams();
  const state = useApi(`/admin/students/${id}`);
  return <Load state={state}>{(d) => <View d={d} reload={state.reload} />}</Load>;
}

function View({ d, reload }) {
  const { student: s, summary, finance } = d;
  const notify = useToast();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "overview";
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
      <Link to="/admin/students" className="back-link"><ArrowLeft size={16} /> All students</Link>
      <div className="toolbar">
        <div className="profile-head">
          <Avatar name={`${s.first_name} ${s.last_name}`} size={64} />
          <div>
            <h1>{s.first_name} {s.last_name} {s.status !== "active" && <Badge tone={s.status === "suspended" ? "danger" : "info"}>{s.status}</Badge>}</h1>
            <p className="muted">{s.student_no} · {s.program_name}</p>
          </div>
        </div>
        <Button onClick={() => setPaying(true)} disabled={finance.balance <= 0}>Record payment</Button>
      </div>
      <Tabs
        value={tab}
        onChange={(t) => setParams({ tab: t }, { replace: true })}
        tabs={[
          { value: "overview", label: "Overview" },
          { value: "payments", label: "Payments" },
          { value: "requests", label: "Requests", count: d.requests.length || undefined },
          { value: "account", label: "Account" },
        ]}
      />
      {tab === "overview" && (
        <>
          <div className="stats stats-3">
            <Stat icon={TrendingUp} label="GPA" value={summary.gpa?.toFixed(2) ?? "—"} hint={summary.standing} />
            <Stat icon={GraduationCap} label="Degree" value={`${summary.progress}%`} hint={`${summary.earnedCredits} of ${summary.requiredCredits} credits`} tone="success" />
            <Stat icon={Wallet} label="Balance" value={money(finance.balance)} hint={finance.hold ? "Financial hold" : "No hold"} tone={finance.hold ? "danger" : "warning"} />
          </div>
          <Card title="Courses this semester" action={<span className="muted small">{plural(summary.currentCredits, "credit")}</span>} padded={false}>
            {summary.current.length ? <CourseList courses={summary.current} /> : <Empty title="No registered courses" />}
          </Card>
        </>
      )}
      {tab === "payments" && <FinanceView d={finance} admin />}
      {tab === "requests" && (d.requests.length ? (
        <Card padded={false}>
          <ul className="rows">
            {d.requests.map((r) => (
              <li key={r.id}><div className="grow"><strong>{REQUEST_LABELS[r.type]}</strong><p className="muted small">{requestSummary(r)}</p></div><Badge tone={r.status === "approved" ? "success" : r.status === "rejected" ? "danger" : "warning"}>{r.status}</Badge></li>
            ))}
          </ul>
        </Card>
      ) : <Empty title="No requests" />)}
      {tab === "account" && (
        <div className="grid-2">
          <Card title="Permissions">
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
          <Card title="Sign-in">
            <dl className="fact-list">
              <div><dt>Email</dt><dd>{s.email}</dd></div>
              <div><dt>Campus</dt><dd>{s.campus}</dd></div>
            </dl>
            <div><Button variant="ghost" icon={KeyRound} onClick={reset}>Reset password</Button></div>
          </Card>
        </div>
      )}
      <RecordPayment open={paying} onClose={() => setPaying(false)} student={s} finance={finance} onDone={reload} />
      <Modal open={Boolean(temp)} title="Temporary password" onClose={() => setTemp(null)}>
        <p>Give this password to the student: <code className="code">{temp}</code></p>
      </Modal>
    </div>
  );
}
