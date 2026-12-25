import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CalendarDays, CheckCircle2, ChevronRight, Clock, Lock, MapPin, NotebookPen, Plus, Trash2, UserRound } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { useSearch } from "../../lib/useSearch";
import { Alert, Badge, Button, Card, Disclosure, Empty, Load, Modal, PageHeader, Paged, Progress, Tabs, useToast } from "../../components/ui";
import { date, days, plural, time, today } from "../../lib/format";
import SearchBox from "../../components/SearchBox";
import WeekCalendar, { courseColor } from "../../components/WeekCalendar";
import { RecommendedRegistration } from "../../components/Planner";

export default function Registration() {
  const [scope, setScope] = useState("program");
  const search = useSearch();
  const state = useApi(`/student/offerings?scope=${scope}&q=${encodeURIComponent(search.query)}`);

  return (
    <Load state={state} label="Loading course offerings…">
      {(d) =>
        d.semester ? (
          <View data={d} reload={state.reload} {...{ scope, setScope, search }} />
        ) : (
          <div className="stack-lg">
            <PageHeader title="Registration" />
            <Empty title="Registration is not open yet">You will be able to register here once the registrar publishes the next semester.</Empty>
          </div>
        )
      }
    </Load>
  );
}

function View({ data, reload, scope, setScope, search }) {
  const notify = useToast();
  const [params, setParams] = useSearchParams();
  const [choosing, setChoosing] = useState(null);
  const [toDrop, setToDrop] = useState(null);
  const [showWeek, setShowWeek] = useState(false);
  const { semester, schedule, credits } = data;
  const open = today() >= semester.registration_start && today() <= semester.registration_end;
  const tab = params.get("tab") || "recommended";
  const enough = credits >= semester.min_credits;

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
        title="Registration"
        description={open ? `${semester.name} · open until ${date(semester.registration_end)}` : today() < semester.registration_start ? `${semester.name} · opens ${date(semester.registration_start)}` : `${semester.name} · closed on ${date(semester.registration_end)}`}
      />
      {data.hold && <Alert tone="danger" title="Registration is blocked" action={<Link className="btn btn-sm btn-danger" to="/student/finance">See my balance</Link>}>You have an overdue balance.</Alert>}

      <section className="my-registration">
        <header>
          <div>
            <h2>{schedule.length ? `You are in ${plural(schedule.length, "course")}` : "You have no courses yet"}</h2>
            <p>{credits} of {semester.max_credits} credits · {enough ? "full-time" : `${semester.min_credits - credits} more to be full-time`}</p>
          </div>
          {schedule.length > 0 && <Button variant="glass" size="sm" icon={CalendarDays} onClick={() => setShowWeek(true)}>See my week</Button>}
        </header>
        <Progress value={(credits / semester.max_credits) * 100} tone={enough ? "success" : "warning"} />
        {schedule.length > 0 && (
          <ul className="tickets">
            {schedule.map((c, i) => (
              <li key={c.id} className="ticket" style={{ "--c": courseColor(i) }}>
                <div className="ticket-head">
                  <span className="ticket-section">Section {c.section_no}</span>
                  <button className="icon-btn danger" onClick={() => setToDrop(c)} aria-label={`Drop ${c.name}`} title="Drop this course"><Trash2 size={17} /></button>
                </div>
                <strong>{c.name}</strong>
                <p className="muted small">{c.code} · {plural(c.credits, "credit")}</p>
                <SectionFacts s={c} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {open ? (
        <section className="stack">
          <div className="toolbar">
            <h2 className="add-title">Add a course</h2>
            <Tabs
              value={tab}
              onChange={(t) => setParams({ tab: t }, { replace: true })}
              tabs={[{ value: "recommended", label: "Recommended" }, { value: "browse", label: "All courses" }]}
            />
          </div>
          {tab === "browse"
            ? <Browse {...{ data, scope, setScope, search }} onChoose={setChoosing} />
            : <RecommendedRegistration key={schedule.map((c) => c.id).join()} onRegistered={reload} />}
        </section>
      ) : (
        <Empty icon={NotebookPen} title="Registration is closed">You can add courses only while registration is open.</Empty>
      )}

      <ChooseSection course={choosing} onClose={() => setChoosing(null)} onDone={reload} />
      <Modal open={showWeek} title="My week" onClose={() => setShowWeek(false)} wide>
        <WeekCalendar items={schedule} />
      </Modal>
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
          You are dropping <strong>{toDrop?.name}</strong>, section {toDrop?.section_no}. You get a full refund for it until {date(semester.drop_deadline)}.
        </p>
      </Modal>
    </div>
  );
}

/** When, where and with whom a section meets. */
function SectionFacts({ s }) {
  return (
    <ul className="section-facts">
      <li><Clock size={15} /> <span><b>{days(s.days)}</b> · {time(s.start_time)} – {time(s.end_time)}</span></li>
      <li><MapPin size={15} /> <span>{s.room || "Room to be announced"}</span></li>
      <li><UserRound size={15} /> <span>{s.instructor || "Instructor to be announced"}</span></li>
    </ul>
  );
}

/** Pick one section, then confirm. Nothing is registered until the button names the chosen section. */
function ChooseSection({ course, onClose, onDone }) {
  const notify = useToast();
  const [picked, setPicked] = useState(null);
  const [busy, setBusy] = useState(false);
  const available = course?.sections.filter((s) => !s.blocked) ?? [];
  const section = available.find((s) => s.id === picked) ?? (available.length === 1 ? available[0] : null);
  const close = () => {
    setPicked(null);
    onClose();
  };

  const register = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/student/enrollments", { sectionId: section.id });
      notify(`You are in ${course.name}, section ${section.section_no}.`);
      close();
      onDone();
    } catch (err) {
      notify(err.message, "danger");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={Boolean(course)} title={course?.name} onClose={close} wide>
      <form className="stack" onSubmit={register}>
        <p className="muted">{!available.length ? "You cannot add this course now. Here is why." : course.sections.length > 1 ? "Choose the section that suits you." : "This course has one section."}</p>
        <div className="section-options">
          {course?.sections.map((s) => (
            <label key={s.id} className={`section-option ${s.blocked ? "is-blocked" : ""}`}>
              <input type="radio" name="section" checked={section?.id === s.id} disabled={Boolean(s.blocked)} onChange={() => setPicked(s.id)} />
              <span className="section-option-head">
                <strong>Section {s.section_no}</strong>
                {!s.blocked && <span className={`seats ${s.seatsLeft <= 5 ? "low" : ""}`}>{plural(s.seatsLeft, "seat")} left</span>}
              </span>
              <SectionFacts s={s} />
              {s.blocked && <span className="blocked"><Lock size={14} /> {s.blocked}</span>}
            </label>
          ))}
        </div>
        <div className="modal-actions">
          <Button type="button" variant="ghost" onClick={close}>{available.length ? "Cancel" : "Close"}</Button>
          {available.length > 0 && <Button type="submit" loading={busy} disabled={!section}>{section ? `Register in section ${section.section_no}` : "Choose a section"}</Button>}
        </div>
      </form>
    </Modal>
  );
}

/** Courses the student can add. The ones they cannot take, or already passed, are folded away. */
function Browse({ data, scope, setScope, search, onChoose }) {
  const groups = { open: [], locked: [], done: [], mine: [] };
  for (const c of data.courses) {
    if (c.registered) groups.mine.push(c);
    else if (c.completed) groups.done.push(c);
    else if (c.sections.some((s) => !s.blocked)) groups.open.push(c);
    else groups.locked.push(c);
  }
  const sectionOf = (code) => data.schedule.find((c) => c.code === code)?.section_no;
  const listKey = `${scope}-${search.query}`;
  const nothingOpen = groups.open.length === 0;
  const list = (courses, end) => (
    <Paged key={listKey} rows={courses}>
      {(rows) => (
        <ul className="rows">
          {rows.map((c) => (
            <li key={c.code}>
              <div className="grow">
                <strong>{c.name}</strong>
                <p className="muted small">{c.code} · {plural(c.credits, "credit")}</p>
              </div>
              {end(c)}
            </li>
          ))}
        </ul>
      )}
    </Paged>
  );

  return (
    <div className="stack">
      <div className="toolbar">
        <SearchBox value={search.text} onChange={search.setText} placeholder="Search by course name or code" />
        <select value={scope} onChange={(e) => setScope(e.target.value)} aria-label="Which courses">
          <option value="program">My program</option>
          <option value="all">Whole university</option>
        </select>
      </div>
      {data.courses.length === 0 && <Empty title="No courses found">Try a different search.</Empty>}
      {search.query && groups.mine.length > 0 && (
        <Card title="You are already in" padded={false}>
          {list(groups.mine, (c) => <Badge tone="success"><CheckCircle2 size={13} /> Section {sectionOf(c.code)}</Badge>)}
        </Card>
      )}
      {!nothingOpen && (
        <Card padded={false}>
          {list(groups.open, (c) => {
            const n = c.sections.filter((s) => !s.blocked).length;
            return (
              <>
                <span className="muted small nowrap hide-sm">{plural(n, "section")}</span>
                <Button variant="soft" size="sm" icon={Plus} onClick={() => onChoose(c)} aria-label={`Add ${c.name}`}>Add</Button>
              </>
            );
          })}
        </Card>
      )}
      {groups.locked.length > 0 && (
        <Disclosure key={`locked-${listKey}`} className="card" title="Not available to you now" open={nothingOpen && !groups.mine.length} meta={<Badge>{groups.locked.length}</Badge>}>
          {list(groups.locked, (c) => <button type="button" className="why" onClick={() => onChoose(c)}>Why? <ChevronRight size={15} /></button>)}
        </Disclosure>
      )}
      {groups.done.length > 0 && (
        <Disclosure key={`done-${listKey}`} className="card" title="Already passed" open={nothingOpen && !groups.locked.length && !groups.mine.length} meta={<Badge>{groups.done.length}</Badge>}>
          {list(groups.done, () => <Badge tone="success">Passed</Badge>)}
        </Disclosure>
      )}
    </div>
  );
}
