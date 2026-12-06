# Classroom Backend Project

## Project Overview

This project is an English classroom website built with an MVC structure and server-rendered pages. It will provide students with learning materials and allow teachers and administrators to manage classroom information.

## Site Access

| Role | Access |
| --- | --- |
| Visitor | Public pages, including the Classes schedule |
| Student | Books and personal account settings |
| Teacher | Books, personal settings, and student rosters for their groups at `/dashboard` |
| Admin | Books, personal settings, and the admin dashboard at `/admin-dashboard` |

Direct requests for Books or a dashboard return `401` when signed out. A signed-in user without the required dashboard role receives `403`. The old `/dashboard/admin-panel` URL redirects teachers to `/dashboard`.

The admin Directory lists class groups, teachers, and students. Filter class groups by level, group, or search text. Search Teachers by name, email, or ID. The admin forms accept input and will save once their database handlers are connected.

Each student belongs to one class group. Groups can share a level, such as A1 Morning and A1 Evening. Each group has a unique class code, one teacher, and one book. A teacher can teach multiple groups.

The available books cover levels A1, A2, B1, and B2. C1 and C2 books are planned for later. Users will be able to change their profile photos and read books on the website.

## Technologies

- **Backend:** Node.js and Express
- **Views:** EJS
- **Styling:** Tailwind CSS
- **Database:** PostgreSQL, accessed with `pg` and SQL
- **File storage:** Supabase Storage for profile photos and book PDFs
- **Authentication:** Sessions and password hashing
- **Deployment:** Render

PostgreSQL stores book and user records, including paths to files in Supabase Storage.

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

The diagram shows the core classroom tables and their foreign keys. The [multiple groups migration](app/src/db/migrations/001_allow_multiple_groups_per_level.sql) allows `classes.class_level` to repeat. Student enrollments, teacher assignments, and weekly meetings still point to a specific group by ID.

![Classroom database relationship diagram](docs/images/classroom-database-relationships.png)

## Demo Accounts

Use these accounts to test the roles in the configured PostgreSQL database.

| Role | Sign-in email | What to check |
| --- | --- | --- |
| Student | `demo.student@example.test` | Books and enrollment in A1 Demo (`A1-DEMO`) |
| Teacher | `demo.teacher@example.test` | A1 Demo roster |
| Admin | `demo.admin@example.test` | Admin dashboard and Directory |

The generated passwords are in the local, Git-ignored file `output/demo-accounts-credentials.txt`.

## Website

[Open the project on Render](https://backend-final-project-bcl3.onrender.com/)
