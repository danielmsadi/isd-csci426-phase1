import { useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { Button, Card, Empty, Field, Load, Modal, PageHeader } from "../../components/ui";
import { date, money } from "../../lib/format";
import RecordPayment from "./RecordPayment";

export default function Finance() {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [picking, setPicking] = useState(false);
  const [target, setTarget] = useState(null);
  useEffect(() => {
    const t = setTimeout(() => setQuery(q), 250);
    return () => clearTimeout(t);
  }, [q]);
  const state = useApi(`/admin/payments?q=${encodeURIComponent(query)}`);

  const choose = async (student) => {
    const detail = await api.get(`/admin/students/${student.id}`);
    setPicking(false);
    setTarget(detail);
  };

  return (
    <div className="stack-lg">
      <PageHeader title="Finance" description="Payments recorded at the cashier. Balances and penalties are calculated automatically." actions={<Button icon={Plus} onClick={() => setPicking(true)}>Record payment</Button>} />
      <div className="search">
        <Search size={16} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Student, ID or receipt" aria-label="Search payments" />
      </div>
      <Card padded={false}>
        <Load state={state}>
          {(rows) =>
            rows.length ? (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Receipt</th><th>Student</th><th>Semester</th><th>Method</th><th>Date</th><th className="right">Amount</th></tr></thead>
                  <tbody>
                    {rows.map((p) => (
                      <tr key={p.id}>
                        <td className="code">{p.receipt_no}</td>
                        <td>{p.student_name} <span className="muted small">{p.student_no}</span></td>
                        <td>{p.semester}</td>
                        <td>{p.method}</td>
                        <td>{date(p.created_at)}</td>
                        <td className="right"><strong>{money(p.amount)}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty title="No payments found" />
            )
          }
        </Load>
      </Card>
      <PickStudent open={picking} onClose={() => setPicking(false)} onPick={choose} />
      <RecordPayment open={Boolean(target)} onClose={() => setTarget(null)} student={target?.student} finance={target?.finance} onDone={state.reload} />
    </div>
  );
}

function PickStudent({ open, onClose, onPick }) {
  const [q, setQ] = useState("");
  const state = useApi(open && q.length >= 2 ? `/admin/students?q=${encodeURIComponent(q)}` : null);
  return (
    <Modal open={open} title="Choose a student" onClose={onClose}>
      <Field label="Search"><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or student ID" /></Field>
      <ul className="list selectable">
        {(state.data || []).slice(0, 8).map((s) => (
          <li key={s.id} onClick={() => onPick(s)}>
            <div className="grow"><strong>{s.first_name} {s.last_name}</strong><p className="muted small">{s.student_no} · {s.program_name}</p></div>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
