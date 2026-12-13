# Classroom Backend Project

## Project Overview

English Land is an English classroom website built with an MVC structure and server-rendered pages. Students access their course books and classwork; teachers manage their assigned classes; administrators manage accounts and groups.

## Site Access

| Role | Access |
| --- | --- |
| Visitor | Public pages, including Courses and About Us |
| Student | Their classroom and course book, classwork submissions, and personal account settings |
| Teacher | Their groups, course books, student rosters, classwork publishing, and personal account settings |
| Admin | All groups, classwork publishing across groups, course books, personal settings, and the admin dashboard at `/admin-dashboard` |

Public Courses is available at `/courses`. Direct requests for Books or a dashboard return `401` when signed out. A signed-in user without the required dashboard role receives `403`. Both `/dashboard` and `/dashboard/admin-panel` redirect teachers to `/teacher-dashboard`. Account settings are at `/dashboard/settings`.

The admin Directory lists class groups, teachers, and students. Filter groups by level, group, or search text, and search teachers by name, email, or ID. The dashboard saves account creation, profile changes, role changes, group creation and editing, teacher assignments, and student moves. These operations use parameterized SQL, validation, and CSRF checks. Students require a group, teachers with assigned groups cannot be changed to another role, and the final admin account is protected.

The teacher dashboard loads the selected group's book and student roster. **Open classwork** opens that group's Activities page at `/classroom/:classId/activities`.

Each student belongs to one class group. Groups can share a level, such as `A1 Basic - Group A` and `A1 Basic - Group B`. Each group has a unique class code, one teacher, and one book. A teacher can teach multiple groups.

The catalogue includes covers for A1 through C2. **Open book** appears when a PDF is linked to a book. About Us shows fictional La Molina contact details at `/about#contact`.

## Technologies

- **Backend:** Node.js and Express
- **Views:** EJS
- **Styling:** Tailwind CSS
- **Database:** PostgreSQL, accessed with `pg` and SQL
- **File storage:** Supabase Storage for profile photos and book PDFs
- **Authentication:** Sessions and password hashing
- **Deployment:** Render

PostgreSQL stores book and user records, including paths to files in Supabase Storage.

Book PDFs are served through short-lived signed URLs. Store the files in a private Supabase bucket and set `SUPABASE_BOOKS_BUCKET` if its name differs from the default `book-pdfs`. Each book's `book_pdf_key` is the file path inside that bucket.

## Running Locally

Install Node.js, npm, and a PostgreSQL 18+ database with TLS available. The current profile-photo update query uses PostgreSQL 18's `RETURNING old` syntax. Then install dependencies:

```sh
npm ci
```

Create a local `.env` file with your own values. This file is ignored by Git.

```dotenv
NODE_ENV=development
PORT=3000
PGHOST=your-database-host
PGPORT=5432
PGDATABASE=your-database-name
PGUSER=your-database-user
PGPASSWORD=your-database-password
SESSION_SECRET=replace-with-a-long-random-secret
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SECRET_KEY=your-server-side-supabase-secret
SUPABASE_BOOKS_BUCKET=book-pdfs
```

Use the database owner account for schema setup and the current application connection. Several classwork tables have row-level security enabled without separate policies for other PostgreSQL roles; the app enforces access through its server-side queries. The current `pg` pool requires TLS even during development.

For a new database, follow Database Setup below. For an existing database, check which migrations have already been applied. Configure Supabase Storage separately, then start development:

```sh
npm run dev
```

The Express server runs at `http://localhost:3000`. BrowserSync runs at `http://localhost:3001` and proxies port 3000; its control UI uses port 3002. The development script watches views, public files, server code, and CSS. Keep `PORT=3000` when using this script because its proxy target is fixed to that port.

For a single server without BrowserSync, run `npm run css:build` followed by `node --env-file-if-exists=.env server.js`. On Render, set the environment variables in the service settings, including `SESSION_SECRET`, and use the existing build/start commands in `render.yaml`. `npm start` expects those variables to be supplied by the environment.

## Database Setup

The [schema baseline](app/src/db/schema.sql) recreates the current 18 public tables, including keys, checks, identity sequences, indexes, row-level security, and changes through migration 007. It requires an empty `public` schema and contains no application records or storage objects.

Create a **new, empty PostgreSQL 18+ database**, then apply the baseline once. Replace `USER`, `HOST`, and `NEW_DATABASE` in these commands with the new database's connection values. `psql` prompts for the database password; it does not automatically load `.env`.

```sh
psql "postgresql://USER@HOST:5432/NEW_DATABASE?sslmode=require" -X --set=ON_ERROR_STOP=1 --file=app/src/db/schema.sql
psql "postgresql://USER@HOST:5432/NEW_DATABASE?sslmode=require" -X --set=ON_ERROR_STOP=1 --file=app/src/db/seed.sql
```

The second command is optional. The [demo seed](app/src/db/seed.sql) creates three roles, six book records, two 2027 periods, one admin, one teacher, two A1 groups, and one student in each group. It uses fictional accounts and bcrypt password hashes. It refuses to run if any application table already contains records. Both SQL files run in transactions and stop without replacing existing data.

**Do not apply this baseline to the configured project database, and do not run historical migrations 001–007 after the baseline.** Those changes are already included. Existing installations should continue using only migrations they have not applied.

The seed leaves Activities, weekly schedules, assessment URLs, profile photos, and book PDFs empty. Upload your own files and add your own activity content. SQL does not create Supabase buckets or copy their files. Create private `book-pdfs` and `profile-photos` buckets; set `book_info.book_pdf_key` to each uploaded PDF's path within the books bucket. Users can upload their profile photos through Settings.

Point the application's `PG*` variables at the same database you initialized. The fresh seed accounts all use the public development password `EnglishLandDemo2026!`:

| Role | Sign-in email | What to check |
| --- | --- | --- |
| Admin | `admin@englishland.example` | Account and group operations in the admin dashboard |
| Teacher | `teacher@englishland.example` | Both A1 groups, their rosters, and Open classwork |
| Student | `student@englishland.example` | A1 Group A and its Activities page |
| Student | `student2@englishland.example` | A1 Group B and access restrictions for Group A |

Use these accounts only in a development database. They are separate from the existing configured database accounts listed below.

## Classwork

The Classroom layout is in `app/src/views/classroom.ejs`. Its cards link to Activities and show the latest classwork. Each visible class has an Assessment card beside it, using `classes.assessment_url` for that class's external exam URL. Without a URL, the Assessment card remains visible with “Exam link unavailable.” The grid displays four cards per row on large screens, two on smaller screens, and one on phones. Students see their enrolled class, teachers see their assigned classes, and admins see all classes. The Activities view holds study guides, posts, and links within each unit.

Teachers publish in their assigned classes, and admins can publish in any class. Students can reply to posts and submit one link and one file up to 5 MB per post. The student and the class staff can open that student's submission.

The actions button on a unit or item opens Rename and Remove. Removing a unit also removes its contents, including replies and submissions. For an existing database that has migration 006 but not 007, apply the [classwork deletion migration](app/src/db/migrations/007_classwork_deletion.sql).

For an existing database that has migrations 001–005 but not 006, apply the [post submissions migration](app/src/db/migrations/006_post_submissions.sql) before 007. It stores new submissions by post and copies any historical student submissions to corresponding posts. New databases using `schema.sql` already include both changes.

## Current Project Layout

```text
Backend Sample - MVC/
├── app/
│   └── src/
│       ├── controllers/
│       ├── db/
│       ├── middleware/
│       ├── models/
│       ├── routes/
│       ├── style/
│       ├── views/
│       └── app.js
├── docs/
│   └── database/
├── public/
│   └── css/
├── scripts/
│   └── generate-database-diagrams.mjs
├── server.js
├── package.json
├── package-lock.json
├── render.yaml
└── README.md
```

## Database Relationships

The [database reference](docs/database/README.md) lists exact column names and keys from the configured PostgreSQL database. The diagrams use the same dark table-card format: [accounts and classes](docs/database/classroom-database-relationships.svg), [classwork](docs/database/classwork-database-relationships.svg), and [legacy classwork and sessions](docs/database/legacy-and-session-database-relationships.svg).

To refresh the diagrams and schema snapshot, run `node --env-file-if-exists=.env scripts/generate-database-diagrams.mjs`. This reads database metadata without changing tables or records.

The [multiple groups migration](app/src/db/migrations/001_allow_multiple_groups_per_level.sql) allows `classes.class_level` to repeat. Student enrollments, teacher assignments, and weekly meetings point to a group by ID.

The [class periods migration](app/src/db/migrations/004_class_periods.sql) adds editable periods. The 2027 periods run February–July and August–December. The [Activities migration](app/src/db/migrations/005_activities_panel.sql) allows group letters A–Z and keeps each letter unique within its level and period. It removes the two retired tables and brings other databases up to the schema applied through TablePlus. Apply it after migrations 001–004. The migration recognizes the schema already applied through TablePlus.

The admin group forms use `periodId` and `groupLetter`. Their save handlers read the selected period's dates and duration, find the book for the selected level, and keep each group letter unique within that level and period.

```mermaid
erDiagram
    ROLES ||--o{ USERS : grants
    USERS ||--o| USER_INFO : has
    USERS ||--o| TEACHER_INFO : qualifies
    TEACHER_INFO ||--o{ CLASSES : teaches
    BOOK_INFO ||--o{ CLASSES : supplies
    CLASS_PERIODS o|--o{ CLASSES : schedules
    CLASSES o|--o{ USERS : enrolls
    CLASSES ||--o| CLASS_INFO : names
    CLASSES ||--o{ CLASS_SCHEDULE : meets
```

```mermaid
erDiagram
    CLASSES ||--o{ CLASS_UNITS : contains
    CLASS_UNITS ||--o{ CLASS_MATERIALS : contains
    CLASS_UNITS ||--o{ CLASS_POSTS : contains
    CLASS_UNITS ||--o{ CLASS_LINKS : contains
    CLASS_POSTS ||--o{ CLASS_POST_REPLIES : receives
    CLASS_POSTS ||--o{ CLASS_POST_SUBMISSIONS : receives
    USERS ||--o{ CLASS_MATERIALS : uploads
    USERS ||--o{ CLASS_POSTS : writes
    USERS ||--o{ CLASS_LINKS : adds
    USERS ||--o{ CLASS_POST_REPLIES : replies
    USERS ||--o{ CLASS_POST_SUBMISSIONS : submits
```

## Existing Configured Database Accounts

Use these accounts to test the roles in the configured PostgreSQL database.

| Role | Sign-in email | What to check |
| --- | --- | --- |
| Student | `sofia.medina@example.com` | A1 Basic - Group A and its assigned book |
| Teacher | `valeria.rojas@example.com` | A1 and A2 group rosters |
| Admin | `daniela.salazar@example.com` | Admin dashboard and Directory |

The generated passwords are in the local, Git-ignored file `output/demo-accounts-credentials.txt`.

## Current Limits

- Account creation is handled by admins; public registration is not implemented.
- Student moves happen directly through the admin dashboard. A request/approval/completion workflow is not implemented.
- Book covers and series are still mapped in JavaScript. The existing `book_cover_key` column is not used by the current book model, and there is no series table or book management form.
- Assessment links are configured in the database; there is no dashboard form for editing them.
- Weekly timetable saving is not implemented. The current scope excludes it.
- Supabase bucket contents and real staff information are not distributed with the SQL seed.
- `npm test` is still a placeholder; there is no committed automated test suite.

## Website

[Open the project on Render](https://backend-final-project-bcl3.onrender.com/)
