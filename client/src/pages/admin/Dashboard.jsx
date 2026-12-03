import { Link } from "react-router-dom";
import { ArrowRight, ClipboardList, DollarSign, Layers, Users } from "lucide-react";
import { useApi } from "../../lib/useApi";
import { Alert, Badge, Card, Load, PageHeader, Progress, Stat } from "../../components/ui";
import { REQUEST_LABELS, date, money, requestSummary } from "../../lib/format";

export default function AdminDashboard() {
  const state = useApi("/admin/dashboard");
  return <Load state={state}>{(d) => <View d={d} />}</Load>;
}

function View({ d }) {
  const max = Math.max(...d.bySchool.map((s) => s.students), 1);
  return (
    <div className="stack-lg">
      <PageHeader
        eyebrow={d.semester?.name}
        title="Registrar overview"
        description={d.semester ? `Registration window ${date(d.semester.registration_start)} – ${date(d.semester.registration_end)}` : "No current semester yet."}
      />
      {!d.semester && (
        <Alert tone="info" title="Get the portal ready" action={<Link className="btn btn-sm btn-primary" to="/admin/settings">Open settings</Link>}>
          Create the first semester, add instructors, then open sections and create student accounts.
        </Alert>
      )}
      <div className="stats">
        <Stat icon={Users} label="Active students" value={d.counts.students} tone="brand" />
        <Stat icon={Layers} label="Sections offered" value={d.counts.sections} hint={`${d.counts.registrations} registrations`} tone="purple" />
        <Stat icon={ClipboardList} label="Pending requests" value={d.counts.pendingRequests} hint={`${d.counts.pendingApplications} new applications`} tone="warning" />
        <Stat icon={DollarSign} label="Collected this semester" value={money(d.counts.paymentsThisSemester)} tone="success" />
      </div>
      <div className="grid-2">
        <Card title="Students by school">
          <div className="bars">
            {d.bySchool.map((s) => (
              <div key={s.name} className="bar-row">
                <span>{s.name}</span>
                <div className="bar"><span style={{ width: `${(s.students / max) * 100}%` }} /></div>
                <strong>{s.students}</strong>
              </div>
            ))}
          </div>
        </Card>
        <Card title="Fullest sections" action={<Link to="/admin/sections" className="link-arrow">All sections <ArrowRight size={15} /></Link>}>
          <div className="stack-sm">
            {d.fullest.length === 0 && <p className="muted">No sections this semester yet.</p>}
            {d.fullest.map((s) => (
              <div key={s.id} className="fill-row">
                <div className="row-between">
                  <span><span className="code">{s.course_code}-{s.section_no}</span> <span className="small">{s.name}</span></span>
                  <span className="small muted">{s.enrolled}/{s.capacity}</span>
                </div>
                <Progress value={(s.enrolled / s.capacity) * 100} tone={s.enrolled >= s.capacity ? "danger" : "brand"} />
              </div>
            ))}
          </div>
        </Card>
        <Card title="Pending requests" action={<Link to="/admin/requests" className="link-arrow">Review <ArrowRight size={15} /></Link>} padded={false}>
          <ul className="list">
            {d.recentRequests.length === 0 && <li className="muted">All caught up.</li>}
            {d.recentRequests.map((r) => (
              <li key={r.id}>
                <div className="grow">
                  <strong>{r.student_name}</strong>
                  <p className="muted small">{REQUEST_LABELS[r.type]} · {requestSummary(r)}</p>
                </div>
                <Badge tone="warning">pending</Badge>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Latest payments" action={<Link to="/admin/finance" className="link-arrow">Finance <ArrowRight size={15} /></Link>} padded={false}>
          <ul className="list">
            {d.recentPayments.length === 0 && <li className="muted">No payments recorded yet.</li>}
            {d.recentPayments.map((p) => (
              <li key={p.id}>
                <div className="grow">
                  <strong>{p.student_name}</strong>
                  <p className="muted small">{p.receipt_no} · {p.method} · {date(p.created_at)}</p>
                </div>
                <strong>{money(p.amount)}</strong>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
