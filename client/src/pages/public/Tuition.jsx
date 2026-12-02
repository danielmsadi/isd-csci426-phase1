import { CalendarClock, Percent, Receipt } from "lucide-react";
import { useApi } from "../../lib/useApi";
import { Load } from "../../components/ui";
import { money } from "../../lib/format";
import { universityFees } from "../../content/site";

export default function Tuition() {
  const state = useApi("/public/tuition");
  return (
    <>
      <section className="page-hero">
        <div className="container">
          <p className="eyebrow eyebrow-gold">Tuition & fees</p>
          <h1>Clear pricing, per credit.</h1>
          <p>You pay for the credits you register, split into four installments each semester.</p>
        </div>
      </section>
      <section className="section container">
        <div className="info-cards">
          {[
            [Receipt, "Per-credit tuition", "Your semester tuition is your registered credits × your program's credit rate, plus a $150 registration fee."],
            [CalendarClock, "Four installments", "Each semester's total is split into four equal installments. A $20 penalty applies to each late installment."],
            [Percent, "Financial aid", "Students can request aid from the portal. Approved aid is deducted from tuition automatically."],
          ].map(([Icon, title, text]) => (
            <div key={title} className="info-card">
              <Icon size={22} />
              <h3>{title}</h3>
              <p className="muted">{text}</p>
            </div>
          ))}
        </div>
        <div className="grid-2 section-gap">
          <div className="card">
            <header className="card-head"><h3>Credit rates by school</h3></header>
            <Load state={state}>
              {(rows) => (
                <div className="table-wrap">
                  <table className="table">
                    <thead><tr><th>School</th><th>Undergraduate</th><th>Graduate</th></tr></thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={r.id}><td>{r.name}</td><td>{money(r.rate_undergrad)}</td><td>{money(r.rate_graduate)}</td></tr>
                      ))}
                      <tr><td>Computer Science & IT</td><td>{money(215)}</td><td>{money(285)}</td></tr>
                    </tbody>
                  </table>
                </div>
              )}
            </Load>
          </div>
          <div className="card">
            <header className="card-head"><h3>University fees</h3></header>
            <div className="table-wrap">
              <table className="table">
                <tbody>
                  {universityFees.map(([name, fee]) => (
                    <tr key={name}><td>{name}</td><td className="right">{fee}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        <p className="muted small">Rates are published per academic year and may change. Confirm the current amounts with the finance office.</p>
      </section>
    </>
  );
}
