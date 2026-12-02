import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { useApi } from "../../lib/useApi";
import { Button, Empty, Load } from "../../components/ui";

export default function Courses() {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => {
    const t = setTimeout(() => (setQuery(q), setPage(1)), 250);
    return () => clearTimeout(t);
  }, [q]);
  const state = useApi(`/public/courses?q=${encodeURIComponent(query)}&department=${department}&page=${page}`);

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <p className="eyebrow eyebrow-gold">Course catalog</p>
          <h1>Every course, in one place.</h1>
          <p>Search the full catalog with credits and prerequisites across all schools.</p>
          <div className="search-xl">
            <Search size={20} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by code or title, e.g. CSCI or Database" aria-label="Search courses" />
            <select value={department} onChange={(e) => (setDepartment(e.target.value), setPage(1))} aria-label="Department">
              <option value="">All departments</option>
              {(state.data?.departments || []).map((d) => (
                <option key={d.department} value={d.department}>{d.department} ({d.count})</option>
              ))}
            </select>
          </div>
        </div>
      </section>
      <section className="section container">
        <Load state={state} label="Loading courses…">
          {(data) =>
            data.items.length ? (
              <>
                <p className="muted small result-count">{data.total} courses</p>
                <div className="course-grid">
                  {data.items.map((c) => (
                    <article key={c.code} className="course-card">
                      <div className="course-card-head">
                        <span className="code">{c.code}</span>
                        <span className="muted small">{c.credits} cr</span>
                      </div>
                      <h3>{c.name}</h3>
                      {c.description && <p className="muted small clamp-3">{c.description}</p>}
                      <p className="small">
                        <span className="muted">Prerequisites: </span>
                        {c.prerequisites || "None"}
                      </p>
                      <p className="muted small">Part of {c.program_count} program{c.program_count === 1 ? "" : "s"}</p>
                    </article>
                  ))}
                </div>
                <div className="pager">
                  <Button variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
                  <span className="muted">Page {data.page} of {data.pages}</span>
                  <Button variant="ghost" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</Button>
                </div>
              </>
            ) : (
              <Empty title="No courses found">Try a different search.</Empty>
            )
          }
        </Load>
      </section>
    </>
  );
}
