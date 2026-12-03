import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, UserPlus } from "lucide-react";
import Logo from "../../components/Logo";
import { Alert, Button, Field } from "../../components/ui";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { photos } from "../../content/site";

const EMPTY = {
  firstName: "", lastName: "", email: "", password: "", confirm: "", phone: "",
  programId: "", campus: "", dateOfBirth: "", gender: "", nationality: "Lebanese",
  address: "", schoolName: "", statement: "",
};

/** Sign-up: a new applicant creates an account and applies to a program in one step. */
export default function Apply() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ ...EMPTY, programId: params.get("program") || "" });
  const [options, setOptions] = useState({ programs: [], campuses: [] });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([api.get("/public/programs"), api.get("/public/campuses")])
      .then(([programs, campuses]) => setOptions({ programs, campuses }))
      .catch((err) => setError(err.message));
  }, []);

  const byLevel = useMemo(() => {
    const groups = {};
    for (const p of options.programs) (groups[p.level] ||= []).push(p);
    return Object.entries(groups);
  }, [options.programs]);

  if (user) return <Navigate to={`/${user.role}`} replace />;

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setErrors({});
    if (form.password !== form.confirm) {
      setErrors({ confirm: "The two passwords do not match." });
      return;
    }
    setBusy(true);
    try {
      const { user: created } = await api.post("/auth/signup", form);
      setUser(created);
      navigate("/applicant", { replace: true });
    } catch (err) {
      setError(err.message);
      if (err.details) setErrors(Object.fromEntries(err.details.map((d) => [d.field, d.message])));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <div className="auth-visual" style={{ "--img": `url(${photos.campus})` }}>
        <Logo light />
        <div>
          <h2>Start your application today.</h2>
          <p>Create your account, choose a program and campus, and follow the admissions decision online. Accepted applicants sign in with the same email to register for courses.</p>
        </div>
      </div>
      <div className="auth-panel">
        <Link to="/admissions" className="back-link"><ArrowLeft size={16} /> Back to admissions</Link>
        <div className="auth-form auth-form-wide">
          <span className="auth-icon"><UserPlus size={22} /></span>
          <h1>Apply online</h1>
          <p className="muted">
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
          {error && <Alert tone="danger">{error}</Alert>}
          <form onSubmit={submit} className="stack" noValidate>
            <h3 className="form-section">Your account</h3>
            <div className="form-grid">
              <Field label="First name" error={errors.firstName}><input value={form.firstName} onChange={set("firstName")} autoComplete="given-name" required /></Field>
              <Field label="Last name" error={errors.lastName}><input value={form.lastName} onChange={set("lastName")} autoComplete="family-name" required /></Field>
            </div>
            <Field label="Email" error={errors.email}><input type="email" value={form.email} onChange={set("email")} autoComplete="email" placeholder="you@example.com" required /></Field>
            <div className="form-grid">
              <Field label="Password" hint="At least 8 characters with letters and a number." error={errors.password}>
                <input type="password" value={form.password} onChange={set("password")} autoComplete="new-password" required />
              </Field>
              <Field label="Confirm password" error={errors.confirm}>
                <input type="password" value={form.confirm} onChange={set("confirm")} autoComplete="new-password" required />
              </Field>
            </div>

            <h3 className="form-section">Program</h3>
            <Field label="Program" error={errors.programId}>
              <select value={form.programId} onChange={set("programId")} required>
                <option value="">Choose a program…</option>
                {byLevel.map(([level, list]) => (
                  <optgroup key={level} label={level}>
                    {list.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.school_name})</option>)}
                  </optgroup>
                ))}
              </select>
            </Field>
            <div className="form-grid">
              <Field label="Campus" error={errors.campus}>
                <select value={form.campus} onChange={set("campus")} required>
                  <option value="">Choose…</option>
                  {options.campuses.map((c) => <option key={c}>{c}</option>)}
                </select>
              </Field>
              <Field label="Previous school" error={errors.schoolName}><input value={form.schoolName} onChange={set("schoolName")} required /></Field>
            </div>

            <h3 className="form-section">Personal details</h3>
            <div className="form-grid">
              <Field label="Date of birth" error={errors.dateOfBirth}><input type="date" value={form.dateOfBirth} onChange={set("dateOfBirth")} required /></Field>
              <Field label="Gender" error={errors.gender}>
                <select value={form.gender} onChange={set("gender")} required>
                  <option value="">Choose…</option>
                  <option>Female</option>
                  <option>Male</option>
                </select>
              </Field>
              <Field label="Phone" error={errors.phone}><input type="tel" value={form.phone} onChange={set("phone")} autoComplete="tel" placeholder="+961 70 123456" required /></Field>
              <Field label="Nationality" error={errors.nationality}><input value={form.nationality} onChange={set("nationality")} required /></Field>
            </div>
            <Field label="Address (optional)" error={errors.address}><input value={form.address} onChange={set("address")} autoComplete="street-address" /></Field>
            <Field label="Why this program? (optional)" error={errors.statement}>
              <textarea rows={3} value={form.statement} onChange={set("statement")} maxLength={1000} />
            </Field>
            <Button type="submit" size="lg" loading={busy} className="btn-block">Create account and apply</Button>
          </form>
        </div>
      </div>
    </div>
  );
}
