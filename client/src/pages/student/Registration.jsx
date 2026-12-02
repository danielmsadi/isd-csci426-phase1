import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Lock, Search, Sparkles, Trash2, Users } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { Alert, Badge, Button, Card, Empty, Load, Modal, PageHeader, Progress, Tabs, useToast } from "../../components/ui";
import { date, slot } from "../../lib/format";
import WeekCalendar from "../../components/WeekCalendar";
import { RecommendedRegistration } from "../../components/Planner";

export default function Registration() {
  const [scope, setScope] = useState("program");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setQuery(q), 250);
    return () => clearTimeout(t);
  }, [q]);
  const state = useApi(`/student/offerings?scope=${scope}&q=${encodeURIComponent(query)}`);

  return (
    <Load state={state} label="Loading course offerings…">
      {(d) =>
        d.semester ? (
          <View data={d} reload={state.reload} {...{ scope, setScope, q, setQ }} />
        ) : (
          <div className="stack-lg">
            <PageHeader title="Registration" />
            <Empty title="Registration is not open yet">The registrar has not published the next semester. You will be able to register here once it opens.</Empty>
          </div>
        )
      }
    </Load>
  );
}

function View({ data, reload, scope, setScope, q, setQ }) {
  const notify = useToast();
  const [busy, setBusy] = useState(null);
  const [toDrop, setToDrop] = useState(null);
  const [showDone, setShowDone] = useState(false);
  const rank = (c) => (c.registered ? 0 : c.completed ? 3 : c.sections.some((s) => !s.blocked) ? 1 : 2);
  const courses = data.courses.filter((c) => showDone || !c.completed).sort((a, b) => rank(a) - rank(b));
  const hidden = data.courses.length - courses.length;
  const { semester, schedule, credits } = data;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Beirut" }).format(new Date());
  const open = semester && today >= semester.registration_start && today <= semester.registration_end;

  const register = async (section, course) => {
    setBusy(section.id);
    try {
      await api.post("/student/enrollments", { sectionId: section.id });
      notify(`Registered in ${course.code}, section ${section.section_no}.`);
      reload();
    } catch (err) {
      notify(err.message, "danger");
    } finally {
      setBusy(null);
    }
  };

  const drop = async () => {
    try {
      const res = await api.delete(`/student/enrollments/${toDrop.id}`);
      notify(res.message);
      setToDrop(null);
      reload();
    } catch (err) {
      notify(err.message, "danger");
    }
  };

  return (
    <div className="stack-lg">
      <PageHeader
        eyebrow={semester?.name}
        title="Course registration"
        description={`Registration ${open ? "is open until" : "closed on"} ${date(semester?.registration_end)}. Drop with a full refund until ${date(semester?.drop_deadline)}.`}
        actions={<Link to="/student/advisor" className="btn btn-soft"><Sparkles size={16} /> Ask the advisor</Link>}
      />
      {data.hold && <Alert tone="danger" title="Registration is blocked">You have an overdue balance. Visit the Finance page or the finance office.</Alert>}
      <RecommendedRegistration key={data.credits} onRegistered={reload} />

      <div className="grid-main">
        <div className="stack">
          <div className="toolbar">
            <Tabs value={scope} onChange={setScope} tabs={[{ value: "program", label: "My program" }, { value: "all", label: "All courses" }]} />
            <div className="search">
              <Search size={16} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search code or title" aria-label="Search courses" />
            </div>
          </div>
          <label className="switch small">
            <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />
            <span>Show courses I already passed{hidden ? ` (${hidden} hidden)` : ""}</span>
          </label>
          {courses.length === 0 && <Empty title="No offerings match">Try a different search.</Empty>}
          {courses.map((course) => (
            <article key={course.code} className={`offering ${course.registered ? "is-registered" : ""}`}>
              <header>
                <div>
                  <div className="row-gap">
                    <span className="code">{course.code}</span>
                    <Badge tone={/elective/i.test(course.category) ? "info" : course.category === "Outside your program" ? "warning" : "neutral"}>{course.category}</Badge>
                    {course.completed && <Badge tone="success">Completed</Badge>}
                    {course.registered && <Badge tone="brand">Registered</Badge>}
                  </div>
                  <h3>{course.name}</h3>
                </div>
                <span className="credits">{course.credits} cr</span>
              </header>
              {!course.completed && (
                <div className="sections">
                  {course.sections.map((s) => (
                    <div key={s.id} className="section-row">
                      <span className="sec-no">Sec {s.section_no}</span>
                      <span className="sec-time">{slot(s)}</span>
                      <span className="muted small hide-sm grow">{s.instructor}</span>
                      <span className="muted small hide-sm">{s.room}</span>
                      <span className={`seats ${s.seatsLeft <= 5 ? "low" : ""}`}><Users size={14} /> {s.seatsLeft}</span>
                      {course.registered ? (
                        <CheckCircle2 size={18} className="ok" />
                      ) : s.blocked ? (
                        <span className="blocked" title={s.blocked}><Lock size={14} /> <span>{s.blocked}</span></span>
                      ) : (
                        <Button size="sm" loading={busy === s.id} onClick={() => register(s, course)}>Register</Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>

        <aside className="stack-lg sticky">
          <Card title="My registration" subtitle={`${credits} of ${semester?.max_credits} credits`}>
            <Progress value={(credits / (semester?.max_credits || 18)) * 100} tone={credits < (semester?.min_credits ?? 12) ? "warning" : "success"} />
            {credits < (semester?.min_credits ?? 12) && <p className="small muted">Full-time status needs at least {semester?.min_credits} credits.</p>}
            {schedule.length ? (
              <ul className="list compact">
                {schedule.map((c) => (
                  <li key={c.id}>
                    <span className="code">{c.code}</span>
                    <div className="grow">
                      <strong className="small">{c.name}</strong>
                      <p className="muted small">{slot(c)}</p>
                    </div>
                    <button className="icon-btn danger" onClick={() => setToDrop(c)} aria-label={`Drop ${c.code}`}><Trash2 size={16} /></button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted small">You have not registered any course yet.</p>
            )}
          </Card>
          {schedule.length > 0 && (
            <Card title="Week preview" padded={false}>
              <WeekCalendar items={schedule} />
            </Card>
          )}
        </aside>
      </div>

      <Modal
        open={Boolean(toDrop)}
        title="Drop this course?"
        onClose={() => setToDrop(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setToDrop(null)}>Keep it</Button>
            <Button variant="danger" onClick={drop}>Drop course</Button>
          </>
        }
      >
        <p>
          You are dropping <strong>{toDrop?.code} {toDrop?.name}</strong>. Before {date(semester?.drop_deadline)}, the tuition for this course is fully refunded.
        </p>
      </Modal>
    </div>
  );
}
