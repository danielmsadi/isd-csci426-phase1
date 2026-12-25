export const money = (n) =>
  n === null || n === undefined
    ? "—"
    : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(n);

export const date = (iso, opts = { day: "numeric", month: "short", year: "numeric" }) =>
  iso ? new Date(iso.length === 10 ? `${iso}T00:00:00` : iso.replace(" ", "T")).toLocaleDateString("en-GB", opts) : "—";

const DAY_NAMES = { M: "Mon", T: "Tue", W: "Wed", R: "Thu", F: "Fri", S: "Sat" };
export const days = (letters = "") => [...letters].map((d) => DAY_NAMES[d]).join(", ");

export const time = (t) => {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

export const slot = (s) => `${days(s.days)} · ${time(s.start_time)}–${time(s.end_time)}`;

export const fullName = (p) => `${p.first_name ?? p.firstName} ${p.last_name ?? p.lastName}`;

export const initials = (name = "") =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

export const REQUEST_LABELS = {
  major_change: "Change of major",
  course_override: "Course override",
  financial_aid: "Financial aid",
};

export function requestSummary(r) {
  const d = r.details || {};
  if (r.type === "major_change") return `Move to ${d.programName}`;
  if (r.type === "course_override") return `${d.courseCode} · ${d.courseName}`;
  return d.approvedPercent ? `${d.approvedPercent}% approved (asked ${d.percent}%)` : `${d.percent}% requested`;
}

export const gradeTone = (letter) =>
  !letter ? "neutral" : letter.startsWith("A") ? "success" : letter.startsWith("B") ? "info" : letter === "F" ? "danger" : "warning";

/** Today's date in Lebanon, as YYYY-MM-DD, to compare with the dates the API sends. */
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Beirut" }).format(new Date());

export const shortDate = (iso) => date(iso, { day: "numeric", month: "short" });

export const greeting = () => {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
};

export const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
