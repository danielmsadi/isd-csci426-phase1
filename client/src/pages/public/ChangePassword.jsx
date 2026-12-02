import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { KeyRound } from "lucide-react";
import Logo from "../../components/Logo";
import { Alert, Button, Field, Spinner } from "../../components/ui";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { photos } from "../../content/site";

/** Shown after signing in with a temporary password, and available to staff at any time. */
export default function ChangePassword() {
  const { user, setUser, logout } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ current: "", next: "", confirm: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (user === undefined) return <Spinner />;
  if (!user) return <Navigate to="/login" replace />;

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    if (form.next !== form.confirm) return setError("The two new passwords do not match.");
    setBusy(true);
    setError("");
    try {
      const { user: updated } = await api.post("/auth/password", { current: form.current, next: form.next });
      setUser(updated);
      navigate(`/${updated.role}`, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const signOut = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <div className="auth">
      <div className="auth-visual" style={{ "--img": `url(${photos.campus})` }}>
        <Logo light />
        <div>
          <h2>Keep your account safe.</h2>
          <p>Choose a password only you know. It replaces the temporary one you received from the university.</p>
        </div>
      </div>
      <div className="auth-panel">
        <div className="auth-form">
          <span className="auth-icon"><KeyRound size={22} /></span>
          <h1>{user.mustChangePassword ? "Choose your password" : "Change password"}</h1>
          <p className="muted">
            {user.mustChangePassword
              ? "You signed in with a temporary password. Set your own to continue."
              : "Signing in with the new password will be required on your other devices."}
          </p>
          {error && <Alert tone="danger">{error}</Alert>}
          <form onSubmit={submit} className="stack">
            <Field label={user.mustChangePassword ? "Temporary password" : "Current password"}>
              <input type="password" autoComplete="current-password" value={form.current} onChange={set("current")} required />
            </Field>
            <Field label="New password" hint="At least 8 characters with letters and a number.">
              <input type="password" autoComplete="new-password" value={form.next} onChange={set("next")} required />
            </Field>
            <Field label="Confirm new password">
              <input type="password" autoComplete="new-password" value={form.confirm} onChange={set("confirm")} required />
            </Field>
            <Button type="submit" size="lg" loading={busy} className="btn-block">Save password</Button>
          </form>
          {user.mustChangePassword ? (
            <button className="link-button" onClick={signOut}>Sign out</button>
          ) : (
            <button className="link-button" onClick={() => navigate(-1)}>Cancel</button>
          )}
        </div>
      </div>
    </div>
  );
}
