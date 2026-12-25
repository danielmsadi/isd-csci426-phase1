import { time } from "../lib/format";

const WEEK = [["M", "Mon"], ["T", "Tue"], ["W", "Wed"], ["R", "Thu"], ["F", "Fri"]];
const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const COLORS = ["#2453d6", "#0d9488", "#9333ea", "#ea580c", "#db2777", "#0891b2", "#65a30d", "#c2410c"];

/** The same course keeps the same color in every list and calendar on the page. */
export const courseColor = (i) => COLORS[i % COLORS.length];

/** Weekly timetable, cut to the hours that have classes. items: [{ code, name, days, start_time, end_time, room }] */
export default function WeekCalendar({ items }) {
  const color = new Map(items.map((it, i) => [it.code, courseColor(i)]));
  const days = items.some((it) => it.days.includes("S")) ? [...WEEK, ["S", "Sat"]] : WEEK;
  const first = Math.floor(Math.min(...items.map((it) => toMin(it.start_time))) / 60);
  const last = Math.max(first + 5, Math.ceil(Math.max(...items.map((it) => toMin(it.end_time))) / 60));
  const hours = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const at = (minutes) => `${((minutes - first * 60) / ((last - first) * 60)) * 100}%`;
  return (
    <div className="calendar" role="group" aria-label="Weekly schedule" style={{ "--days": days.length, "--hours": last - first }}>
      <div className="cal-head">
        <span />
        {days.map(([, label]) => <span key={label}>{label}</span>)}
      </div>
      <div className="cal-body">
        <div className="cal-hours">
          {hours.map((h) => <span key={h} style={{ top: at(h * 60) }}>{h <= 12 ? h : h - 12}{h < 12 ? "am" : "pm"}</span>)}
        </div>
        {days.map(([d]) => (
          <div key={d} className="cal-col">
            {hours.map((h) => <i key={h} style={{ top: at(h * 60) }} />)}
            {items.filter((it) => it.days.includes(d)).map((it) => (
              <div
                key={it.code}
                className="cal-block"
                style={{ top: at(toMin(it.start_time)), height: `calc(${at(toMin(it.end_time))} - ${at(toMin(it.start_time))})`, "--c": color.get(it.code) }}
                title={`${it.code} ${it.name} · ${time(it.start_time)}–${time(it.end_time)}`}
              >
                <strong>{it.name}</strong>
                <span>{time(it.start_time)}{it.room && <span className="cal-room"> · {it.room}</span>}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
