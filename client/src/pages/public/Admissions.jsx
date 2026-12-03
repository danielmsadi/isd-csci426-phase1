import { useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Mail, Phone } from "lucide-react";
import { Tabs } from "../../components/ui";
import { admissionLists, admissionSteps, contact, photos } from "../../content/site";

export default function Admissions() {
  const kinds = Object.keys(admissionLists);
  const [kind, setKind] = useState(kinds[0]);
  return (
    <>
      <section className="page-hero page-hero-img" style={{ "--img": `url(${photos.campus})` }}>
        <div className="container">
          <p className="eyebrow eyebrow-gold">Admissions</p>
          <h1>Start your application.</h1>
          <p>Admission is open to new, transfer and graduate students on every campus.</p>
        </div>
      </section>
      <section className="section container">
        <div className="steps steps-light">
          {admissionSteps.map(([title, text], i) => (
            <div key={title} className="step">
              <span>0{i + 1}</span>
              <h4>{title}</h4>
              <p className="muted">{text}</p>
            </div>
          ))}
        </div>
      </section>
      <section className="section section-tint">
        <div className="container split split-top">
          <div>
            <p className="eyebrow">Requirements</p>
            <h2>What you need to apply.</h2>
            <Tabs tabs={kinds.map((k) => ({ value: k, label: k }))} value={kind} onChange={setKind} />
            <ul className="check-list">
              {admissionLists[kind].map((item) => (
                <li key={item}><CheckCircle2 size={18} /> {item}</li>
              ))}
            </ul>
          </div>
          <aside className="card contact-card">
            <div className="card-body">
              <h3>Talk to admissions</h3>
              <p className="muted">Our team helps you choose a program and prepare your documents.</p>
              <p><Mail size={16} /> {contact.email}</p>
              <p><Phone size={16} /> {contact.phone}</p>
              <Link to="/apply" className="btn btn-primary btn-block">Apply online</Link>
              <Link to="/tuition" className="btn btn-ghost btn-block">See tuition & fees</Link>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}
