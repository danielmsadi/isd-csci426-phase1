import { slot } from "../lib/format";
import { courseColor } from "./WeekCalendar";

/** Registered courses, one line each: what it is and when it meets. */
export default function CourseList({ courses, detailed = false, action }) {
  return (
    <ul className="rows">
      {courses.map((c, i) => (
        <li key={c.id ?? c.code}>
          <span className="course-bar" style={{ "--c": courseColor(i) }} />
          <div className="grow">
            <strong>{c.name}</strong>
            <p className="muted small">{slot(c)}{detailed && c.room ? ` · ${c.room}` : ""}</p>
            {detailed && <p className="muted small">{c.code} · Section {c.section_no} · {c.instructor || "Instructor TBA"} · {c.credits} credits</p>}
          </div>
          {action?.(c)}
        </li>
      ))}
    </ul>
  );
}
