import { useState } from "react";
import { Plus } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { useDialogParam } from "../../lib/useDialogParam";
import { useSearch } from "../../lib/useSearch";
import SearchBox from "../../components/SearchBox";
import { Avatar, Button, Card, Empty, Field, Load, Modal, PageHeader, Paged } from "../../components/ui";
import { date, money } from "../../lib/format";
import RecordPayment from "./RecordPayment";

export default function Finance() {
  const search = useSearch();
  const [picking, setPicking] = useDialogParam();
  const [target, setTarget] = useState(null);
  const state = useApi(`/admin/payments?q=${encodeURIComponent(search.query)}`);

  const choose = async (student) => {
    const detail = await api.get(`/admin/students/${student.id}`);
    setPicking(false);
    setTarget(detail);
  };

  return (
    <div className="stack-lg">
      <PageHeader title="Payments" actions={<Button icon={Plus} onClick={() => setPicking(true)}>Record payment</Button>} />
      <SearchBox value={search.text} onChange={search.setText} placeholder="Search by student, ID or receipt" />
      <Card padded={false}>
        <Load state={state}>
          {(rows) =>
            rows.length ? (
              <Paged key={search.query} rows={rows} cap={100}>
                {(visible) => (
                  <ul className="rows">
                    {visible.map((p) => (
                      <li key={p.id}>
                        <div className="grow">
                          <strong>{p.student_name}</strong>
                          <p className="muted small">{p.receipt_no} · {p.semester}</p>
                        </div>
                        <div className="right">
                          <strong>{money(p.amount)}</strong>
                          <p className="muted small">{date(p.created_at)} · {p.method}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Paged>
            ) : (
              <Empty title="No payments found">Try another name or receipt number.</Empty>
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
      <Field label="Who is paying?"><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or student ID" /></Field>
      <ul className="rows rows-flush">
        {(state.data || []).slice(0, 8).map((s) => (
          <li key={s.id}>
            <button type="button" className="row-link" onClick={() => onPick(s)}>
              <Avatar name={`${s.first_name} ${s.last_name}`} />
              <span className="grow"><strong>{s.first_name} {s.last_name}</strong><span className="muted small">{s.student_no} · {s.program_name}</span></span>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
