-- Optional, fictional demo records for a NEW English Land database.
-- Apply schema.sql first. This refuses to seed a database containing records.
-- Demo passwords are public: use these accounts only in a development database.
-- Activities, sessions, assessment URLs and Supabase storage keys are empty.
-- Cover metadata points to the existing images distributed in public/.
-- Transfer requests start empty; use the student and admin forms to create them.

BEGIN;

DO $seed$
DECLARE
    existing_table record;
    contains_records boolean;
    admin_id integer;
    teacher_id integer;
    student_id integer;
    first_period_id integer;
    a1_book_id integer;
    group_id integer;
    demo_group record;
    -- EnglishLandDemo2026! (bcrypt, cost 12), shared by these demo accounts only.
    demo_hash constant text := '$2b$12$V56RhjB2u.LvCxex/wHr6eBpgijPqbuQsgzsF2xDJBBfuficIZQb2';
BEGIN
    -- Check all application tables before inserting anything, including sessions.
    FOR existing_table IN
        SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    LOOP
        EXECUTE format('SELECT EXISTS (SELECT 1 FROM public.%I)', existing_table.table_name)
            INTO contains_records;
        IF contains_records THEN
            RAISE EXCEPTION 'seed.sql requires empty tables; public.% already contains records.',
                existing_table.table_name;
        END IF;
    END LOOP;

    INSERT INTO public.roles (role_id, role_name)
    VALUES (1, 'student'), (2, 'teacher'), (3, 'admin');

    INSERT INTO public.book_series (series_name)
    VALUES ('Gateway'), ('Voices'), ('Ready For');

    -- Codes and image paths match the existing local covers; upload PDFs separately.
    INSERT INTO public.book_info
        (book_name, book_level, book_code, series_id, book_cover_key,
         book_cover_srcset, book_cover_width, book_cover_height)
    SELECT metadata.title, metadata.level, metadata.code, series.series_id,
        '/images/covers/' || metadata.filename || '.webp',
        '/images/covers/' || metadata.filename || '-320.webp 320w, /images/covers/' ||
            metadata.filename || '.webp ' || metadata.width || 'w',
        metadata.width, metadata.height
    FROM (VALUES
        ('Gateway to the World A1 - Student Book', 'A1', 'ENG-A1-001', 'Gateway', 'gateway-a1', 425, 600),
        ('Voices - Elementary - Student Book - A2', 'A2', 'ENG-A2-001', 'Voices', 'voices-a2', 480, 600),
        ('Voices - Intermediate Plus - Student Book - B1', 'B1', 'ENG-B1-001', 'Voices', 'voices-b1', 464, 600),
        ('Ready for B2 First - Student Book', 'B2', 'ENG-B2-001', 'Ready For', 'ready-b2', 426, 600),
        ('Voices Advanced C1', 'C1', 'ENG-C1-001', 'Voices', 'voices-c1', 640, 854),
        ('Ready for C2 Proficiency', 'C2', 'ENG-C2-001', 'Ready For', 'ready-c2', 640, 906)
    ) AS metadata(title, level, code, series_name, filename, width, height)
    JOIN public.book_series AS series ON series.series_name = metadata.series_name;

    SELECT book_id INTO STRICT a1_book_id
    FROM public.book_info WHERE book_code = 'ENG-A1-001';

    INSERT INTO public.class_periods (academic_year, period_number, start_date, end_date)
    VALUES (2027, 1, '2027-02-01', '2027-07-31')
    RETURNING period_id INTO first_period_id;

    INSERT INTO public.class_periods (academic_year, period_number, start_date, end_date)
    VALUES (2027, 2, '2027-08-01', '2027-12-31');

    -- Staff must exist before their groups; students must be inserted after groups.
    INSERT INTO public.users (role_id) VALUES (3) RETURNING user_id INTO admin_id;
    INSERT INTO public.user_info
        (user_id, user_name, user_last_name, user_email, user_password_hash)
    VALUES (admin_id, 'Demo', 'Administrator', 'admin@englishland.example', demo_hash);

    INSERT INTO public.users (role_id) VALUES (2) RETURNING user_id INTO teacher_id;
    INSERT INTO public.user_info
        (user_id, user_name, user_last_name, user_email, user_password_hash)
    VALUES (teacher_id, 'Demo', 'Teacher', 'teacher@englishland.example', demo_hash);
    INSERT INTO public.teacher_info (teacher_id) VALUES (teacher_id);

    FOR demo_group IN
        SELECT * FROM (VALUES
            ('A', 'student@englishland.example', 'Student A'),
            ('B', 'student2@englishland.example', 'Student B')
        ) AS groups(letter, email, last_name)
    LOOP
        INSERT INTO public.classes
            (teacher_id, book_id, class_level, monthly_price, start_date, end_date,
             duration_months, period_id, group_letter)
        VALUES
            (teacher_id, a1_book_id, 'A1', 180.00, '2027-02-01', '2027-07-31',
             6, first_period_id, demo_group.letter)
        RETURNING class_id INTO group_id;

        INSERT INTO public.class_info (class_id, class_name, class_code)
        VALUES (group_id, 'A1 Basic - Group ' || demo_group.letter,
                'DEMO-2027-P1-A1-' || demo_group.letter);

        INSERT INTO public.users (role_id, class_id)
        VALUES (1, group_id) RETURNING user_id INTO student_id;
        INSERT INTO public.user_info
            (user_id, user_name, user_last_name, user_email, user_password_hash)
        VALUES (student_id, 'Demo', demo_group.last_name, demo_group.email, demo_hash);
    END LOOP;
END
$seed$;

COMMIT;
