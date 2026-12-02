import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { Alert, Badge, Button, Card, Field, Load, PageHeader, useToast } from "../../components/ui";

const FIELDS = [
  ["registration_start", "Registration opens", "date"], ["registration_end", "Registration closes", "date"],
  ["drop_deadline", "Drop & full refund deadline", "date"], ["min_credits", "Minimum credits", "number"],
  ["max_credits", "Maximum credits", "number"], ["installment_1", "Installment 1 due", "date"],
  ["installment_2", "Installment 2 due", "date"], ["installment_3", "Installment 3 due", "date"], ["installment_4", "Installment 4 due", "date"],
];

export default function Settings() {
  const state = useApi("/admin/semesters");
  return <Load state={state}>{(rows) => <Form semester={rows.find((s) => s.is_current) || rows[0]} />}</Load>;
}

function Form({ semester }) {
  const notify = useToast();
  const [form, setForm] = useState(semester);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setForm(semester);
  }, [semester]);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      setForm(await api.put(`/admin/semesters/${semester.id}`, form));
      notify("Semester settings saved.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack-lg">
      <PageHeader title="Semester settings" description="Dates and credit rules used by registration and billing." />
      <Card title={<span className="row-gap">{semester.name} <Badge tone="success">current</Badge></span>}>
        <form className="form-grid" onSubmit={submit}>
          {error && <Alert tone="danger">{error}</Alert>}
          {FIELDS.map(([key, label, type]) => (
            <Field key={key} label={label}>
              <input type={type} value={form[key] ?? ""} onChange={(e) => setForm({ ...form, [key]: e.target.value })} required />
            </Field>
          ))}
          <div className="modal-actions span-2">
            <Button type="submit" loading={busy}>Save settings</Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
