BEGIN;

SET LOCAL lock_timeout = '8s';

DO $migration$
DECLARE
    legacy_item record;
    new_post_id integer;
BEGIN
    IF to_regclass('public.class_post_submissions') IS NOT NULL THEN
        RETURN;
    END IF;

    CREATE TABLE public.class_post_submissions (
        post_id integer NOT NULL REFERENCES public.class_posts (post_id) ON DELETE CASCADE,
        student_id integer NOT NULL REFERENCES public.users (user_id),
        file_name text,
        file_type text,
        file_content bytea CHECK (octet_length(file_content) BETWEEN 1 AND 5242880),
        submission_url text CHECK (submission_url ~* '^https?://[^[:space:]/?#]+[^[:space:]]*$'),
        submitted_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (post_id, student_id),
        CHECK (num_nonnulls(file_name, file_type, file_content) IN (0, 3)),
        CHECK (file_content IS NOT NULL OR submission_url IS NOT NULL)
    );
    ALTER TABLE public.class_post_submissions ENABLE ROW LEVEL SECURITY;

    IF to_regclass('public.class_activities') IS NULL OR to_regclass('public.class_submissions') IS NULL THEN
        RETURN;
    END IF;

    -- Give historical student submissions a post while preserving their original records.
    FOR legacy_item IN
        SELECT a.*
        FROM public.class_activities AS a
        WHERE EXISTS (SELECT 1 FROM public.class_submissions AS s WHERE s.activity_id = a.activity_id)
        ORDER BY a.activity_id
    LOOP
        INSERT INTO public.class_posts (unit_id, created_by, title, message, created_at)
        VALUES (
            legacy_item.unit_id, legacy_item.created_by,
            COALESCE(NULLIF(left(btrim(legacy_item.title), 120), ''), 'Classwork submissions'),
            COALESCE(NULLIF(left(btrim(legacy_item.instructions), 4000), ''), 'Student submissions.'),
            legacy_item.created_at
        ) RETURNING post_id INTO new_post_id;

        INSERT INTO public.class_post_submissions
            (post_id, student_id, file_name, file_type, file_content, submission_url, submitted_at)
        SELECT new_post_id, student_id, file_name, file_type, file_content, submission_url, submitted_at
        FROM public.class_submissions
        WHERE activity_id = legacy_item.activity_id;
    END LOOP;
END
$migration$;

COMMIT;
