-- ISD University Portal — relational schema (SQLite)
-- Tables are grouped by domain: academics, people, registration, finance, services.

PRAGMA foreign_keys = ON;

-- ───────────── Academic catalogue ─────────────
CREATE TABLE IF NOT EXISTS schools (
  id             TEXT PRIMARY KEY,
  name           TEXT NOT NULL,
  short_name     TEXT NOT NULL,
  description    TEXT,
  disciplines    TEXT,
  rate_undergrad REAL,          -- USD per credit
  rate_graduate  REAL
);

CREATE TABLE IF NOT EXISTS programs (
  id          TEXT PRIMARY KEY,
  school_id   TEXT NOT NULL REFERENCES schools(id),
  name        TEXT NOT NULL,
  degree      TEXT,
  level       TEXT NOT NULL CHECK (level IN ('Undergraduate','Graduate','Diploma')),
  credits     INTEGER NOT NULL,
  credit_rate REAL NOT NULL,    -- USD per credit for this program
  description TEXT
);

CREATE TABLE IF NOT EXISTS courses (
  code        TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  credits     INTEGER NOT NULL,
  department  TEXT NOT NULL,
  description TEXT,
  offered_terms TEXT NOT NULL DEFAULT 'Fall,Spring'  -- terms the course is normally offered in
);

CREATE TABLE IF NOT EXISTS course_prerequisites (
  course_code TEXT NOT NULL REFERENCES courses(code) ON DELETE CASCADE,
  prereq_code TEXT NOT NULL REFERENCES courses(code) ON DELETE CASCADE,
  PRIMARY KEY (course_code, prereq_code)
);

CREATE TABLE IF NOT EXISTS program_courses (
  program_id  TEXT NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  course_code TEXT NOT NULL REFERENCES courses(code),
  category    TEXT NOT NULL,
  PRIMARY KEY (program_id, course_code)
);

-- Recommended study plan (term by term) for each program
CREATE TABLE IF NOT EXISTS program_plan (
  id          INTEGER PRIMARY KEY,
  program_id  TEXT NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  term_no     INTEGER NOT NULL,
  term_label  TEXT NOT NULL,
  course_code TEXT REFERENCES courses(code),  -- NULL for elective placeholders
  title       TEXT NOT NULL,
  credits     INTEGER NOT NULL
);

-- ───────────── People ─────────────
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('student','admin')),
  first_name    TEXT NOT NULL,
  last_name     TEXT NOT NULL,
  phone         TEXT,
  must_change_password INTEGER NOT NULL DEFAULT 0,  -- set for temporary passwords
  session_version      INTEGER NOT NULL DEFAULT 0,  -- bumped to sign out every device
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS semesters (
  id                 INTEGER PRIMARY KEY,
  name               TEXT NOT NULL UNIQUE,
  start_date         TEXT NOT NULL,
  end_date           TEXT NOT NULL,
  registration_start TEXT NOT NULL,
  registration_end   TEXT NOT NULL,
  drop_deadline      TEXT NOT NULL,
  min_credits        INTEGER NOT NULL DEFAULT 12,
  max_credits        INTEGER NOT NULL DEFAULT 19,
  installment_1      TEXT NOT NULL,
  installment_2      TEXT NOT NULL,
  installment_3      TEXT NOT NULL,
  installment_4      TEXT NOT NULL,
  term               TEXT NOT NULL DEFAULT 'Fall' CHECK (term IN ('Fall','Spring','Summer')),
  is_current         INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS students (
  user_id               INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  student_no            TEXT NOT NULL UNIQUE,
  program_id            TEXT NOT NULL REFERENCES programs(id),
  campus                TEXT NOT NULL,
  admission_semester_id INTEGER REFERENCES semesters(id),
  status                TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','graduated')),
  date_of_birth         TEXT,
  gender                TEXT,
  nationality           TEXT,
  address               TEXT,
  aid_percent           INTEGER NOT NULL DEFAULT 0 CHECK (aid_percent BETWEEN 0 AND 100),
  registration_override INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS instructors (
  id         INTEGER PRIMARY KEY,
  name       TEXT NOT NULL,
  email      TEXT NOT NULL UNIQUE,
  department TEXT NOT NULL
);

-- ───────────── Registration ─────────────
CREATE TABLE IF NOT EXISTS sections (
  id            INTEGER PRIMARY KEY,
  semester_id   INTEGER NOT NULL REFERENCES semesters(id),
  course_code   TEXT NOT NULL REFERENCES courses(code),
  section_no    TEXT NOT NULL,
  instructor_id INTEGER REFERENCES instructors(id),
  room          TEXT,
  days          TEXT NOT NULL,       -- e.g. 'MW', 'TR', 'F'
  start_time    TEXT NOT NULL,       -- 'HH:MM'
  end_time      TEXT NOT NULL,
  capacity      INTEGER NOT NULL CHECK (capacity > 0),
  status        TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed','cancelled')),
  UNIQUE (semester_id, course_code, section_no)
);

CREATE TABLE IF NOT EXISTS enrollments (
  id           INTEGER PRIMARY KEY,
  student_id   INTEGER NOT NULL REFERENCES students(user_id) ON DELETE CASCADE,
  section_id   INTEGER NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
  status       TEXT NOT NULL DEFAULT 'registered' CHECK (status IN ('registered','completed','dropped')),
  coursework   REAL,   -- 0-100, weight 30%
  midterm      REAL,   -- 0-100, weight 30%
  final        REAL,   -- 0-100, weight 40%
  letter_grade TEXT,
  grade_points REAL,
  published    INTEGER NOT NULL DEFAULT 0,
  credit_rate  REAL,      -- USD per credit, frozen when the student registers
  aid_percent  INTEGER,   -- financial aid %, frozen when the student registers
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (student_id, section_id)
);

-- ───────────── Finance ─────────────
CREATE TABLE IF NOT EXISTS payments (
  id          INTEGER PRIMARY KEY,
  student_id  INTEGER NOT NULL REFERENCES students(user_id) ON DELETE CASCADE,
  semester_id INTEGER NOT NULL REFERENCES semesters(id),
  amount      REAL NOT NULL CHECK (amount > 0),
  method      TEXT NOT NULL CHECK (method IN ('cash','card','bank transfer')),
  reference   TEXT,
  receipt_no  TEXT NOT NULL UNIQUE,
  recorded_by INTEGER REFERENCES users(id),
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ───────────── Services ─────────────
CREATE TABLE IF NOT EXISTS requests (
  id            INTEGER PRIMARY KEY,
  student_id    INTEGER NOT NULL REFERENCES students(user_id) ON DELETE CASCADE,
  type          TEXT NOT NULL CHECK (type IN ('major_change','course_override','financial_aid')),
  details       TEXT NOT NULL DEFAULT '{}',   -- JSON: target program, course code, requested percent
  reason        TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  decision_note TEXT,
  decided_by    INTEGER REFERENCES users(id),
  decided_at    TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS announcements (
  id         INTEGER PRIMARY KEY,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  audience   TEXT NOT NULL DEFAULT 'all' CHECK (audience IN ('all','students','public')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS advisor_messages (
  id         INTEGER PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(user_id) ON DELETE CASCADE,
  role       TEXT NOT NULL CHECK (role IN ('user','assistant')),
  content    TEXT NOT NULL,
  source     TEXT,     -- 'claude' or 'rules'
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_sections_semester ON sections(semester_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_student ON enrollments(student_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_section ON enrollments(section_id);
CREATE INDEX IF NOT EXISTS idx_payments_student ON payments(student_id);
CREATE INDEX IF NOT EXISTS idx_requests_status ON requests(status);
CREATE INDEX IF NOT EXISTS idx_requests_student ON requests(student_id);
CREATE INDEX IF NOT EXISTS idx_payments_semester ON payments(semester_id);
CREATE INDEX IF NOT EXISTS idx_sections_course ON sections(course_code);
CREATE INDEX IF NOT EXISTS idx_plan_program ON program_plan(program_id);
CREATE INDEX IF NOT EXISTS idx_advisor_student ON advisor_messages(student_id);

-- ───────────── Audit trail ─────────────
-- Who changed grades, money, accounts and decisions, and when.
CREATE TABLE IF NOT EXISTS audit_log (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action     TEXT NOT NULL,
  target     TEXT,
  details    TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at);
