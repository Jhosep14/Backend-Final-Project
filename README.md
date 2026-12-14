# English Land — Classroom Backend

## Project Overview

English Land is an English classroom website built with an MVC structure and server-rendered pages. Students access their course books and classwork; teachers manage their assigned classes; administrators manage accounts and groups.

## Site Access

| Role | Access |
| --- | --- |
| Visitor | Public pages, including Courses and About Us |
| Student | Their classroom and course book, classwork submissions, group transfer requests and their own request history, and personal account settings |
| Teacher | Their groups, course books, student rosters, classwork publishing, and personal account settings |
| Admin | All groups, classwork publishing across groups, course books, account and group management, transfer approvals/completion/rejection, personal settings, and the admin dashboard at `/admin-dashboard` |

Public Courses is available at `/courses`. Direct requests for Books or a dashboard return `401` when signed out. A signed-in user without the required dashboard role receives `403`. Both `/dashboard` and `/dashboard/admin-panel` redirect teachers to `/teacher-dashboard`. Account settings are at `/dashboard/settings`.

Students, teachers, and admins can update their own profile, password, and profile photo in Settings. Changing an email address requires the current password. Photos are stored in the private Supabase `profile-photos` bucket.

The admin Directory lists class groups, teachers, and students. Filter groups by level, group, or search text, and search teachers by name, email, or ID. The dashboard saves account creation, profile changes, role changes, group creation and editing, teacher assignments, and student moves. Admins also review and complete student group transfer requests. These operations use parameterized SQL, validation, and CSRF checks. Students require a group, teachers with assigned groups cannot be changed to another role, and the final admin account is protected.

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

Restart `npm run dev` after changing the proxy target or ports. An already-running BrowserSync process keeps its startup configuration.

For a single server without BrowserSync, run `npm run css:build` followed by `node --env-file-if-exists=.env server.js`. On Render, set the environment variables in the service settings, including `SESSION_SECRET`, and use the existing build/start commands in `render.yaml`. `npm start` expects those variables to be supplied by the environment.

## Database Setup

The [schema baseline](app/src/db/schema.sql) recreates the current 20 public tables, including keys, checks, identity sequences, indexes, row-level security, and changes through migration 009. It requires an empty `public` schema and contains no application records or storage objects.

Create a **new, empty PostgreSQL 18+ database**, then apply the baseline once. Replace `USER`, `HOST`, and `NEW_DATABASE` in these commands with the new database's connection values. `psql` prompts for the database password; it does not automatically load `.env`.

```sh
psql "postgresql://USER@HOST:5432/NEW_DATABASE?sslmode=require" -X --set=ON_ERROR_STOP=1 --file=app/src/db/schema.sql
psql "postgresql://USER@HOST:5432/NEW_DATABASE?sslmode=require" -X --set=ON_ERROR_STOP=1 --file=app/src/db/seed.sql
```

The second command is optional. The [demo seed](app/src/db/seed.sql) creates three roles, three book series, six books with cover metadata, two 2027 periods, one admin, one teacher, two A1 groups, and one student in each group. It uses fictional accounts and bcrypt password hashes. It refuses to run if any application table already contains records. Both SQL files run in transactions and stop without replacing existing data.

**Do not apply this baseline to the configured project database, and do not run historical migrations 001–009 after the baseline.** Those changes are already included. Existing installations should continue using only migrations they have not applied.

For an existing database through migration 007, apply the latest upgrades in order, using that database's connection values:

```sh
psql "postgresql://USER@HOST:5432/EXISTING_DATABASE?sslmode=require" -X --set=ON_ERROR_STOP=1 --file=app/src/db/migrations/008_book_metadata.sql
psql "postgresql://USER@HOST:5432/EXISTING_DATABASE?sslmode=require" -X --set=ON_ERROR_STOP=1 --file=app/src/db/migrations/009_class_transfer_requests.sql
```

If migration 008 is already applied, run only 009. These upgrades populate the existing books' metadata and create the transfer workflow without changing existing enrollments. Do not rerun the demo seed on an existing database.

The seed leaves Activities, transfer requests, weekly schedules, assessment URLs, profile photos, and book PDFs empty. Cover paths point to the existing images in `public/images/covers`. Upload your own PDFs and add your own activity content. SQL does not create Supabase buckets or copy their files. Create private `book-pdfs` and `profile-photos` buckets; set `book_info.book_pdf_key` to each uploaded PDF's path within the books bucket. Users can upload their profile photos through Settings.

Point the application's `PG*` variables at the same database you initialized. The fresh seed accounts all use the public development password `EnglishLandDemo2026!`:

| Role | Sign-in email | What to check |
| --- | --- | --- |
| Admin | `admin@englishland.example` | Account and group operations in the admin dashboard |
| Teacher | `teacher@englishland.example` | Both A1 groups, their rosters, and Open classwork |
| Student | `student@englishland.example` | A1 Group A and its Activities page |
| Student | `student2@englishland.example` | A1 Group B and access restrictions for Group A |

Use these accounts only in a development database. They are separate from the existing configured database accounts listed below.

## Book Metadata

Book series are stored in `book_series`, with each book linked by `book_info.series_id`. Covers use the existing `book_cover_key` column plus `book_cover_srcset`, `book_cover_width`, and `book_cover_height`. The image files remain in `public/images/covers`; PostgreSQL stores their paths and dimensions. A cover can also use a public HTTPS image URL. Responsive variants and dimensions are optional; dimensions must be positive when provided.

For an existing database through migration 007, apply [migration 008](app/src/db/migrations/008_book_metadata.sql). It moves the six existing cover mappings and three series into the database, preserves existing populated metadata, and replaces generic C1/C2 book names with their existing displayed titles. It does not change book PDF keys or class assignments. The fresh schema and seed already include this structure and metadata.

Home, About, the sign-in page, and the book catalogue now load covers from PostgreSQL. The catalogue's series filters use `book_series.series_name`; a book no longer needs a title that starts with its series name. Public pages load cover metadata only. PDF access still requires the signed-in user's role and class assignment.

Inspect the stored metadata with:

```sql
SELECT b.book_code, b.book_name, s.series_name,
       b.book_cover_key, b.book_cover_srcset,
       b.book_cover_width, b.book_cover_height
FROM public.book_info AS b
LEFT JOIN public.book_series AS s ON s.series_id = b.series_id
ORDER BY b.book_level, b.book_id;
```

To add another series or change a book's cover, edit these database records. No JavaScript cover list or series list needs updating. Books without a cover show “Cover unavailable” in the catalogue. See the [book metadata diagram](docs/database/book-metadata-database-relationships.svg).

## Classwork

The Classroom layout is in `app/src/views/classroom.ejs`. Its cards link to Activities and show the latest classwork. Each visible class has an Assessment card beside it, using `classes.assessment_url` for that class's external exam URL. Without a URL, the Assessment card remains visible with “Exam link unavailable.” The grid displays four cards per row on large screens, two on smaller screens, and one on phones. Students see their enrolled class, teachers see their assigned classes, and admins see all classes. The Activities view holds study guides, posts, and links within each unit.

Teachers publish in their assigned classes, and admins can publish in any class. Students can reply to posts and submit one link and one file up to 5 MB per post. The student and the class staff can open that student's submission.

Supported YouTube video links display an embedded player in the Activities page. Other valid links display a clickable preview showing the title and URL.

The actions button on a unit or item opens Rename and Remove. Removing a unit also removes its contents, including replies and submissions. For an existing database that has migration 006 but not 007, apply the [classwork deletion migration](app/src/db/migrations/007_classwork_deletion.sql).

For an existing database that has migrations 001–005 but not 006, apply the [post submissions migration](app/src/db/migrations/006_post_submissions.sql) before 007. It stores new submissions by post and copies any historical student submissions to corresponding posts. New databases using `schema.sql` already include both changes.

## Group Transfer Workflow

Students open **Classroom → Group transfer requests**, choose a different group, and optionally explain their request. Admins open **Admin dashboard → Transfer requests** to review it.

| Stage | Who acts | Result |
| --- | --- | --- |
| Requested | Student submits the form | The request is saved; the current enrollment stays in place. |
| Approved | Admin selects Approve request | Approval and its reviewer/date are recorded; the student stays in the current group. |
| Completed | Admin selects Complete transfer | Enrollment changes to the requested group and completion is recorded in the same transaction. |
| Rejected | Admin enters a reason and selects Reject request | The request closes without changing enrollment. Requested or approved requests can be rejected. |

```mermaid
stateDiagram-v2
    [*] --> Requested
    Requested --> Approved: Admin approves
    Approved --> Completed: Admin completes transfer
    Requested --> Rejected: Admin gives a reason
    Approved --> Rejected: Admin gives a reason
    Completed --> [*]
    Rejected --> [*]
```

Only students can create requests, using the student ID and current group read from their session and database account. Only admins can approve, complete, or reject requests. Students see their own history, while admins see all requests with active requests first. Rejection after approval keeps the original approval details as well as the rejection details.

A student can have only one requested or approved transfer at a time. Database constraints and row locks prevent duplicate active requests and concurrent double completion. Completion requires prior approval. If a student's role or enrollment changes while a request is waiting, approval/completion is blocked; an admin can reject the stale request with an explanation. Every form uses CSRF validation, and reasons are limited to 1000 characters.

The existing **Move a student directly** admin form remains an immediate operation. It is separate from reviewing a student's request; pending requests detect any enrollment changed by that form.

Existing databases through migration 008 should apply [migration 009](app/src/db/migrations/009_class_transfer_requests.sql). It creates an empty `class_transfer_requests` table and does not move any student. The baseline includes this structure; the demo seed leaves requests empty.

The [transfer controller](app/src/controllers/transferController.js) validates submitted IDs and displays form feedback. The [transfer model](app/src/models/transferModel.js) checks permissions and stage transitions, records the audit fields, and completes enrollment changes in a transaction.

| Method | Route | Required role | Action |
| --- | --- | --- | --- |
| POST | `/classroom/transfers` | Student | Create a request for the signed-in student |
| POST | `/admin-dashboard/transfers/:requestId/approve` | Admin | Approve a requested transfer |
| POST | `/admin-dashboard/transfers/:requestId/complete` | Admin | Complete an approved transfer |
| POST | `/admin-dashboard/transfers/:requestId/reject` | Admin | Reject a requested or approved transfer with a reason |

To try the workflow in a freshly seeded development database:

1. Sign in as `student@englishland.example`, open Classroom, and request A1 Group B.
2. Sign in as `admin@englishland.example`, open Transfer requests, and approve the request.
3. Check that the student still belongs to Group A.
4. As admin, select Complete transfer. The student's Classroom now shows Group B.
5. Request a transfer back and reject it with a reason to check the alternative outcome.

See the [transfer workflow database diagram](docs/database/transfer-workflow-database-relationships.svg).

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

The [database reference](docs/database/README.md) lists exact column names and keys from the configured PostgreSQL database. The diagrams use the same dark table-card format: [accounts and classes](docs/database/classroom-database-relationships.svg), [book metadata](docs/database/book-metadata-database-relationships.svg), [group transfers](docs/database/transfer-workflow-database-relationships.svg), [classwork](docs/database/classwork-database-relationships.svg), and [legacy classwork and sessions](docs/database/legacy-and-session-database-relationships.svg).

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
    BOOK_SERIES o|--o{ BOOK_INFO : categorizes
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

## Validation Performed

The latest changes were checked against isolated temporary PostgreSQL databases:

| Feature | Checks passed | Coverage |
| --- | --- | --- |
| Book covers and series | 135 | Fresh setup and migration, metadata preservation, cover files, role access, public pages, filters, and database edits appearing without JavaScript changes |
| Group transfer workflow | 155 | Model transitions, student/admin forms and routes, CSRF, request ownership, concurrent submissions/completion, rollback, stale requests, escaped reasons, and matching fresh/upgrade schemas |

The student and admin transfer layouts were also inspected in a browser using demo snapshots. The checks used temporary development fixtures; no sample transfer requests were added to the configured project database. CSS was rebuilt successfully with `npm run css:build`.

These were implementation checks using temporary harnesses, not a committed automated test suite. `npm test` remains a placeholder. Use the demo steps above to check the workflow manually.

## Current Limits

- Account creation is handled by admins; public registration is not implemented.
- There is no book management form; book metadata is edited directly in PostgreSQL.
- Assessment links are configured in the database; there is no dashboard form for editing them.
- Weekly timetable saving is not implemented. The current scope excludes it.
- Supabase bucket contents and real staff information are not distributed with the SQL seed.
- `npm test` is still a placeholder; there is no committed automated test suite.

## Website

[Open the project on Render](https://backend-final-project-bcl3.onrender.com/)
