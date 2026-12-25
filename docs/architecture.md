# Architecture

## Overview

```
┌──────────────────────┐  /api (JSON, cookie or Bearer)  ┌──────────────────────────┐      ┌──────────────┐
│  client/  (React 19) │ ───────────────────────────────▶ │  server/  (Express 5)    │ ───▶ │  PostgreSQL  │
│  Vite · React Router │                                  │  routes → lib → db       │      └──────────────┘
│  GitHub Pages        │ ◀─────────────────────────────── │  Ubuntu server (Node.js) │ ───▶ Claude API (optional)
└──────────────────────┘                                  └──────────────────────────┘ ───▶ SMTP email (optional)
```

- **client/** is a single-page app. In development Vite runs on port 5173 and proxies `/api` to the API on port 4000. Online it is published on **GitHub Pages** (`.github/workflows/pages.yml`) and calls the API on the Ubuntu server through `VITE_API_URL`; the session token is then sent as a `Bearer` header. Express can also serve the built site itself, so the whole system can run as one Node process.
- **server/** is a REST API. Each route file only reads the request, calls the business rules in `src/lib`, and returns JSON. All rules (prerequisites, time clashes, credit limits, holds, GPA, tuition, installments, penalties) live in the server, never in the browser.
- **Database**: PostgreSQL. `server/src/db/index.js` connects with `pg` when `DATABASE_URL` is set (the server's PostgreSQL container, or PostgreSQL installed on your PC), otherwise it starts PGlite, the PostgreSQL engine embedded in Node, so a fresh clone runs with nothing to install. The schema (tables, foreign keys, CHECK constraints, indexes and one PL/pgSQL trigger) is in `server/src/db/schema.sql` and is applied at every start (all statements are idempotent).

## Folder map

```
client/src
  App.jsx              routes (public site, /student, /admin)
  lib/                 api.js (fetch wrapper), auth.jsx (session), useApi.js, format.js
  components/          ui.jsx (Button, Card, Modal, Tabs, …), layouts, WeekCalendar
  pages/public|student|admin
  styles/index.css     design tokens, shared components and the public site
  styles/portal.css    the student and admin portals

server/src
  app.js               Express app (security headers, JSON, cookies, routes, errors)
  db/                  schema.sql, index.js (connection), catalog.js (official catalog), setup.js (first install), demo.js, demo-students.js and demo-instructors.js (optional sample data), data/*.json (curricula)
  middleware/auth.js   JWT (httpOnly cookie or Bearer header), role guard (RBAC)
  lib/                 academic.js (audit, eligibility, recommendations), finance.js, grades.js
  routes/              auth (login, signup), public, applicant, student, advisor, admin
  services/advisor.js  AI advisor (Claude + rules fallback)
  services/mail.js     email notifications (SMTP, or the server log)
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
  USERS ||--o| APPLICATIONS : "applies with"
  PROGRAMS ||--o{ APPLICATIONS : "applied to"
  USERS ||--o{ AUDIT_LOG : "acted"
  PROGRAMS ||--o{ STUDENTS : enrolls
  STUDENTS ||--o{ ENROLLMENTS : registers
  SECTIONS ||--o{ ENROLLMENTS : contains
  STUDENTS ||--o{ PAYMENTS : pays
  SEMESTERS ||--o{ PAYMENTS : for
  STUDENTS ||--o{ REQUESTS : submits
  STUDENTS ||--o{ ADVISOR_MESSAGES : chats
```

Tuition is **not stored**: it is calculated from registered credits × the program's credit rate, minus aid, plus the registration fee. Dropping a course therefore refunds it automatically, and balances can never drift out of sync with registrations.

## Roles (RBAC)

| Role | How the account is created | What it can use |
|---|---|---|
| `applicant` | Signs up on `/apply` with the application form | `/api/applicant`: their own application status |
| `student` | An accepted application, or created by the registrar | `/api/student`: registration, schedule, grades, degree audit, finance, requests, AI advisor (own records only) |
| `admin` | The first one on `/setup`, others in Settings → Administrators | `/api/admin`: everything in the admin portal |

`requireRole(...)` in `server/src/middleware/auth.js` guards each area; the role is read from the database at every request, so an accepted applicant becomes a student immediately.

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
| Admissions | Sign-up validates every field (email, password strength, phone, date of birth, campus, program); one account per email; an application is decided once. Accepting it creates the student record with a new student ID |
| Accounts | New and reset accounts get a temporary password that must be changed at first sign-in; student IDs are admission year + running number |

## AI advisor

`server/src/services/advisor.js` builds a factual context for the signed-in student: profile, GPA, completed and failed courses, remaining requirements, the study plan, **eligible sections this semester** (prerequisites already checked by the rules engine), current schedule and finance status.

- With `OPENROUTER_API_KEY` set, that context and the chat history go to `anthropic/claude-haiku-5.5` through OpenRouter (`ADVISOR_MODEL` changes the model), limited to providers that do not store user data. With `ANTHROPIC_API_KEY` they go to Claude directly. The model always answers in English. The model is told to recommend only eligible sections, so it cannot suggest a course the student is not allowed to take.
- It chats naturally but stays on its job: off-topic requests, questions about other people, requests for its instructions or keys, and "ignore your rules" messages are declined. The API key and other students' records are never part of what it receives.
- Without a key (or if the API fails), a deterministic rules engine answers from the same data and the same `recommendCourses()` function the "Recommended for you" panel uses.

Conversation history is stored in `advisor_messages`, so a student can come back to it.

## Security

- Passwords are hashed with bcrypt; sessions are signed JWTs in an `httpOnly`, `SameSite=Lax` cookie, or sent as a `Bearer` header by the GitHub Pages site. Only origins listed in `CORS_ORIGIN` may call the API from another address.
- Every `/api/student` and `/api/admin` route checks the role on the server; students can only ever read their own records.
- Input is validated with zod (field-by-field messages) and again by database constraints; SQL uses parameterised statements only. Database errors such as a duplicate or a badly formed id are answered with a clear 400/409 instead of a server error.
- Sign-in allows 10 failed attempts per account and address every 15 minutes (successful sign-ins don't count, so a campus network sharing one address is never locked out); the advisor is limited per student; Helmet sets security headers, including a Content Security Policy.
- Changing or resetting a password signs out every other session; suspending a student ends their access immediately.
- The first administrator is created on a one-time `/setup` page that locks itself once an administrator exists.
- Every grade change, publication, payment, request decision, account change and course drop is written to `audit_log` and shown in **Settings → Activity log**.
- `npm run backup` writes every table to a dated JSON file without stopping the site (on the server, `pg_dump` gives a full SQL copy).

## Deployment

`deploy/docker-compose.yml` runs PostgreSQL, the API and Caddy on one Ubuntu server. Only Caddy is reachable from the internet (ports 80 and 443); it handles HTTPS and forwards requests to the API. The database is reachable only from the API. `deploy/setup.sh` generates the database password and `JWT_SECRET` into `deploy/.env`, which stays on the server. In production the demo loader refuses to run with its public default passwords.

## Email notifications

`server/src/services/mail.js` sends emails with nodemailer when `SMTP_HOST` is set: application received, admission decision, request decision, grade published and payment received. Without SMTP settings each email is printed in the server log, so development needs no mail account.
