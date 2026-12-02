# Architecture

## Overview

```
┌──────────────────────┐   /api (JSON, cookie session)   ┌──────────────────────────┐
│  client/  (React 19) │ ───────────────────────────────▶ │  server/  (Express 5)    │
│  Vite · React Router │                                  │  routes → lib → SQLite   │
│  one CSS design sys. │ ◀─────────────────────────────── │  services/advisor.js ──▶ Claude API (optional)
└──────────────────────┘                                  └──────────────────────────┘
```

- **client/** is a single-page app. In development Vite runs on port 5173 and proxies `/api` to the API on port 4000. In production `npm run build` creates `client/dist`, and Express serves it, so the whole system runs as one Node process.
- **server/** is a REST API. Each route file only reads the request, calls the business rules in `src/lib`, and returns JSON. All rules (prerequisites, time clashes, credit limits, holds, GPA, tuition, installments, penalties) live in the server, never in the browser.
- **Database**: SQLite through Node's built-in `node:sqlite` driver, so there is nothing to install. The schema is in `server/src/db/schema.sql`.

## Folder map

```
client/src
  App.jsx              routes (public site, /student, /admin)
  lib/                 api.js (fetch wrapper), auth.jsx (session), useApi.js, format.js
  components/          ui.jsx (Button, Card, Modal, Tabs, …), layouts, WeekCalendar
  pages/public|student|admin
  styles/index.css     design tokens + every component style

server/src
  app.js               Express app (security headers, JSON, cookies, routes, errors)
  db/                  schema.sql, index.js (connection), catalog.js (official catalog), setup.js (first install), demo.js (optional sample data), data/*.json (curricula)
  middleware/auth.js   JWT in an httpOnly cookie, role guard
  lib/                 academic.js (audit, eligibility, recommendations), finance.js, grades.js
  routes/              auth, public, student, advisor, admin
  services/advisor.js  AI advisor (Claude + rules fallback)
server/test            API + rules tests (node:test + supertest)
```

## Data model

```mermaid
erDiagram
  SCHOOLS ||--o{ PROGRAMS : offers
  PROGRAMS ||--o{ PROGRAM_COURSES : requires
  PROGRAMS ||--o{ PROGRAM_PLAN : "study plan"
  COURSES ||--o{ PROGRAM_COURSES : "belongs to"
  COURSES ||--o{ COURSE_PREREQUISITES : has
  COURSES ||--o{ SECTIONS : "taught as"
  SEMESTERS ||--o{ SECTIONS : schedules
  INSTRUCTORS ||--o{ SECTIONS : teaches
  USERS ||--o| STUDENTS : "is a"
  PROGRAMS ||--o{ STUDENTS : enrolls
  STUDENTS ||--o{ ENROLLMENTS : registers
  SECTIONS ||--o{ ENROLLMENTS : contains
  STUDENTS ||--o{ PAYMENTS : pays
  SEMESTERS ||--o{ PAYMENTS : for
  STUDENTS ||--o{ REQUESTS : submits
  STUDENTS ||--o{ ADVISOR_MESSAGES : chats
```

Tuition is **not stored**: it is calculated from registered credits × the program's credit rate, minus aid, plus the registration fee. Dropping a course therefore refunds it automatically, and balances can never drift out of sync with registrations.

## Business rules (server-enforced)

| Area | Rule |
|---|---|
| Registration | Only inside the semester's registration window; active accounts only |
| | Course must be in the student's curriculum, unless a course-override request was approved |
| | Prerequisites from the curriculum must be passed |
| | No time clash, no full sections, no duplicate course, no re-taking a passed course (failed courses can be retaken) |
| | Credit total must stay within the semester's maximum |
| Drops | Allowed until the drop deadline; tuition is fully reversed |
| Grades | Coursework 30% · Midterm 30% · Final 40% → letter grade and points; students see grades only after publishing |
| GPA | Credit-weighted; a retaken course replaces the earlier attempt |
| Finance | Four equal installments per semester; $20 penalty per overdue installment |
| | The per-credit rate and aid % are frozen on each registration, so a later change of major, rate or aid never rewrites a past semester's bill |
| | Overpayment after a drop is shown as a refund due |
| Dates | Deadlines and due dates use the university's calendar day (`TIME_ZONE`, default Asia/Beirut) |
| Graduation plan | Remaining courses are placed term by term, each only after its prerequisites and only in a term it is offered in (from the official study plans; editable per course). Courses heading the longest prerequisite chains and courses offered in one term only go first. Limits: the semester's own, else 18 (Fall/Spring) and 9 (Summer) |
| Holds | Any overdue amount blocks registration (unless the admin sets an override) and hides grades |
| Requests | Approved aid changes the aid % for the current semester onward; approved major change moves the student to the new program |
| Accounts | New and reset accounts get a temporary password that must be changed at first sign-in; student IDs are admission year + running number |

## AI advisor

`server/src/services/advisor.js` builds a factual context for the signed-in student: profile, GPA, completed and failed courses, remaining requirements, the study plan, **eligible sections this semester** (prerequisites already checked by the rules engine), current schedule and finance status.

- With `ANTHROPIC_API_KEY` set, that context and the chat history go to Claude (`claude-opus-5-5`), which always answers in English. The model is told to recommend only eligible sections, so it cannot suggest a course the student is not allowed to take.
- Without a key (or if the API fails), a deterministic rules engine answers from the same data and the same `recommendCourses()` function the "Recommended for you" panel uses.

Conversation history is stored in `advisor_messages`, so a student can come back to it.

## Security

- Passwords are hashed with bcrypt; sessions are signed JWTs in an `httpOnly`, `SameSite=Lax` cookie.
- Every `/api/student` and `/api/admin` route checks the role on the server; students can only ever read their own records.
- Input is validated with zod; SQL uses parameterised statements only.
- Sign-in allows 10 failed attempts per account and address every 15 minutes (successful sign-ins don't count, so a campus network sharing one address is never locked out); the advisor is limited per student; Helmet sets security headers, including a Content Security Policy.
- Changing or resetting a password signs out every other session; suspending a student ends their access immediately.
- The first administrator is created on a one-time `/setup` page that locks itself once an administrator exists.
- Every grade change, publication, payment, request decision, account change and course drop is written to `audit_log` and shown in **Settings → Activity log**.
- `npm run backup` writes a consistent copy of the live database (`VACUUM INTO`) without stopping the site.
