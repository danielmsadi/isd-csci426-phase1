import { Link, Navigate, useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";
import Logo from "../../components/Logo";
import { Alert, Badge, Button, Card, Load, Spinner } from "../../components/ui";
import { useAuth } from "../../lib/auth";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { date } from "../../lib/format";

const STATUS = {
  pending: { tone: "warning", label: "Under review", text: "The admissions office is reviewing your application. You will receive an email when a decision is made." },
  accepted: { tone: "success", label: "Accepted", text: "Congratulations! You are now a student. Open your student portal to register for courses." },
  rejected: { tone: "danger", label: "Not accepted", text: "Unfortunately your application was not accepted. Contact the admissions office for advice on other programs." },
};

/** The applicant's own page: the status of their application. */
export default function Application() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  if (user === undefined) return <Spinner label="Checking your session…" />;
  if (!user) return <Navigate to="/login?next=/applicant" replace />;
  if (user.role !== "applicant") return <Navigate to={`/${user.role}`} replace />;

  const signOut = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <div className="applicant-page">
      <header className="applicant-top">
        <Logo />
        <Button variant="ghost" size="sm" icon={LogOut} onClick={signOut}>Sign out</Button>
      </header>
      <main className="container applicant-main">
        <p className="eyebrow">Admissions</p>
        <h1>Hello, {user.firstName}</h1>
        <Status />
      </main>
    </div>
  );
}

function Status() {
  const state = useApi("/applicant/application");
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const openPortal = async () => {
    const { user } = await api.get("/auth/me");
    setUser(user);
    navigate(`/${user.role}`);
  };
  return (
    <Load state={state}>
      {(a) => {
        const s = STATUS[a.status];
        return (
          <div className="stack">
            <Alert tone={s.tone} title={s.label} action={a.status === "accepted" && <Button size="sm" onClick={openPortal}>Open student portal</Button>}>
              {s.text}
            </Alert>
            <Card title="Your application">
              <dl className="facts">
                <div><dt>Program</dt><dd>{a.program_name}</dd></div>
                <div><dt>Degree</dt><dd>{a.degree || "—"}</dd></div>
                <div><dt>School</dt><dd>{a.school}</dd></div>
                <div><dt>Campus</dt><dd>{a.campus}</dd></div>
                <div><dt>Submitted</dt><dd>{date(a.created_at)}</dd></div>
                <div><dt>Status</dt><dd><Badge tone={s.tone}>{s.label}</Badge></dd></div>
                {a.decided_at && <div><dt>Decision date</dt><dd>{date(a.decided_at)}</dd></div>}
                {a.decision_note && <div><dt>Note from admissions</dt><dd>{a.decision_note}</dd></div>}
              </dl>
            </Card>
            <p className="muted small">
              Questions? See <Link to="/admissions">admissions</Link> or <Link to={`/programs/${a.program_id}`}>your program's study plan</Link>.
            </p>
          </div>
        );
      }}
    </Load>
  );
}
