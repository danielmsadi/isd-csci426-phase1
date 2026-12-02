import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowUpRight, Search } from "lucide-react";
import { useApi } from "../../lib/useApi";
import { Empty, Load } from "../../components/ui";

const LEVELS = ["All", "Undergraduate", "Graduate", "Diploma"];

export default function Programs() {
  const [params, setParams] = useSearchParams();
  const school = params.get("school") || "";
  const [level, setLevel] = useState("All");
  const [q, setQ] = useState("");
  const schools = useApi("/public/schools");
  const programs = useApi("/public/programs");

  const list = useMemo(
    () =>
      (programs.data || []).filter(
        (p) => (!school || p.school_id === school) && (level === "All" || p.level === level) && p.name.toLowerCase().includes(q.toLowerCase()),
      ),
    [programs.data, school, level, q],
  );

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <p className="eyebrow eyebrow-gold">Programs of study</p>
          <h1>Find the program that fits you.</h1>
          <p>Every program lists its full curriculum, prerequisites and a term-by-term study plan taken from the official documents.</p>
          <div className="search-xl">
            <Search size={20} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search programs, e.g. Computer Science" aria-label="Search programs" />
          </div>
        </div>
      </section>
      <section className="section container">
        <div className="filters">
          <div className="chips">
            <button className={!school ? "chip active" : "chip"} onClick={() => setParams({})}>All schools</button>
            {(schools.data || []).map((s) => (
              <button key={s.id} className={school === s.id ? "chip active" : "chip"} onClick={() => setParams({ school: s.id })}>
                {s.short_name}
              </button>
            ))}
          </div>
          <div className="segmented">
            {LEVELS.map((l) => (
              <button key={l} className={level === l ? "active" : ""} onClick={() => setLevel(l)}>{l}</button>
            ))}
          </div>
        </div>
        <Load state={programs} label="Loading programs…">
          {() =>
            list.length ? (
              <>
                <p className="muted small result-count">{list.length} programs</p>
                <div className="program-grid">
                  {list.map((p) => (
                    <Link key={p.id} to={`/programs/${p.id}`} className="program-card">
                      <div className="program-tags">
                        <span className="badge badge-info">{p.school_name}</span>
                        <span className="badge">{p.level}</span>
                      </div>
                      <h3>{p.name}</h3>
                      <div className="program-meta">
                        <span>{p.credits} credits</span>
                        <span>${p.credit_rate}/credit</span>
                      </div>
                      <ArrowUpRight className="program-arrow" size={18} />
                    </Link>
                  ))}
                </div>
              </>
            ) : (
              <Empty title="No programs match your filters">Try another school or search term.</Empty>
            )
          }
        </Load>
      </section>
    </>
  );
}
