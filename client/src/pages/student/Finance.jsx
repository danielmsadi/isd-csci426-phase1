import { useApi } from "../../lib/useApi";
import { Alert, Badge, Card, Disclosure, Focus, Load, PageHeader } from "../../components/ui";
import { date, money, plural } from "../../lib/format";

const STATUS = { paid: ["success", "Paid"], partial: ["info", "Partly paid"], upcoming: ["neutral", "Not due yet"], overdue: ["danger", "Overdue"] };

export default function Finance() {
  const state = useApi("/student/finance");
  return (
    <Load state={state}>
      {(d) => (
        <div className="stack-lg">
          <PageHeader title="Payments" />
          <FinanceView d={d} />
        </div>
      )}
    </Load>
  );
}

/** The amount that matters now, then each semester. Staff see the same view on a student's page. */
export function FinanceView({ d, admin = false }) {
  const next = d.statements.flatMap((s) => s.installments).filter((i) => i.balance > 0).sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
  return (
    <div className="stack-lg">
      {d.hold ? (
        <Focus tone="danger" label="Overdue" title={money(d.overdue)}>
          {admin ? "Registration and grades are blocked for this student" : "Registration and grades are blocked until you pay at the finance office of any campus"}
          {d.registrationOverride ? ", but registration is allowed by exception." : "."}
        </Focus>
      ) : next ? (
        <Focus
          label="Next payment"
          title={money(next.balance)}
          aside={d.balance > next.balance && <div className="focus-aside focus-side-number"><span>Total balance</span><strong>{money(d.balance)}</strong></div>}
        >
          Due {date(next.dueDate)}{admin ? "." : ", at the finance office of any campus."}
        </Focus>
      ) : (
        <Focus label="Balance" title={d.balance > 0 ? money(d.balance) : "Nothing to pay"}>{d.balance > 0 ? "Late penalties are still open." : admin ? "This student has paid everything." : "You have paid everything. Thank you."}</Focus>
      )}
      {d.refundDue > 0 && (
        <Alert tone="success" title={`${money(d.refundDue)} refund due`}>
          {admin ? "This student paid more than they owe after dropping courses." : "You paid more than you owe after dropping courses. Collect it at the finance office, or use it for the next semester."}
        </Alert>
      )}
      {d.statements.map((s, i) => {
        const badge = <Badge tone={s.balance > 0 ? (s.overdue ? "danger" : "warning") : "success"}>{s.balance > 0 ? `${money(s.balance)} left` : "Paid"}</Badge>;
        return i === 0 || s.balance > 0 ? (
          <Card key={s.semesterId} title={s.semester} action={badge} padded={false}><Statement s={s} /></Card>
        ) : (
          <Disclosure key={s.semesterId} className="card" title={s.semester} meta={badge}><Statement s={s} /></Disclosure>
        );
      })}
    </div>
  );
}

function Statement({ s }) {
  return (
    <>
      <ul className="rows">
        {s.installments.map((i) => {
          const [tone, label] = STATUS[i.status];
          return (
            <li key={i.number}>
              <div className="grow">
                <strong>{money(i.amount)}</strong>
                <p className="muted small">Due {date(i.dueDate)}{i.penalty ? ` · ${money(i.penalty)} late penalty` : ""}{i.status === "partial" ? ` · ${money(i.balance)} left` : ""}</p>
              </div>
              <Badge tone={tone}>{label}</Badge>
            </li>
          );
        })}
      </ul>
      <div className="disclosures">
        <Disclosure title="How this is calculated" meta={<span className="muted small">{money(s.total)}</span>}>
          <dl className="breakdown">
            <div><dt>Tuition ({plural(s.credits, "credit")} × {money(s.rate)})</dt><dd>{money(s.tuition)}</dd></div>
            {s.aid > 0 && <div><dt>Financial aid ({s.aidPercent}%)</dt><dd className="pos">−{money(s.aid)}</dd></div>}
            <div><dt>Registration fee</dt><dd>{money(s.fees)}</dd></div>
            {s.penalties > 0 && <div><dt>Late penalties</dt><dd className="neg">{money(s.penalties)}</dd></div>}
            <div className="total"><dt>Total</dt><dd>{money(s.total)}</dd></div>
            <div><dt>Paid so far</dt><dd className="pos">{money(s.paid)}</dd></div>
          </dl>
        </Disclosure>
        {s.payments.length > 0 && (
          <Disclosure title="Receipts" meta={<span className="muted small">{s.payments.length}</span>}>
            <ul className="rows rows-tight rows-flush">
              {s.payments.map((p) => (
                <li key={p.id}>
                  <div className="grow"><span>{p.receipt_no}</span><p className="muted small">{date(p.created_at)} · {p.method}</p></div>
                  <strong>{money(p.amount)}</strong>
                </li>
              ))}
            </ul>
          </Disclosure>
        )}
      </div>
    </>
  );
}
