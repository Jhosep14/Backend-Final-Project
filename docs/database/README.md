# Database reference

Schema snapshot: 2026-12-14T02:12:09.928Z. Names and keys are copied from PostgreSQL, without renaming.

- [Accounts, groups, books and periods](classroom-database-relationships.svg)
- [Book covers and series](book-metadata-database-relationships.svg)
- [Student group transfer workflow](transfer-workflow-database-relationships.svg)
- [Current classwork and submissions](classwork-database-relationships.svg)
- [Legacy classwork and sessions](legacy-and-session-database-relationships.svg)

The core diagram replaces the retired clearance table with class_periods. class_level is not individually unique. An asterisk means a column participates in a composite key; it is not necessarily unique by itself.

Regenerate from the configured database (schema reads only):

```sh
node --env-file-if-exists=.env scripts/generate-database-diagrams.mjs
```

The generator exports SVGs, this reference and schema.json. On macOS it also exports matching PNGs using Quick Look and sips. On other platforms, use the SVGs or export them to PNG with an SVG renderer. JavaScript function parameters are local variable names; SQL column identifiers must match this reference.

## book_info

| Column | PostgreSQL type | Nullable | Keys |
| --- | --- | --- | --- |
| book_id | integer | No | PK |
| book_name | text | No |  |
| book_level | character varying | No |  |
| book_code | text | No | UQ |
| book_pdf_key | text | Yes |  |
| book_cover_key | text | Yes |  |
| series_id | integer | Yes | FK |
| book_cover_srcset | text | Yes |  |
| book_cover_width | integer | Yes |  |
| book_cover_height | integer | Yes |  |

- Foreign key: (series_id) → book_series (series_id).
- Unique: (book_code).

## book_series

| Column | PostgreSQL type | Nullable | Keys |
| --- | --- | --- | --- |
| series_id | integer | No | PK |
| series_name | text | No | UQ |

- Unique: (series_name).

## class_activities

| Column | PostgreSQL type | Nullable | Keys |
| --- | --- | --- | --- |
| activity_id | integer | No | PK |
| class_id | integer | No | FK\* |
| created_by | integer | No | FK |
| title | text | No |  |
| instructions | text | No |  |
| due_at | timestamp with time zone | Yes |  |
| file_name | text | Yes |  |
| file_type | text | Yes |  |
| file_content | bytea | Yes |  |
| created_at | timestamp with time zone | No |  |
| unit_id | integer | Yes | FK\* |

- Foreign key: (class_id) → classes (class_id).
- Foreign key: (created_by) → users (user_id).
- Foreign key: (class_id, unit_id) → class_units (class_id, unit_id).

## class_info

| Column | PostgreSQL type | Nullable | Keys |
| --- | --- | --- | --- |
| class_id | integer | No | PK, FK |
| class_name | text | No |  |
| class_code | text | No | UQ |

- Foreign key: (class_id) → classes (class_id).
- Unique: (class_code).

## class_links

| Column | PostgreSQL type | Nullable | Keys |
| --- | --- | --- | --- |
| link_id | integer | No | PK |
| unit_id | integer | No | FK |
| created_by | integer | No | FK |
| title | text | No |  |
| link_type | text | No |  |
| url | text | No |  |
| created_at | timestamp with time zone | No |  |

- Foreign key: (created_by) → users (user_id).
- Foreign key: (unit_id) → class_units (unit_id).

## class_materials

| Column | PostgreSQL type | Nullable | Keys |
| --- | --- | --- | --- |
| material_id | integer | No | PK |
| class_id | integer | No | FK\* |
| uploaded_by | integer | No | FK |
| title | text | No |  |
| file_name | text | No |  |
| file_type | text | No |  |
| file_content | bytea | No |  |
| created_at | timestamp with time zone | No |  |
| unit_id | integer | No | FK\* |
| description | text | Yes |  |

- Foreign key: (class_id) → classes (class_id).
- Foreign key: (class_id, unit_id) → class_units (class_id, unit_id).
- Foreign key: (uploaded_by) → users (user_id).

## class_periods

| Column | PostgreSQL type | Nullable | Keys |
| --- | --- | --- | --- |
| period_id | integer | No | PK |
| academic_year | smallint | No | UQ\* |
| period_number | smallint | No | UQ\* |
| start_date | date | No |  |
| end_date | date | No |  |

- Unique: (academic_year, period_number).

## class_post_replies

| Column | PostgreSQL type | Nullable | Keys |
| --- | --- | --- | --- |
| reply_id | integer | No | PK |
| post_id | integer | No | FK |
| student_id | integer | No | FK |
| message | text | No |  |
| created_at | timestamp with time zone | No |  |

- Foreign key: (post_id) → class_posts (post_id).
- Foreign key: (student_id) → users (user_id).

## class_post_submissions

| Column | PostgreSQL type | Nullable | Keys |
| --- | --- | --- | --- |
| post_id | integer | No | PK\*, FK |
| student_id | integer | No | PK\*, FK |
| file_name | text | Yes |  |
| file_type | text | Yes |  |
| file_content | bytea | Yes |  |
| submission_url | text | Yes |  |
| submitted_at | timestamp with time zone | No |  |

- Foreign key: (post_id) → class_posts (post_id).
- Foreign key: (student_id) → users (user_id).

## class_posts

| Column | PostgreSQL type | Nullable | Keys |
| --- | --- | --- | --- |
| post_id | integer | No | PK |
| unit_id | integer | No | FK |
| created_by | integer | No | FK |
| title | text | No |  |
| message | text | No |  |
| created_at | timestamp with time zone | No |  |

- Foreign key: (created_by) → users (user_id).
- Foreign key: (unit_id) → class_units (unit_id).

## class_schedule

| Column | PostgreSQL type | Nullable | Keys |
| --- | --- | --- | --- |
| class_id | integer | No | PK\*, FK |
| weekday | smallint | No | PK\* |
| start_time | time without time zone | No | PK\* |
| end_time | time without time zone | No |  |

- Foreign key: (class_id) → classes (class_id).

## class_submissions

| Column | PostgreSQL type | Nullable | Keys |
| --- | --- | --- | --- |
| activity_id | integer | No | PK\*, FK |
| student_id | integer | No | PK\*, FK |
| file_name | text | Yes |  |
| file_type | text | Yes |  |
| file_content | bytea | Yes |  |
| submitted_at | timestamp with time zone | No |  |
| submission_url | text | Yes |  |

- Foreign key: (activity_id) → class_activities (activity_id).
- Foreign key: (student_id) → users (user_id).

## class_transfer_requests

| Column | PostgreSQL type | Nullable | Keys |
| --- | --- | --- | --- |
| request_id | integer | No | PK |
| student_id | integer | No | FK |
| from_class_id | integer | No | FK |
| to_class_id | integer | No | FK |
| status | text | No |  |
| request_reason | text | No |  |
| requested_at | timestamp with time zone | No |  |
| approved_by | integer | Yes | FK |
| approved_at | timestamp with time zone | Yes |  |
| completed_by | integer | Yes | FK |
| completed_at | timestamp with time zone | Yes |  |
| rejected_by | integer | Yes | FK |
| rejected_at | timestamp with time zone | Yes |  |
| rejection_reason | text | Yes |  |

- Foreign key: (approved_by) → users (user_id).
- Foreign key: (completed_by) → users (user_id).
- Foreign key: (from_class_id) → classes (class_id).
- Foreign key: (rejected_by) → users (user_id).
- Foreign key: (student_id) → users (user_id).
- Foreign key: (to_class_id) → classes (class_id).

## class_units

| Column | PostgreSQL type | Nullable | Keys |
| --- | --- | --- | --- |
| unit_id | integer | No | PK, UQ\* |
| class_id | integer | No | FK, UQ\* |
| title | text | No |  |
| created_at | timestamp with time zone | No |  |

- Foreign key: (class_id) → classes (class_id).
- Unique: (class_id, unit_id).

## classes

| Column | PostgreSQL type | Nullable | Keys |
| --- | --- | --- | --- |
| class_id | integer | No | PK |
| teacher_id | integer | No | FK |
| book_id | integer | No | FK |
| class_level | text | No | UQ\* |
| monthly_price | numeric | No |  |
| start_date | date | No |  |
| end_date | date | No |  |
| duration_months | smallint | No |  |
| period_id | integer | Yes | FK, UQ\* |
| group_letter | text | Yes | UQ\* |
| assessment_url | text | Yes |  |

- Foreign key: (book_id) → book_info (book_id).
- Foreign key: (period_id) → class_periods (period_id).
- Foreign key: (teacher_id) → teacher_info (teacher_id).
- Unique: (period_id, class_level, group_letter).

## roles

| Column | PostgreSQL type | Nullable | Keys |
| --- | --- | --- | --- |
| role_id | smallint | No | PK |
| role_name | text | No | UQ |

- Unique: (role_name).

## teacher_info

| Column | PostgreSQL type | Nullable | Keys |
| --- | --- | --- | --- |
| teacher_id | integer | No | PK, FK\* |
| role_id | smallint | No | FK\* |

- Foreign key: (teacher_id, role_id) → users (user_id, role_id).

## user_info

| Column | PostgreSQL type | Nullable | Keys |
| --- | --- | --- | --- |
| user_id | integer | No | PK, FK |
| user_name | text | No |  |
| user_last_name | text | No |  |
| user_dob | date | Yes |  |
| user_email | text | No | UQ |
| user_password_hash | text | Yes |  |
| user_image_key | text | Yes |  |

- Foreign key: (user_id) → users (user_id).
- Unique: (user_email).

## user_sessions

| Column | PostgreSQL type | Nullable | Keys |
| --- | --- | --- | --- |
| sid | character varying | No | PK |
| sess | json | No |  |
| expire | timestamp without time zone | No |  |


## users

| Column | PostgreSQL type | Nullable | Keys |
| --- | --- | --- | --- |
| user_id | integer | No | PK, UQ\* |
| role_id | smallint | No | FK, UQ\* |
| class_id | integer | Yes | FK |

- Foreign key: (class_id) → classes (class_id).
- Foreign key: (role_id) → roles (role_id).
- Unique: (user_id, role_id).
