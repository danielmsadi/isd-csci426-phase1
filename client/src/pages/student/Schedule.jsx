import { useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays } from "lucide-react";
import { useApi } from "../../lib/useApi";
import { Card, Empty, Load, PageHeader, Tabs } from "../../components/ui";
import CourseList from "../../components/CourseList";
import WeekCalendar from "../../components/WeekCalendar";
import { plural } from "../../lib/format";

export default function Schedule() {
  const state = useApi("/student/schedule");
  // A week does not fit on a phone, so phones start with the list.
  const [view, setView] = useState(() => (window.matchMedia("(max-width: 700px)").matches ? "list" : "week"));
  return (
    <Load state={state}>
      {({ semester, schedule }) => (
        <div className="stack-lg">
          <PageHeader
            title="Schedule"
            description={[semester?.name, plural(schedule.reduce((n, c) => n + c.credits, 0), "credit")].filter(Boolean).join(" · ")}
            actions={schedule.length > 0 && <Tabs value={view} onChange={setView} tabs={[{ value: "week", label: "Week" }, { value: "list", label: "List" }]} />}
          />
          {schedule.length ? (
            <Card padded={false}>{view === "week" ? <WeekCalendar items={schedule} /> : <CourseList courses={schedule} detailed />}</Card>
          ) : (
            <Empty icon={CalendarDays} title="Your schedule is empty">
              <Link to="/student/registration">Register for courses</Link> to see them here.
            </Empty>
          )}
        </div>
      )}
    </Load>
  );
}
