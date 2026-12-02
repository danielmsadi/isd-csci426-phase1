# ISD — University Portal with an AI Advisor

**CSCI426 Information System Development · Daniel Msadi**

A full university website and management system: a public site (schools, 65 programs, 977 courses, admissions, tuition), a **student portal** (registration, schedule, grades, degree audit, finance, requests) with an **AI academic advisor**, and an **admin portal** for the registrar and finance office.

![AI advisor](docs/screenshots/ai-advisor.png)

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React 19, React Router 7, Vite, Lucide icons, hand-written CSS design system |
| Backend | Node.js 22+, Express 5, zod validation, JWT cookie sessions, bcrypt |
| Database | SQLite (built-in `node:sqlite`, no install needed) |
| AI | Claude API via `@anthropic-ai/sdk` (optional, with a rules-based fallback) |
| Tests | `node:test` + supertest |

## Run it

Requirements: **Node.js 22.13 or newer**.

```bash
npm run setup      # install everything, create the database and load the official catalog
npm run dev        # API on :4000 and website on http://localhost:5173
```

### First run (a real installation)

The system starts with **no invented records**. Only the official catalog is loaded: 5 schools, 65 programs, 977 courses, prerequisites, study plans and the published tuition rates. Everything else is entered by the university:

1. Open http://localhost:5173/login. A fresh system redirects to **/setup**, where you create the first administrator account. The page locks itself once an administrator exists. (Or set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `server/.env` before `npm run setup`.)
2. **Settings → Semesters**: create the semester with its real dates, registration window, drop deadline and installment due dates. The first one becomes the current semester.
3. **Settings → Instructors**: add the faculty.
4. **Sections**: open the sections for the semester (days, times, rooms, instructors, capacity).
5. **Students**: create student accounts. Each gets a student ID, a university email and a temporary password to hand over.
6. Optional, for existing students: create the earlier semesters and their sections, add the students in the **Gradebook** and enter their grades so their transcript and degree audit are complete.
7. **Settings → Administrators**: add registrar and finance staff.

From then on students register, pay, submit requests and use the AI advisor, and the office records payments, grades and decisions.

### Demo data (presentations only)

```bash
npm run demo       # WIPES the database and fills it with generated sample people and records
```

This is never needed for a real deployment. It creates `admin@liu.edu.lb` / `Admin@1234`, `student@liu.edu.lb` / `Student@1234` and `maya@liu.edu.lb` / `Student@1234` (a student with a financial hold) plus about 140 generated students. To go back to a clean system, delete `server/data/university.db` and run `npm run setup` again.

To turn on the Claude-powered advisor, copy `.env.example` to `server/.env` and set `ANTHROPIC_API_KEY`. Without it the advisor answers with the built-in rules, still from the student's real record.

Other commands:

```bash
npm test           # API and business-rule tests
npm run build      # build the React app
npm start          # serve API + built website from one process on :4000
npm run backup     # write a dated copy of the database to server/data/backups/
```

## Features

**Public website:** home page, schools, program finder with filters, program pages with the term-by-term study plan and full curriculum, searchable course catalog, admissions, tuition and fees, campuses.

**Student portal**
- Dashboard with GPA, degree progress, balance, this semester's courses and important dates
- **AI Advisor**: chat in English about your record; knows your fastest path to graduation
- **Graduation planner**: a term-by-term plan to the earliest possible graduation, built from prerequisite chains, the terms each course is offered (Fall / Spring / Summer) and credit limits, with or without summers
- **Recommended registration**: the exact clash-free sections to take this semester, with one-click "Register all"
- Registration with live checks (prerequisites, time clashes, seats, credit limit, holds) and a week preview
- Weekly timetable, transcript with term GPA, degree audit against the study plan
- Finance: tuition, aid, four installments, late penalties, receipts
- Requests: change of major, course override, financial aid
- Profile and password change

**Admin portal:** first-run setup, dashboard, students (create, edit, suspend, aid, registration override, reset password), course catalog, sections per semester (rooms clash-checked), gradebook (add students, draft and publish), request approvals, cashier payments, announcements, settings (semesters, instructors, administrator accounts, activity log of every grade, payment, decision and account change).

## Data

| Data | Where it comes from |
|---|---|
| Schools, programs, credits, courses, prerequisites, study plans | Official program PDFs, extracted into `server/src/db/data/` and loaded by `server/src/db/catalog.js` |
| Tuition per credit, university fees, campuses, contacts, admission requirements | The university's public website (sources in `docs/research/public-sources.md`) |
| Semesters, instructors, sections, students, grades, payments, requests, announcements | Entered by the university's staff in the admin portal |

The extraction scripts and audit reports are in `docs/research/`. The generated sample data lives only in `server/src/db/demo.js` and is loaded only by `npm run demo`.

See **[docs/architecture.md](docs/architecture.md)** for the architecture, the database diagram and the business rules.

## Screenshots

| Student dashboard | Registration |
|---|---|
| ![](docs/screenshots/student-dashboard.png) | ![](docs/screenshots/registration.png) |
| **Admin dashboard** | **Program page** |
| ![](docs/screenshots/admin-dashboard.png) | ![](docs/screenshots/program-page.png) |

## Deploying

The app is one Node process with a SQLite file, so it needs a host with a persistent disk. Serverless hosts such as Vercel do not keep the database file.

**Render (ready-made):** the repository includes `render.yaml`. In Render choose **New → Blueprint**, connect this GitHub repository and confirm. It builds the site, generates `JWT_SECRET`, mounts a 1 GB disk for the database and checks `/api/health`. When it is live, open `https://<your-app>.onrender.com/setup` once to create the first administrator. Add `ANTHROPIC_API_KEY` in the service's Environment tab to enable Claude in the advisor.

**Keeping an existing Vercel URL:** `vercel.json` builds the website on Vercel and forwards every `/api` request to the Render service at `https://liu-portal.onrender.com`, so sign-in cookies keep working on the Vercel address. If Render gives the service a different address, change that one line in `vercel.json`.

**Any other server or VPS:** run `npm ci --include=dev && npm run build`, then `npm start` with `NODE_ENV=production`, `JWT_SECRET` and `DATABASE_FILE` set (and optionally `ANTHROPIC_API_KEY`). Schedule `npm run backup` daily (cron or Task Scheduler) and copy the backups off the server.
