import { Link } from "react-router-dom";
import { CalendarDays } from "lucide-react";
import { useApi } from "../../lib/useApi";
import { Card, Empty, Load, PageHeader } from "../../components/ui";
import WeekCalendar from "../../components/WeekCalendar";
import { slot } from "../../lib/format";

export default function Schedule() {
  const state = useApi("/student/schedule");
  return (
    <Load state={state}>
      {({ semester, schedule }) => (
        <div className="stack-lg">
          <PageHeader eyebrow={semester?.name} title="My schedule" description={`${schedule.reduce((n, c) => n + c.credits, 0)} credits this semester.`} />
          {schedule.length ? (
            <>
              <Card padded={false}><WeekCalendar items={schedule} /></Card>
              <Card title="Course list" padded={false}>
                <div className="table-wrap">
                  <table className="table">
                    <thead><tr><th>Course</th><th>Section</th><th>When</th><th>Room</th><th>Instructor</th><th>Credits</th></tr></thead>
                    <tbody>
                      {schedule.map((c) => (
                        <tr key={c.id}>
                          <td><span className="code">{c.code}</span> {c.name}</td>
                          <td>{c.section_no}</td>
                          <td>{slot(c)}</td>
                          <td>{c.room}</td>
                          <td>{c.instructor}</td>
                          <td>{c.credits}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </>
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
