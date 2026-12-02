import { MapPin, Phone } from "lucide-react";
import { campuses, contact, photos } from "../../content/site";

export default function About() {
  return (
    <>
      <section className="page-hero page-hero-img" style={{ "--img": `url(${photos.library})` }}>
        <div className="container">
          <p className="eyebrow eyebrow-gold">About LIU</p>
          <h1>Knowledge opens possibilities.</h1>
          <p>A private university with campuses across Lebanon and the region, open to every student with ambition.</p>
        </div>
      </section>
      <section className="section container split">
        <div>
          <p className="eyebrow">Our mission</p>
          <h2>Quality education, close to home.</h2>
          <p className="lead muted">
            LIU offers undergraduate, graduate and teaching-diploma programs through five schools. Students follow clear study plans,
            learn from experienced faculty and manage their studies online, from registration to graduation.
          </p>
          <p className="muted">
            This website and portal are part of a CSCI426 Information System Development project. Academic data comes from published
            program documents; student records in the demo are generated.
          </p>
        </div>
        <div className="split-media" style={{ backgroundImage: `url(${photos.lab})` }} />
      </section>
      <section className="section section-tint" id="campuses">
        <div className="container">
          <p className="eyebrow">Campuses</p>
          <h2>Find a campus near you.</h2>
          <div className="campus-grid">
            {campuses.map((c) => (
              <div key={c.name} className="campus">
                <h4>{c.name}</h4>
                <p className="muted small"><MapPin size={14} /> {[c.address, c.country].filter(Boolean).join(", ")}</p>
                {c.phone && <p className="small"><Phone size={14} /> {c.phone}</p>}
              </div>
            ))}
          </div>
          <p className="muted small">Main contact: {contact.email} · {contact.phone}</p>
        </div>
      </section>
    </>
  );
}
