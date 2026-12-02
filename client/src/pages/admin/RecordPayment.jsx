import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { Alert, Button, Field, Modal, useToast } from "../../components/ui";
import { money } from "../../lib/format";

export default function RecordPayment({ open, onClose, student, finance, onDone }) {
  const notify = useToast();
  const due = finance?.statements.filter((s) => s.balance > 0) || [];
  const [form, setForm] = useState({ semesterId: "", amount: "", method: "cash", reference: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open && due[0]) setForm((f) => ({ ...f, semesterId: due[0].semesterId, amount: due[0].overdue || due[0].installments.find((i) => i.balance > 0)?.balance || due[0].balance }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, student?.id]);

  const selected = due.find((s) => s.semesterId === Number(form.semesterId));
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await api.post("/admin/payments", { ...form, studentId: student.id });
      notify(`Payment recorded. Receipt ${res.receipt}.`);
      onDone?.();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} title={`Record payment · ${student?.first_name ?? ""} ${student?.last_name ?? ""}`} onClose={onClose}>
      {due.length === 0 ? (
        <p className="muted">This student has no outstanding balance.</p>
      ) : (
        <form className="stack" onSubmit={submit}>
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="Semester">
            <select value={form.semesterId} onChange={(e) => setForm({ ...form, semesterId: e.target.value })}>
              {due.map((s) => <option key={s.semesterId} value={s.semesterId}>{s.semester} · {money(s.balance)} due</option>)}
            </select>
          </Field>
          <Field label="Amount (USD)" hint={selected ? `Outstanding: ${money(selected.balance)}` : undefined}>
            <input type="number" step="0.01" min="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required />
          </Field>
          <Field label="Method">
            <select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
              <option value="cash">Cash</option><option value="card">Card</option><option value="bank transfer">Bank transfer</option>
            </select>
          </Field>
          <Field label="Reference (optional)"><input value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} /></Field>
          <div className="modal-actions">
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={busy}>Record payment</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
