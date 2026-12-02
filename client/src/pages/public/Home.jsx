import { Link } from "react-router-dom";
import {
  ArrowRight, ArrowUpRight, BookOpenCheck, Building2, CalendarCheck, GraduationCap, Landmark, MapPin, Sparkles, Users,
} from "lucide-react";
import { useApi } from "../../lib/useApi";
import { date } from "../../lib/format";
import { admissionSteps, photos, schoolPhotos } from "../../content/site";

export default function Home() {
  const overview = useApi("/public/overview");
  const schools = useApi("/public/schools");
  const featured = useApi("/public/programs?level=Undergraduate");
  const counts = overview.data?.counts;
  const semester = overview.data?.semester;
  const picks = (featured.data || []).filter((p) => /computer-science|business-management|computer-engineering|pharmacy|graphic-design|nutrition/.test(p.id)).slice(0, 6);

  return (
    <>
      <section className="hero" style={{ "--hero": `url(${photos.hero})` }}>
        <div className="container hero-inner">
          <div className="hero-copy">
            {semester && (
              <Link to="/login" className="hero-pill">
                <CalendarCheck size={15} /> {semester.name} registration is open
                <ArrowRight size={14} />
              </Link>
            )}
            <h1>
              Your ambition.<br />
              <em>A world ahead.</em>
            </h1>
            <p>
              Study engineering, business, sciences, education or pharmacy at one of Lebanon's largest universities, and plan every
              semester with an AI academic advisor that knows your degree.
            </p>
            <div className="hero-actions">
              <Link to="/programs" className="btn btn-gold btn-lg">
                Explore programs <ArrowRight size={18} />
              </Link>
              <Link to="/admissions" className="btn btn-glass btn-lg">
                How to apply
              </Link>
            </div>
          </div>
          <div className="hero-card">
            <div className="hero-card-head">
              <Sparkles size={18} /> AI Advisor
            </div>
            <p className="bubble bubble-user">What should I register next semester?</p>
            <p className="bubble bubble-ai">
              You still need <strong>MATH375</strong> (retake) and <strong>CSCI499</strong>. Section 01 of each fits your schedule with no clashes, 15 credits total.
            </p>
            <small>Plans built from your real transcript and study plan.</small>
          </div>
        </div>
        <div className="container hero-stats">
          {[
            [counts?.schools ?? 5, "Schools", Building2],
            [counts?.programs ?? "65", "Degree programs", GraduationCap],
            [counts?.courses ?? "900+", "Courses", BookOpenCheck],
            ["9", "Lebanese campuses", MapPin],
          ].map(([value, label, Icon]) => (
            <div key={label}>
              <Icon size={20} />
              <strong>{value}</strong>
              <span>{label}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="section container">
        <div className="section-head">
          <div>
            <p className="eyebrow">Academic schools</p>
            <h2>Five schools. One place to begin.</h2>
          </div>
          <Link to="/programs" className="link-arrow">
            All programs <ArrowUpRight size={16} />
          </Link>
        </div>
        <div className="school-grid">
          {(schools.data || Array.from({ length: 5 }, (_, i) => ({ id: i }))).map((s) => (
            <Link key={s.id} to={s.name ? `/programs?school=${s.id}` : "/programs"} className="school-card">
              <div className="school-img" style={{ backgroundImage: `url(${schoolPhotos[s.id] || ""})` }} />
              <div className="school-body">
                <h3>{s.short_name || "…"}</h3>
                <p>{s.description}</p>
                <span className="muted small">{s.program_count ? `${s.program_count} programs` : ""}</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="section section-tint">
        <div className="container split">
          <div className="split-media" style={{ backgroundImage: `url(${photos.students})` }} />
          <div>
            <p className="eyebrow">Why LIU</p>
            <h2>An education built around you.</h2>
            <p className="lead muted">
              Every program follows a clear study plan, every course lists its prerequisites, and every student gets a portal
              that shows exactly where they stand.
            </p>
            <div className="feature-list">
              {[
                [Sparkles, "AI academic advisor", "Ask anything about your studies. It reads your transcript and suggests a clash-free plan."],
                [Landmark, "Affordable, per-credit tuition", "Pay in four installments with transparent fees and financial aid."],
                [Users, "Campuses across Lebanon", "Study close to home on one of nine campuses, from Akkar to Tyre."],
              ].map(([Icon, title, text]) => (
                <div key={title} className="feature">
                  <span className="feature-icon"><Icon size={20} /></span>
                  <div>
                    <h4>{title}</h4>
                    <p className="muted">{text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="section container">
        <div className="section-head">
          <div>
            <p className="eyebrow">Popular programs</p>
            <h2>Find your direction.</h2>
          </div>
          <Link to="/programs" className="link-arrow">
            Browse all 65 <ArrowUpRight size={16} />
          </Link>
        </div>
        <div className="program-grid">
          {picks.map((p) => (
            <Link key={p.id} to={`/programs/${p.id}`} className="program-card">
              <span className="badge badge-info">{p.school_name}</span>
              <h3>{p.name}</h3>
              <div className="program-meta">
                <span>{p.credits} credits</span>
                <span>${p.credit_rate}/credit</span>
              </div>
              <ArrowUpRight className="program-arrow" size={18} />
            </Link>
          ))}
        </div>
      </section>

      <section className="section section-navy">
        <div className="container">
          <p className="eyebrow eyebrow-gold">Admissions</p>
          <h2>Four steps to your first semester.</h2>
          <div className="steps">
            {admissionSteps.map(([title, text], i) => (
              <div key={title} className="step">
                <span>0{i + 1}</span>
                <h4>{title}</h4>
                <p>{text}</p>
              </div>
            ))}
          </div>
          <Link to="/admissions" className="btn btn-gold">
            Admission requirements <ArrowRight size={16} />
          </Link>
        </div>
      </section>

      {overview.data?.announcements?.length > 0 && (
        <section className="section container">
          <div className="section-head">
            <div>
              <p className="eyebrow">News</p>
              <h2>What's happening on campus.</h2>
            </div>
          </div>
          <div className="news-grid">
            {overview.data.announcements.map((a) => (
              <article key={a.id} className="news-card">
                <time>{date(a.created_at)}</time>
                <h3>{a.title}</h3>
                <p className="muted">{a.body}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="section container">
        <div className="cta-banner" style={{ "--img": `url(${photos.graduation})` }}>
          <div>
            <h2>Ready to start your journey?</h2>
            <p>Talk to admissions today, or sign in to the student portal to plan your next semester.</p>
          </div>
          <div className="hero-actions">
            <Link to="/admissions" className="btn btn-gold btn-lg">Apply now</Link>
            <Link to="/login" className="btn btn-glass btn-lg">Student portal</Link>
          </div>
        </div>
      </section>
    </>
  );
}
