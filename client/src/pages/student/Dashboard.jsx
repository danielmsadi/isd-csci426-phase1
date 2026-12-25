import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, CalendarDays, CreditCard, Sparkles, TrendingUp } from "lucide-react";
import { useApi } from "../../lib/useApi";
import { Card, Disclosure, Empty, Focus, Load, Ring, Stat } from "../../components/ui";
import CourseList from "../../components/CourseList";
import { date, greeting, money, plural, shortDate, today } from "../../lib/format";

export default function Dashboard() {
  const state = useApi("/student/dashboard");
  return <Load state={state}>{(d) => <View {...d} />}</Load>;
}

/** Picks the one thing the student should do now. */
function nextStep({ semester, summary, finance }) {
  const registrationOpen = semester && today() >= semester.registration_start && today() <= semester.registration_end;
  if (finance.hold) {
    return {
      tone: "danger", label: "Needs your attention", title: `${money(finance.overdue)} is overdue`,
      text: "Registration and grades are blocked until you pay it.", to: "/student/finance", action: "See my balance",
    };
  }
  if (registrationOpen && summary.currentCredits < semester.min_credits) {
    return {
      label: "Your next step", title: summary.currentCredits ? "Finish your registration" : `Register for ${semester.name}`,
      text: `You have ${summary.currentCredits} of at least ${semester.min_credits} credits. Registration closes ${date(semester.registration_end)}.`,
      to: "/student/registration", action: "Choose courses",
    };
  }
  if (finance.nextInstallment) {
    return {
      label: "Coming up", title: `${money(finance.nextInstallment.balance)} due ${shortDate(finance.nextInstallment.dueDate)}`,
      text: "This is your next tuition installment.", to: "/student/finance", action: "See my payments",
    };
  }
  return { label: "All good", title: "You're all set", text: "Nothing needs your attention today.", to: "/student/degree", action: "See my degree" };
}

function View({ student, semester, summary, schedule, finance, announcements, pendingRequests }) {
  const step = nextStep({ semester, summary, finance });
  const dates = semester
    ? [
        ["Registration closes", semester.registration_end],
        ["Classes begin", semester.start_date],
        ["Last day to drop with a refund", semester.drop_deadline],
        ...(finance.nextInstallment ? [["Next payment", finance.nextInstallment.dueDate]] : []),
      ].filter(([, d]) => d >= today()).sort((a, b) => a[1].localeCompare(b[1]))
    : [];

  return (
    <div className="stack-lg">
      <div className="welcome">
        <h1>{greeting()}, {student.first_name}</h1>
        <p className="muted">{[student.program_name, semester?.name].filter(Boolean).join(" · ")}</p>
      </div>

      <Focus
        tone={step.tone}
        label={step.label}
        title={step.title}
        action={<>
          <Link to={step.to} className="btn btn-gold">{step.action} <ArrowRight size={16} /></Link>
          <Link to="/student/advisor" className="btn btn-glass"><Sparkles size={16} /> Ask the advisor</Link>
        </>}
        aside={
          <Link to="/student/degree" className="focus-aside" aria-label="Open my degree">
            <Ring value={summary.progress} label="of degree" />
          </Link>
        }
      >
        {step.text}
      </Focus>

      <div className="stats stats-3">
        <Stat icon={TrendingUp} label="GPA" value={summary.gpa?.toFixed(2) ?? "—"} to="/student/grades" />
        <Stat icon={BookOpen} label="This semester" value={plural(summary.currentCredits, "credit")} tone="success" to="/student/schedule" />
        <Stat icon={CreditCard} label="Balance" value={money(finance.balance)} tone={finance.hold ? "danger" : "warning"} to="/student/finance" />
      </div>

      <div className="grid-main">
        <Card title="My courses" action={schedule.length > 0 && <Link to="/student/schedule" className="link-arrow">Schedule <ArrowRight size={15} /></Link>} padded={false}>
          {schedule.length ? <CourseList courses={schedule} /> : <Empty icon={CalendarDays} title="No courses yet">Your courses appear here after you register.</Empty>}
        </Card>

        <div className="stack-lg">
          {dates.length > 0 && (
            <Card title="Coming up">
              <ul className="dates">
                {dates.slice(0, 3).map(([label, d]) => (
                  <li key={label}><time dateTime={d}><strong>{date(d, { day: "numeric" })}</strong>{date(d, { month: "short" })}</time><span>{label}</span></li>
                ))}
              </ul>
            </Card>
          )}
          {announcements.length > 0 && (
            <Card title="News" padded={false}>
              <div className="disclosures">
                {announcements.slice(0, 3).map((a) => (
                  <Disclosure key={a.id} title={a.title}>
                    <p className="muted">{a.body}</p>
                    <time className="small muted">{date(a.created_at)}</time>
                  </Disclosure>
                ))}
              </div>
            </Card>
          )}
          {pendingRequests > 0 && <Link to="/student/requests" className="link-arrow">{plural(pendingRequests, "request")} under review <ArrowRight size={15} /></Link>}
        </div>
      </div>
    </div>
  );
}
