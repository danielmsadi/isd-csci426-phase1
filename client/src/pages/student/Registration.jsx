import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, ChevronDown, Lock, NotebookPen, Trash2, Users } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { useSearch } from "../../lib/useSearch";
import { Alert, Badge, Button, Card, Disclosure, Empty, Load, Modal, PageHeader, Paged, Progress, Tabs, useToast } from "../../components/ui";
import { date, plural, slot, today } from "../../lib/format";
import CourseList from "../../components/CourseList";
import SearchBox from "../../components/SearchBox";
import WeekCalendar from "../../components/WeekCalendar";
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
  const [busy, setBusy] = useState(null);
  const [toDrop, setToDrop] = useState(null);
  const { semester, schedule, credits } = data;
  const open = today() >= semester.registration_start && today() <= semester.registration_end;
  const tab = params.get("tab") || (open ? "recommended" : "mine");
  const enough = credits >= semester.min_credits;

  const register = async (section, course) => {
    setBusy(section.id);
    try {
      await api.post("/student/enrollments", { sectionId: section.id });
      notify(`Registered in ${course.name}, section ${section.section_no}.`);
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
        title="Registration"
        description={open ? `${semester.name} · open until ${date(semester.registration_end)}` : today() < semester.registration_start ? `${semester.name} · opens ${date(semester.registration_start)}` : `${semester.name} · closed on ${date(semester.registration_end)}`}
      />
      {data.hold && <Alert tone="danger" title="Registration is blocked" action={<Link className="btn btn-sm btn-danger" to="/student/finance">See my balance</Link>}>You have an overdue balance.</Alert>}

      <div className="credit-bar">
        <strong>{credits} <span>of {semester.max_credits} credits</span></strong>
        <Progress value={(credits / semester.max_credits) * 100} tone={enough ? "success" : "warning"} />
        <span className={enough ? "pos" : "warn"}>{enough ? "Full-time" : `${semester.min_credits - credits} more for full-time`}</span>
      </div>

      <Tabs
        value={tab}
        onChange={(t) => setParams({ tab: t }, { replace: true })}
        tabs={[
          ...(open ? [{ value: "recommended", label: "Recommended" }] : []),
          { value: "browse", label: "All courses" },
          { value: "mine", label: "My courses", count: schedule.length },
        ]}
      />

      {tab === "recommended" && open && <RecommendedRegistration onRegistered={reload} />}
      {tab === "browse" && <Browse {...{ data, scope, setScope, search, busy, register }} />}
      {tab === "mine" && (schedule.length ? (
        <div className="stack-lg">
          <Card padded={false}>
            <CourseList
              courses={schedule}
              detailed
              action={(c) => <button className="icon-btn danger" onClick={() => setToDrop(c)} aria-label={`Drop ${c.name}`} title="Drop"><Trash2 size={18} /></button>}
            />
          </Card>
          <Card title="Your week" padded={false}><WeekCalendar items={schedule} /></Card>
        </div>
      ) : (
        <Empty icon={NotebookPen} title="No courses yet">Pick from the recommended courses, or search all courses.</Empty>
      ))}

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
          You are dropping <strong>{toDrop?.name}</strong> ({toDrop?.code}). You get a full refund for it until {date(semester.drop_deadline)}.
        </p>
      </Modal>
    </div>
  );
}

/** Every course offered, in three groups: what the student can take now first, the rest folded away. */
function Browse({ data, scope, setScope, search, busy, register }) {
  const groups = { open: [], locked: [], done: [] };
  for (const c of data.courses) {
    if (c.completed) groups.done.push(c);
    else if (c.registered || c.sections.some((s) => !s.blocked)) groups.open.push(c);
    else groups.locked.push(c);
  }
  const listKey = `${scope}-${search.query}`;
  const list = (courses) => (
    <Paged key={listKey} rows={courses} size={10}>
      {(rows) => rows.map((c) => <Offering key={c.code} course={c} busy={busy} register={register} />)}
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
      {groups.open.length > 0 && <Card title="You can take these" padded={false}>{list(groups.open)}</Card>}
      {groups.locked.length > 0 && (
        <Disclosure key={`locked-${listKey}`} className="card" title="Not available to you yet" open={groups.open.length === 0} meta={<Badge>{groups.locked.length}</Badge>}>
          {list(groups.locked)}
        </Disclosure>
      )}
      {groups.done.length > 0 && (
        <Disclosure key={`done-${listKey}`} className="card" title="Already passed" open={!groups.open.length && !groups.locked.length} meta={<Badge>{groups.done.length}</Badge>}>
          {list(groups.done)}
        </Disclosure>
      )}
    </div>
  );
}

function Offering({ course, busy, register }) {
  const available = course.sections.filter((s) => !s.blocked).length;
  const line = (
    <>
      <div className="grow">
        <strong>{course.name}</strong>
        <p className="muted small">{course.code} · {plural(course.credits, "credit")} · {course.category}</p>
      </div>
      {course.completed ? <Badge tone="success">Passed</Badge>
        : course.registered ? <Badge tone="brand">Registered</Badge>
        : available ? <span className="muted small nowrap hide-sm">{plural(available, "section")}</span>
        : <Lock size={16} className="muted" aria-label="Not available" />}
    </>
  );
  if (course.completed) return <div className="offering offering-flat">{line}</div>;
  return (
    <details className="offering">
      <summary>{line}<ChevronDown size={18} className="chev" /></summary>
      <div className="sections">
        {course.sections.map((s) => (
          <div key={s.id} className="section-row">
            <div className="grow">
              <strong>{slot(s)}</strong>
              <p className="muted small">Section {s.section_no} · {s.instructor || "Instructor TBA"} · {s.room || "Room TBA"}</p>
            </div>
            <span className={`seats ${s.seatsLeft <= 5 ? "low" : ""}`}><Users size={14} /> {plural(s.seatsLeft, "seat")}</span>
            {course.registered ? null : s.blocked ? (
              <span className="blocked"><Lock size={14} /> {s.blocked}</span>
            ) : (
              <Button size="sm" loading={busy === s.id} onClick={() => register(s, course)}>Register</Button>
            )}
          </div>
        ))}
        {course.registered && <p className="section-note small"><CheckCircle2 size={15} className="pos" /> You are in this course. To change section, drop it first in My courses.</p>}
      </div>
    </details>
  );
}
