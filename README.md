# LIU University Portal with an AI Advisor

**CSCI426 Advanced Web Programming · Phase 2 · Daniel Msadi**

A full-stack web application that automates a university's daily work. Visitors browse the schools, 65 programs and 977 courses and **sign up online to apply**. The admissions office accepts applicants, who then become students. Students register for courses, follow their grades, degree progress and tuition, and plan their studies with an **AI academic advisor**. The registrar and finance office run everything from an **admin dashboard**.

| | |
|---|---|
| **Website** | https://liu.961scale.com |
| **Website (GitHub Pages copy)** | https://danielmsadi.github.io/isd-csci426-phase1/ |
| **Source code** | https://github.com/danielmsadi/isd-csci426-phase1 |

![AI advisor](docs/screenshots/ai-advisor.png)

## How it meets the Phase 2 requirements

| Requirement | Where |
|---|---|
| Node.js backend | Express 5 REST API in `server/` |
| CRUD on PostgreSQL | 18 related tables in `server/src/db/schema.sql`. Create, read, update and delete for students, courses, sections, semesters, instructors, enrollments, payments, requests, announcements, applications and staff (`server/src/routes/admin.js`, `student.js`) |
| Login / Signup | `POST /api/auth/login`, `POST /api/auth/signup` (the **Apply online** page `/apply`), first-admin `/setup` |
| Role-based access control | Three roles: `applicant`, `student` and `admin`. `requireRole()` in `server/src/middleware/auth.js` guards `/api/applicant`, `/api/student` and `/api/admin` |
| Related entities | users → students → enrollments → sections → courses → programs → schools, plus applications, payments and requests (foreign keys, cascades, CHECK constraints, unique keys, indexes, and a PL/pgSQL trigger) |
| Validation and error handling | zod schemas with field-by-field messages, database constraints, and one error handler that answers 400/401/403/404/409 with clear messages |
| Bonus: email notifications | `server/src/services/mail.js`: application received, admission decision, request decision, grade published, payment received |
| Bonus: admin and user dashboards | `/admin` and `/student` |
| Deployment | Frontend on **GitHub Pages** (`.github/workflows/pages.yml`), backend and PostgreSQL on an **Ubuntu server (Oracle Cloud)** with Docker and HTTPS (`deploy/`) |
| Version control | Git history on GitHub, with tests running on every push (`.github/workflows/tests.yml`) |

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React 19, React Router 7, Vite, Lucide icons, hand-written CSS |
| Backend | Node.js 22+, Express 5, zod validation, JWT sessions (cookie or Bearer token), bcrypt, Helmet, rate limiting |
| Database | PostgreSQL through `pg`. With no database configured, PGlite (PostgreSQL embedded in Node) runs instead, so nothing needs to be installed |
| Email | nodemailer (any SMTP server, for example Gmail) |
| AI | Claude Haiku 5.5 through OpenRouter, or the Claude API directly with `@anthropic-ai/sdk` (optional, with a rules-based fallback) |
| Tests | `node:test` + supertest (35 tests) |

## Setup

Requirements: **Node.js 22.13 or newer**. PostgreSQL is optional.

```bash
git clone https://github.com/danielmsadi/isd-csci426-phase1.git
cd isd-csci426-phase1
npm run setup      # install packages, create the tables and load the official catalog
npm run dev        # API on http://localhost:4000 and website on http://localhost:5173
```

**Using your own PostgreSQL (for example PostgreSQL 18 with pgAdmin on Windows):**

1. In pgAdmin, right-click **Databases → Create → Database…** and name it `university`.
2. Copy `.env.example` to `server/.env` and set
   `DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/university`
3. Run `npm run setup` (or `npm run demo`). The tables appear in pgAdmin under *university → Schemas → public → Tables*.

Without `DATABASE_URL`, the data is kept in `server/data/pgdata` by the embedded PostgreSQL engine.

**First run:** open http://localhost:5173/login. A new system redirects to **/setup**, where you create the first administrator. Then add a semester, instructors and sections in the admin portal. Students either apply on **/apply** and are accepted under **Applications**, or are created under **Students**.

**Demo data (for the presentation):**

```bash
npm run demo       # WIPES the database and loads sample students, sections, grades and payments
npm run demo:students   # then: adds about 2,400 sample students so sections are not empty (changes nothing else)
```

Logins: `admin@liu.edu.lb` / `Admin@1234`, `student@liu.edu.lb` / `Student@1234`, `maya@liu.edu.lb` / `Student@1234` (a student with a financial hold). These are for your own computer only: an online server gets its own passwords (see Deployment).

**Optional settings** in `server/.env` (see `.env.example`): `OPENROUTER_API_KEY` or `ANTHROPIC_API_KEY` for the AI advisor (`ADVISOR_MODEL` picks another model), and `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` to really send emails. Without SMTP settings, emails are printed in the server console.

Other commands:

```bash
npm test           # API and business-rule tests
npm run build      # build the React app
npm start          # API + built website from one process on :4000
npm run backup     # write every table to a dated JSON file in server/data/backups/
```

## Features

**Public website:** home page, schools, program finder, program pages with the term-by-term study plan, searchable course catalog, admissions, tuition and fees, campuses, and **online application (sign-up)**.

**Applicant:** sees the application status and decision and gets an email when it is decided.

Both portals follow one rule: each page opens on the one thing that matters, and the details stay folded until you ask for them.

**Student portal:** home (your next step, GPA, credits, balance, courses and dates), AI advisor, registration (your courses with their section, time and room; recommended courses with one-click "Add all"; a section picker with live checks for prerequisites, time clashes, seats, credit limit and holds; and dropping), week and list timetable, grades with a printable transcript, degree (graduation planner, study plan and requirements), payments (installments, penalties, receipts), requests (change of major, course override, financial aid) and profile.

**Admin portal:** home (what is waiting for review, quick actions), applications (admit or reject), requests, students (create, edit, suspend, aid, reset password), courses, sections, gradebook (draft and publish), cashier payments, announcements, and settings (semesters, instructors, administrators, activity log).

## Screenshots

| Apply online (sign-up) | Application status |
|---|---|
| ![](docs/screenshots/signup.png) | ![](docs/screenshots/applicant-status.png) |
| **Admin: applications** | **Admin dashboard** |
| ![](docs/screenshots/admin-applications.png) | ![](docs/screenshots/admin-dashboard.png) |
| **Student dashboard** | **Registration** |
| ![](docs/screenshots/student-dashboard.png) | ![](docs/screenshots/registration.png) |

## Deployment

**Backend and database on an Ubuntu server** (for example Oracle Cloud's free server, ARM or AMD)

`deploy/` runs three containers: PostgreSQL, the API, and Caddy, which gets the HTTPS certificate by itself.

1. In the domain's DNS settings, add an **A record** (for example `liu`) that points to the server's public IP address.
2. In Oracle Cloud, open the instance's subnet → **Security List** → **Add Ingress Rules**: source `0.0.0.0/0`, protocol TCP, destination ports `80,443`.
3. On the server:

   ```bash
   git clone https://github.com/danielmsadi/isd-csci426-phase1.git
   cd isd-csci426-phase1
   sudo bash deploy/setup.sh
   ```

   It asks for the domain, an optional OpenRouter or Claude API key, and the administrator and demo student passwords, then loads the demo data. Passwords and keys stay on the server.

On a server that already runs other systems, use `sudo bash deploy/setup.sh --shared`. It installs nothing on the server and leaves the existing web server alone: only this project's containers start, on `127.0.0.1:4100`, and the script prints the site entry to add to the existing web server.

To update later: `git pull && sudo bash deploy/setup.sh` (the data is kept). To start the demo data again from zero: `sudo bash deploy/setup.sh --reload-demo`. To fill the demo sections with more sample students, without touching what is there: `cd deploy && sudo docker compose exec -T api node server/src/db/demo-students.js`. Backup: `cd deploy && sudo docker compose exec -T db pg_dump -U liu university > ~/backup.sql`.

`render.yaml` is an alternative that runs the same backend on Render.

**Frontend on GitHub Pages**
1. In the repository, go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
2. Under **Settings → Secrets and variables → Actions → Variables**, set `API_URL` if the backend's address is not `https://liu.961scale.com`.
3. Every push to `main` builds the site and publishes it at `https://danielmsadi.github.io/isd-csci426-phase1/`.

## More documentation

- [docs/architecture.md](docs/architecture.md): architecture, database diagram, roles and business rules
- `docs/research/`: how the official catalog was extracted from the university's program PDFs
