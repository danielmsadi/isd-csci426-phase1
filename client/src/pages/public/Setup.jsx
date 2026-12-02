import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import Logo from "../../components/Logo";
import { Alert, Button, Field, Spinner } from "../../components/ui";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { photos } from "../../content/site";

/** First-run page: creates the first administrator account. Disabled once one exists. */
export default function Setup() {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const [needed, setNeeded] = useState(null);
  const [form, setForm] = useState({ firstName: "", lastName: "", email: "", password: "", confirm: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get("/auth/setup").then((r) => setNeeded(r.needed)).catch(() => setNeeded(false));
  }, []);

  if (needed === null) return <Spinner />;
  if (!needed) return <Navigate to="/login" replace />;

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    if (form.password !== form.confirm) return setError("The two passwords do not match.");
    setBusy(true);
    setError("");
    try {
      const { user } = await api.post("/auth/setup", form);
      setUser(user);
      navigate("/admin/settings", { replace: true });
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
          <h2>Welcome to your new student portal.</h2>
          <p>The academic catalog is already loaded. Create the registrar account, then add semesters, instructors, sections and students.</p>
        </div>
      </div>
      <div className="auth-panel">
        <div className="auth-form">
          <span className="auth-icon"><ShieldCheck size={22} /></span>
          <h1>Create the administrator account</h1>
          <p className="muted">This page is available only once, before any administrator exists.</p>
          {error && <Alert tone="danger">{error}</Alert>}
          <form onSubmit={submit} className="stack">
            <div className="form-grid">
              <Field label="First name"><input value={form.firstName} onChange={set("firstName")} required /></Field>
              <Field label="Last name"><input value={form.lastName} onChange={set("lastName")} required /></Field>
            </div>
            <Field label="Work email"><input type="email" autoComplete="username" value={form.email} onChange={set("email")} placeholder="registrar@liu.edu.lb" required /></Field>
            <Field label="Password" hint="At least 8 characters with letters and a number.">
              <input type="password" autoComplete="new-password" value={form.password} onChange={set("password")} required />
            </Field>
            <Field label="Confirm password"><input type="password" autoComplete="new-password" value={form.confirm} onChange={set("confirm")} required /></Field>
            <Button type="submit" size="lg" loading={busy} className="btn-block">Create account</Button>
          </form>
        </div>
      </div>
    </div>
  );
}
