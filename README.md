# Classroom Backend Project

## Project Overview

This project is an English classroom website built with an MVC structure and server-rendered pages. It will provide students with learning materials and allow teachers and administrators to manage classroom information.

## Site Access

| Role | Access |
| --- | --- |
| Visitor | Public pages, including Courses and About Us |
| Student | Their classroom and course book, classwork submissions, and personal account settings |
| Teacher | Their groups, course books, student rosters, classwork publishing, and personal account settings |
| Admin | All groups, classwork publishing across groups, course books, personal settings, and the admin dashboard at `/admin-dashboard` |

Public Courses is available at `/courses`. Direct requests for Books or a dashboard return `401` when signed out. A signed-in user without the required dashboard role receives `403`. Both `/dashboard` and `/dashboard/admin-panel` redirect teachers to `/teacher-dashboard`. Account settings are at `/dashboard/settings`.

The admin Directory lists class groups, teachers, and students. Filter class groups by level, group, or search text. Search Teachers by name, email, or ID. The admin forms accept input and will save once their database handlers are connected.

Each student belongs to one class group. Groups can share a level, such as `A1 Basic - Group A` and `A1 Basic - Group B`. Each group has a unique class code, one teacher, and one book. A teacher can teach multiple groups.

The catalogue includes covers for A1 through C2. **Open book** appears when a PDF is linked to a book. The C1 and C2 records currently have covers only. About Us shows fictional La Molina contact details at `/about#contact`.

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

## Classwork

The Classroom layout is in `app/src/views/classroom.ejs`. Its cards link to Activities and show the latest classwork. Each visible class has an Assessment card beside it, using that class's external exam URL. Without a URL, the Assessment card remains visible with “Exam link unavailable.” Students see their enrolled class, teachers see their assigned classes, and admins see all classes. The Activities view holds study guides, posts, and links within each unit.

Teachers publish in their assigned classes, and admins can publish in any class. Students can reply to posts and submit one link and one file up to 5 MB per post. The student and the class staff can open that student's submission.

The actions button on a unit or item opens Rename and Remove. Removing a unit also removes its contents, including replies and submissions. Apply the [classwork deletion migration](app/src/db/migrations/007_classwork_deletion.sql) after migration 006.

Apply the [post submissions migration](app/src/db/migrations/006_post_submissions.sql) after migrations 001–005. It stores new submissions by post and copies any historical student submissions to corresponding posts.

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
├── public/
│   └── css/
├── server.js
├── package.json
├── package-lock.json
├── render.yaml
└── README.md
```

Some folders are currently empty and will be developed as the project progresses.

## Database Relationships

The [multiple groups migration](app/src/db/migrations/001_allow_multiple_groups_per_level.sql) allows `classes.class_level` to repeat. Student enrollments, teacher assignments, and weekly meetings point to a group by ID.

The [class periods migration](app/src/db/migrations/004_class_periods.sql) adds editable periods. The 2027 periods run February–July and August–December. The [Activities migration](app/src/db/migrations/005_activities_panel.sql) allows group letters A–Z and keeps each letter unique within its level and period. It removes the two retired tables and brings other databases up to the schema applied through TablePlus. Apply it after migrations 001–004. The migration recognizes the schema already applied through TablePlus.

The draft admin group forms use `periodId` and `groupLetter`. When connecting the save handlers, use the selected period for the group's dates and duration.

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

## Demo Accounts

Use these accounts to test the roles in the configured PostgreSQL database.

| Role | Sign-in email | What to check |
| --- | --- | --- |
| Student | `sofia.medina@example.com` | A1 Basic - Group A and its assigned book |
| Teacher | `valeria.rojas@example.com` | A1 and A2 group rosters |
| Admin | `daniela.salazar@example.com` | Admin dashboard and Directory |

The generated passwords are in the local, Git-ignored file `output/demo-accounts-credentials.txt`.

## Website

[Open the project on Render](https://backend-final-project-bcl3.onrender.com/)
