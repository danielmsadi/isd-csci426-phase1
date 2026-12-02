import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, CalendarDays, CreditCard, GraduationCap, Megaphone, Sparkles, TrendingUp } from "lucide-react";
import { useApi } from "../../lib/useApi";
import { Alert, Badge, Card, Empty, Load, Progress, Stat } from "../../components/ui";
import { date, money, slot } from "../../lib/format";
import { RecommendedRegistration } from "../../components/Planner";

export default function Dashboard() {
  const state = useApi("/student/dashboard");
  return <Load state={state}>{(d) => <View {...d} />}</Load>;
}

function View({ student, semester, summary, schedule, finance, announcements, pendingRequests }) {
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  return (
    <div className="stack-lg">
      <div className="welcome">
        <div>
          <p className="eyebrow">{semester ? `${semester.name} · ` : ""}{student.program_name}</p>
          <h1>{greeting}, {student.first_name}.</h1>
          <p className="muted">Student ID {student.student_no} · {student.campus} campus</p>
        </div>
        {semester && (
          <Link to="/student/registration" className="btn btn-primary">
            Register for {semester.name} <ArrowRight size={16} />
          </Link>
        )}
      </div>

      {finance.hold && (
        <Alert tone="danger" title="Financial hold on your account" action={<Link className="btn btn-sm btn-danger" to="/student/finance">View balance</Link>}>
          You have {money(finance.overdue)} overdue. Registration and grades are blocked until it is settled.
        </Alert>
      )}

      <div className="stats">
        <Stat icon={TrendingUp} label="Cumulative GPA" value={summary.gpa?.toFixed(2) ?? "—"} hint={summary.standing} tone="brand" />
        <Stat icon={GraduationCap} label="Degree progress" value={`${summary.progress}%`} hint={`${summary.earnedCredits} of ${summary.requiredCredits} credits`} tone="success" />
        <Stat icon={BookOpen} label="Registered credits" value={summary.currentCredits} hint={semester ? `${semester.min_credits}–${semester.max_credits} allowed` : "No active semester"} tone="purple" />
        <Stat icon={CreditCard} label="Balance" value={money(finance.balance)} hint={finance.nextInstallment ? `Next due ${date(finance.nextInstallment.dueDate)}` : "Nothing due"} tone={finance.hold ? "danger" : "warning"} />
      </div>

      <RecommendedRegistration />

      <div className="grid-main">
        <div className="stack-lg">
          <Card title={semester ? `My ${semester.name} courses` : "My courses"} action={<Link to="/student/schedule" className="link-arrow">Weekly view <ArrowRight size={15} /></Link>} padded={false}>
            {schedule.length ? (
              <ul className="list">
                {schedule.map((c) => (
                  <li key={c.id}>
                    <span className="code">{c.code}</span>
                    <div className="grow">
                      <strong>{c.name}</strong>
                      <p className="muted small">{slot(c)} · {c.room} · {c.instructor}</p>
                    </div>
                    <Badge>{c.credits} cr</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty icon={CalendarDays} title="No courses registered yet">Open registration or ask the AI advisor what to take.</Empty>
            )}
          </Card>

          <Card title="Degree progress" subtitle={student.degree || student.program_name}>
            <div className="progress-row">
              <Progress value={summary.progress} tone="success" />
              <strong>{summary.progress}%</strong>
            </div>
            <p className="muted small">
              {summary.requiredCredits - summary.earnedCredits > 0
                ? `${summary.requiredCredits - summary.earnedCredits} credits left to graduate.`
                : "All credits completed."}
              {summary.failed.length > 0 && ` Retake needed: ${summary.failed.join(", ")}.`}
            </p>
            <Link to="/student/degree" className="link-arrow">Open degree audit <ArrowRight size={15} /></Link>
          </Card>
        </div>

        <div className="stack-lg">
          <div className="advisor-promo">
            <Sparkles size={22} />
            <h3>Not sure what to take next?</h3>
            <p>Your AI advisor reads your transcript and study plan and builds a clash-free schedule.</p>
            <Link to="/student/advisor" className="btn btn-gold">Ask the advisor <ArrowRight size={16} /></Link>
          </div>

          {semester && <Card title="Important dates">
            <ul className="timeline">
              {[
                ["Registration closes", semester?.registration_end],
                ["Drop with full refund", semester?.drop_deadline],
                ["Classes begin", semester?.start_date],
                ["Installment 1 due", semester?.installment_1],
              ].map(([label, d]) => (
                <li key={label}><span>{label}</span><strong>{date(d)}</strong></li>
              ))}
            </ul>
            {pendingRequests > 0 && <p className="small muted">You have {pendingRequests} pending request{pendingRequests > 1 ? "s" : ""}.</p>}
          </Card>}

          {announcements.length > 0 && <Card title="Announcements" action={<Megaphone size={18} className="muted" />} padded={false}>
            <ul className="list">
              {announcements.map((a) => (
                <li key={a.id} className="announcement">
                  <div>
                    <strong>{a.title}</strong>
                    <p className="muted small">{a.body}</p>
                    <time className="small muted">{date(a.created_at)}</time>
                  </div>
                </li>
              ))}
            </ul>
          </Card>}
        </div>
      </div>
    </div>
  );
}
