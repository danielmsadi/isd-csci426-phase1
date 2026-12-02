import { CreditCard, Landmark, Receipt, Wallet } from "lucide-react";
import { useApi } from "../../lib/useApi";
import { Alert, Badge, Card, Load, PageHeader, Stat } from "../../components/ui";
import { date, money } from "../../lib/format";

const STATUS = { paid: "success", partial: "info", upcoming: "neutral", overdue: "danger" };

export default function Finance() {
  const state = useApi("/student/finance");
  return <Load state={state}>{(d) => <FinanceView d={d} />}</Load>;
}

export function FinanceView({ d, admin = false }) {
  return (
    <div className="stack-lg">
      {!admin && <PageHeader title="Finance" description="Tuition, installments and payments for every semester." />}
      {d.hold && (
        <Alert tone="danger" title={`${money(d.overdue)} overdue`}>
          Overdue installments block registration and academic records{d.registrationOverride ? " (registration override is active)" : ""}. Pay at the finance office of any campus.
        </Alert>
      )}
      {d.refundDue > 0 && (
        <Alert tone="success" title={`${money(d.refundDue)} refund due`}>
          You paid more than you owe after dropping courses. Collect the refund or apply it to the next semester at the finance office.
        </Alert>
      )}
      <div className="stats stats-3">
        <Stat icon={Wallet} label="Total balance" value={money(d.balance)} tone={d.balance > 0 ? "warning" : "success"} />
        <Stat icon={Receipt} label="Overdue" value={money(d.overdue)} tone={d.overdue > 0 ? "danger" : "success"} />
        <Stat icon={Landmark} label="Status" value={d.hold ? "On hold" : "Clear"} tone={d.hold ? "danger" : "success"} />
      </div>
      {d.statements.map((s) => (
        <Card key={s.semesterId} title={s.semester} subtitle={`${s.credits} credits × ${money(s.rate)}`} action={<Badge tone={s.balance > 0 ? (s.overdue ? "danger" : "warning") : "success"}>{s.balance > 0 ? `${money(s.balance)} due` : "Paid in full"}</Badge>}>
          <div className="finance-grid">
            <dl className="breakdown">
              <div><dt>Tuition</dt><dd>{money(s.tuition)}</dd></div>
              {s.aid > 0 && <div><dt>Financial aid ({s.aidPercent}%)</dt><dd className="pos">−{money(s.aid)}</dd></div>}
              <div><dt>Registration fee</dt><dd>{money(s.fees)}</dd></div>
              {s.penalties > 0 && <div><dt>Late penalties</dt><dd className="neg">{money(s.penalties)}</dd></div>}
              <div className="total"><dt>Total</dt><dd>{money(s.total)}</dd></div>
              <div><dt>Paid</dt><dd className="pos">{money(s.paid)}</dd></div>
            </dl>
            <div className="installments">
              {s.installments.map((i) => (
                <div key={i.number} className={`installment st-${i.status}`}>
                  <span className="muted small">Installment {i.number}</span>
                  <strong>{money(i.amount)}</strong>
                  <span className="small">Due {date(i.dueDate)}</span>
                  <Badge tone={STATUS[i.status]}>{i.status}{i.penalty ? ` +${money(i.penalty)}` : ""}</Badge>
                </div>
              ))}
            </div>
          </div>
          {s.payments.length > 0 && (
            <div className="table-wrap">
              <table className="table table-sm">
                <thead><tr><th>Receipt</th><th>Date</th><th>Method</th><th className="right">Amount</th></tr></thead>
                <tbody>
                  {s.payments.map((p) => (
                    <tr key={p.id}><td className="code">{p.receipt_no}</td><td>{date(p.created_at)}</td><td><CreditCard size={14} /> {p.method}</td><td className="right">{money(p.amount)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}
