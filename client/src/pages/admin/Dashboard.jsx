import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ClipboardList, DollarSign, Megaphone, NotebookPen, Plus, UserPlus, Users } from "lucide-react";
import { useApi } from "../../lib/useApi";
import { Card, Focus, Load, Stat, Tabs } from "../../components/ui";
import Seats from "../../components/Seats";
import { REQUEST_LABELS, date, greeting, money, plural, requestSummary } from "../../lib/format";

export default function AdminDashboard() {
  const state = useApi("/admin/dashboard");
  return <Load state={state}>{(d) => <View d={d} />}</Load>;
}

function View({ d }) {
  const { semester, counts } = d;
  const waiting = [
    counts.pendingRequests > 0 && plural(counts.pendingRequests, "student request"),
    counts.pendingApplications > 0 && plural(counts.pendingApplications, "application"),
  ].filter(Boolean);

  return (
    <div className="stack-lg">
      <div className="welcome">
        <h1>{greeting()}</h1>
        {semester && <p className="muted">{semester.name} · registration {date(semester.registration_start)} – {date(semester.registration_end)}</p>}
      </div>

      {!semester ? (
        <Focus label="Start here" title="Create your first semester" action={<Link className="btn btn-gold" to="/admin/settings">Open settings <ArrowRight size={16} /></Link>}>
          Then add instructors, open sections and create student accounts.
        </Focus>
      ) : (
        <Focus
          label={waiting.length ? "Waiting for you" : "All good"}
          title={waiting.length ? waiting.join(" and ") : "Nothing to review"}
          action={waiting.length > 0 && <>
            {counts.pendingRequests > 0 && <Link className="btn btn-gold" to="/admin/requests"><ClipboardList size={16} /> Review requests</Link>}
            {counts.pendingApplications > 0 && <Link className={`btn ${counts.pendingRequests > 0 ? "btn-glass" : "btn-gold"}`} to="/admin/applications"><UserPlus size={16} /> Review applications</Link>}
          </>}
        >
          {waiting.length ? "Students see your decision right away." : "New requests and applications will show here."}
        </Focus>
      )}

      <div className="stats stats-3">
        <Stat icon={Users} label="Active students" value={counts.students} to="/admin/students" />
        <Stat icon={NotebookPen} label="Course registrations" value={counts.registrations} tone="purple" to="/admin/sections" />
        <Stat icon={DollarSign} label="Collected this semester" value={money(counts.paymentsThisSemester)} tone="success" to="/admin/finance" />
      </div>

      <div className="grid-main">
        <Overview d={d} />
        <Card title="Quick actions" padded={false}>
          <nav className="quick" aria-label="Quick actions">
            <Link to="/admin/students?new=1"><Plus size={18} /> Add a student</Link>
            <Link to="/admin/finance?new=1"><DollarSign size={18} /> Record a payment</Link>
            <Link to="/admin/announcements?new=1"><Megaphone size={18} /> Publish an announcement</Link>
          </nav>
        </Card>
      </div>
    </div>
  );
}

/** One panel, one list at a time. */
function Overview({ d }) {
  const [tab, setTab] = useState("schools");
  const max = Math.max(...d.bySchool.map((s) => s.students), 1);
  return (
    <Card padded={false}>
      <div className="card-tabs">
        <Tabs value={tab} onChange={setTab} tabs={[{ value: "schools", label: "Schools" }, { value: "requests", label: "Requests" }, { value: "sections", label: "Fullest sections" }, { value: "payments", label: "Payments" }]} />
      </div>
      {tab === "schools" && (
        <div className="bars">
          {d.bySchool.map((s) => (
            <div key={s.name} className="bar-row">
              <span>{s.name}</span>
              <div className="bar"><span style={{ width: `${(s.students / max) * 100}%` }} /></div>
              <strong>{s.students}</strong>
            </div>
          ))}
        </div>
      )}
      {tab === "requests" && (
        <ul className="rows">
          {d.recentRequests.length === 0 && <li className="muted">All caught up.</li>}
          {d.recentRequests.map((r) => (
            <li key={r.id}><div className="grow"><strong>{r.student_name}</strong><p className="muted small">{REQUEST_LABELS[r.type]} · {requestSummary(r)}</p></div></li>
          ))}
        </ul>
      )}
      {tab === "sections" && (
        <ul className="rows">
          {d.fullest.length === 0 && <li className="muted">No sections this semester yet.</li>}
          {d.fullest.map((s) => (
            <li key={s.id}>
              <div className="grow"><strong>{s.name}</strong><p className="muted small">{s.course_code}-{s.section_no}</p></div>
              <Seats enrolled={s.enrolled} capacity={s.capacity} />
            </li>
          ))}
        </ul>
      )}
      {tab === "payments" && (
        <ul className="rows">
          {d.recentPayments.length === 0 && <li className="muted">No payments recorded yet.</li>}
          {d.recentPayments.map((p) => (
            <li key={p.id}>
              <div className="grow"><strong>{p.student_name}</strong><p className="muted small">{date(p.created_at)} · {p.method}</p></div>
              <strong>{money(p.amount)}</strong>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
