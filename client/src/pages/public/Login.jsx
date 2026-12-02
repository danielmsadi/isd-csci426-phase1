import { useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, GraduationCap, LockKeyhole, ShieldCheck, Wallet } from "lucide-react";
import Logo from "../../components/Logo";
import { Alert, Button, Field } from "../../components/ui";
import { useAuth } from "../../lib/auth";
import { photos } from "../../content/site";

const DEMO = [
  { label: "Student", hint: "Karim · Computer Science", email: "student@liu.edu.lb", password: "Student@1234", icon: GraduationCap },
  { label: "Student with hold", hint: "Maya · overdue balance", email: "maya@liu.edu.lb", password: "Student@1234", icon: Wallet },
  { label: "Administrator", hint: "Registrar office", email: "admin@liu.edu.lb", password: "Admin@1234", icon: ShieldCheck },
];

export default function Login() {
  const { user, login } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={params.get("next") || `/${user.role}`} replace />;

  const submit = async (e, creds = form) => {
    e?.preventDefault();
    setBusy(true);
    setError("");
    try {
      const u = await login(creds.email, creds.password);
      const next = params.get("next");
      navigate(next && next.startsWith(`/${u.role}`) ? next : `/${u.role}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <div className="auth-visual" style={{ "--img": `url(${photos.campus})` }}>
        <Logo light />
        <div>
          <h2>Everything for your studies, in one place.</h2>
          <p>Register for courses, follow your grades and degree progress, pay tuition and plan with your AI advisor.</p>
        </div>
      </div>
      <div className="auth-panel">
        <Link to="/" className="back-link"><ArrowLeft size={16} /> Back to website</Link>
        <div className="auth-form">
          <span className="auth-icon"><LockKeyhole size={22} /></span>
          <h1>Sign in</h1>
          <p className="muted">Use your university email and password.</p>
          {error && <Alert tone="danger">{error}</Alert>}
          <form onSubmit={submit} className="stack">
            <Field label="University email">
              <input type="email" autoComplete="username" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="name@liu.edu.lb" />
            </Field>
            <Field label="Password">
              <input type="password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </Field>
            <Button type="submit" size="lg" loading={busy} className="btn-block">Sign in</Button>
          </form>
          <div className="demo-box">
            <p className="small muted">Demo accounts (one click)</p>
            {DEMO.map((d) => (
              <button key={d.email} className="demo-account" onClick={() => submit(null, d)} disabled={busy}>
                <d.icon size={18} />
                <span>
                  <strong>{d.label}</strong>
                  <small>{d.hint}</small>
                </span>
                <code>{d.email}</code>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
