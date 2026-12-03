import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, LockKeyhole } from "lucide-react";
import Logo from "../../components/Logo";
import { Alert, Button, Field } from "../../components/ui";
import { useAuth } from "../../lib/auth";
import { photos } from "../../content/site";

export default function Login() {
  const { user, login } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.get("/auth/setup").then((r) => r.needed && navigate("/setup", { replace: true })).catch(() => {});
  }, [navigate]);

  if (user) return <Navigate to={user.mustChangePassword ? "/change-password" : params.get("next") || `/${user.role}`} replace />;

  const submit = async (e) => {
    e?.preventDefault();
    setBusy(true);
    setError("");
    try {
      const u = await login(form.email, form.password);
      const next = params.get("next");
      if (u.mustChangePassword) navigate("/change-password");
      else navigate(next && next.startsWith(`/${u.role}`) ? next : `/${u.role}`);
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
          <p className="muted small center">New to LIU? <Link to="/apply">Apply online and create your account</Link></p>
        </div>
      </div>
    </div>
  );
}
