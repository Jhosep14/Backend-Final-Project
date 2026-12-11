BEGIN;

SET LOCAL lock_timeout = '8s';

-- Attendance and access-expiration records are no longer needed.
DROP TABLE IF EXISTS public.class_attendance, public.clearance RESTRICT;

DO $activities_panel$
DECLARE
    previous_group_check text;
BEGIN
    -- The TablePlus script may already have applied this migration.
    LOCK TABLE public.classes IN ACCESS EXCLUSIVE MODE;

    IF to_regclass('public.class_units') IS NOT NULL THEN
        IF to_regclass('public.class_posts') IS NULL
           OR to_regclass('public.class_post_replies') IS NULL
           OR to_regclass('public.class_links') IS NULL
           OR NOT EXISTS (
               SELECT 1
               FROM pg_constraint
               WHERE conrelid = 'public.classes'::regclass
                 AND conname = 'classes_period_group_letter_check'
           )
           OR NOT EXISTS (
               SELECT 1
               FROM pg_constraint
               WHERE conrelid = 'public.class_submissions'::regclass
                 AND conname = 'class_submissions_has_content'
           ) THEN
            RAISE EXCEPTION 'The Activities migration is partially applied. Review the schema before retrying.';
        END IF;

        RETURN;
    END IF;

    -- The original A/B constraint received a generated name.
    SELECT conname INTO STRICT previous_group_check
    FROM pg_constraint
    WHERE conrelid = 'public.classes'::regclass
      AND contype = 'c'
      AND cardinality(conkey) = 2
      AND conkey @> ARRAY(
          SELECT attnum
          FROM pg_attribute
          WHERE attrelid = 'public.classes'::regclass
            AND attname IN ('period_id', 'group_letter')
            AND NOT attisdropped
      );

    EXECUTE format('ALTER TABLE public.classes DROP CONSTRAINT %I', previous_group_check);

    -- Name groups by level, course, and group letter.
    ALTER TABLE public.classes
        ADD CONSTRAINT classes_period_group_letter_check CHECK (
            (period_id IS NULL AND group_letter IS NULL)
            OR (period_id IS NOT NULL AND group_letter IS NOT NULL AND group_letter ~ '^[A-Z]$')
        ),
        ADD COLUMN assessment_url text CHECK (assessment_url ~* '^https?://[^[:space:]/?#]+[^[:space:]]*$');

    UPDATE public.class_info AS info
    SET class_name = class.class_level || ' ' ||
        CASE class.class_level
            WHEN 'A1' THEN 'Basic'
            WHEN 'A2' THEN 'Basic'
            WHEN 'B1' THEN 'Pre Intermediate'
            WHEN 'B2' THEN 'Intermediate'
            WHEN 'C1' THEN 'Advanced'
            WHEN 'C2' THEN 'Advanced'
        END || ' - Group ' || class.group_letter
    FROM public.classes AS class
    WHERE info.class_id = class.class_id AND class.group_letter IS NOT NULL;

    -- Units are the sections in the Activities panel.
    CREATE TABLE public.class_units (
        unit_id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        class_id integer NOT NULL REFERENCES public.classes (class_id),
        title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (class_id, unit_id)
    );

    ALTER TABLE public.class_materials
        ADD COLUMN unit_id integer,
        ADD COLUMN description text CHECK (char_length(description) <= 4000);

    ALTER TABLE public.class_activities
        ADD COLUMN unit_id integer;

    -- Preserve existing classwork by giving it a unit when needed.
    INSERT INTO public.class_units (class_id, title)
    SELECT class_id, 'General'
    FROM (
        SELECT class_id FROM public.class_materials
        UNION
        SELECT class_id FROM public.class_activities
    ) AS existing_classwork;

    UPDATE public.class_materials AS material
    SET unit_id = unit.unit_id
    FROM public.class_units AS unit
    WHERE material.class_id = unit.class_id;

    UPDATE public.class_activities AS activity
    SET unit_id = unit.unit_id
    FROM public.class_units AS unit
    WHERE activity.class_id = unit.class_id;

    ALTER TABLE public.class_materials
        ALTER COLUMN unit_id SET NOT NULL,
        ADD CONSTRAINT class_materials_unit_fk
            FOREIGN KEY (class_id, unit_id) REFERENCES public.class_units (class_id, unit_id);

    ALTER TABLE public.class_activities
        ALTER COLUMN unit_id SET NOT NULL,
        ADD CONSTRAINT class_activities_unit_fk
            FOREIGN KEY (class_id, unit_id) REFERENCES public.class_units (class_id, unit_id);

    CREATE TABLE public.class_posts (
        post_id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        unit_id integer NOT NULL REFERENCES public.class_units (unit_id),
        created_by integer NOT NULL REFERENCES public.users (user_id),
        title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
        message text NOT NULL CHECK (char_length(btrim(message)) BETWEEN 1 AND 4000),
        created_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE public.class_post_replies (
        reply_id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        post_id integer NOT NULL REFERENCES public.class_posts (post_id) ON DELETE CASCADE,
        student_id integer NOT NULL REFERENCES public.users (user_id),
        message text NOT NULL CHECK (char_length(btrim(message)) BETWEEN 1 AND 2000),
        created_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE public.class_links (
        link_id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        unit_id integer NOT NULL REFERENCES public.class_units (unit_id),
        created_by integer NOT NULL REFERENCES public.users (user_id),
        title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
        link_type text NOT NULL CHECK (link_type IN ('link', 'video')),
        url text NOT NULL CHECK (url ~* '^https?://[^[:space:]/?#]+[^[:space:]]*$'),
        created_at timestamptz NOT NULL DEFAULT now()
    );

    -- One submission per student per classwork item, with one file, one URL, or both.
    ALTER TABLE public.class_submissions
        ALTER COLUMN file_name DROP NOT NULL,
        ALTER COLUMN file_type DROP NOT NULL,
        ALTER COLUMN file_content DROP NOT NULL,
        ADD COLUMN submission_url text CHECK (submission_url ~* '^https?://[^[:space:]/?#]+[^[:space:]]*$'),
        ADD CONSTRAINT class_submissions_has_content CHECK (
            num_nonnulls(file_name, file_type, file_content) IN (0, 3)
            AND (file_content IS NOT NULL OR submission_url IS NOT NULL)
        ),
        ADD CONSTRAINT class_submissions_file_at_most_5_mb
            CHECK (octet_length(file_content) <= 5242880);

    CREATE INDEX class_materials_unit_idx ON public.class_materials (class_id, unit_id);
    CREATE INDEX class_activities_unit_idx ON public.class_activities (class_id, unit_id);
    CREATE INDEX class_posts_unit_idx ON public.class_posts (unit_id, created_at, post_id);
    CREATE INDEX class_post_replies_post_idx ON public.class_post_replies (post_id, created_at, reply_id);
    CREATE INDEX class_links_unit_idx ON public.class_links (unit_id, created_at, link_id);

    ALTER TABLE public.class_units ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.class_posts ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.class_post_replies ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.class_links ENABLE ROW LEVEL SECURITY;
END
$activities_panel$;

COMMIT;
