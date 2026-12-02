import { time } from "../lib/format";

const DAYS = [["M", "Mon"], ["T", "Tue"], ["W", "Wed"], ["R", "Thu"], ["F", "Fri"]];
const START = 8 * 60;
const END = 18 * 60;
const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const COLORS = ["#2563eb", "#0d9488", "#9333ea", "#ea580c", "#db2777", "#0891b2", "#65a30d", "#c2410c"];

/** Weekly timetable. items: [{ code, name, days, start_time, end_time, room, preview? }] */
export default function WeekCalendar({ items }) {
  const color = new Map(items.map((it, i) => [it.code, COLORS[i % COLORS.length]]));
  const hours = Array.from({ length: (END - START) / 60 + 1 }, (_, i) => 8 + i);
  return (
    <div className="calendar" role="table" aria-label="Weekly schedule">
      <div className="cal-head">
        <span />
        {DAYS.map(([, label]) => <span key={label}>{label}</span>)}
      </div>
      <div className="cal-body">
        <div className="cal-hours">
          {hours.map((h) => <span key={h} style={{ top: `${((h * 60 - START) / (END - START)) * 100}%` }}>{h <= 12 ? h : h - 12}{h < 12 ? "am" : "pm"}</span>)}
        </div>
        {DAYS.map(([d]) => (
          <div key={d} className="cal-col">
            {hours.map((h) => <i key={h} style={{ top: `${((h * 60 - START) / (END - START)) * 100}%` }} />)}
            {items
              .filter((it) => it.days.includes(d))
              .map((it) => {
                const top = ((toMin(it.start_time) - START) / (END - START)) * 100;
                const height = ((toMin(it.end_time) - toMin(it.start_time)) / (END - START)) * 100;
                return (
                  <div
                    key={it.code + d}
                    className={`cal-block ${it.preview ? "is-preview" : ""}`}
                    style={{ top: `${top}%`, height: `${height}%`, "--c": color.get(it.code) }}
                    title={`${it.code} ${it.name}`}
                  >
                    <strong>{it.code}</strong>
                    <span>{time(it.start_time)}</span>
                    {it.room && <span className="cal-room">{it.room}</span>}
                  </div>
                );
              })}
          </div>
        ))}
      </div>
    </div>
  );
}
