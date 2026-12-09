BEGIN;

SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS public.class_materials (
    material_id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    class_id integer NOT NULL REFERENCES public.classes (class_id),
    uploaded_by integer NOT NULL REFERENCES public.users (user_id),
    title text NOT NULL,
    file_name text NOT NULL,
    file_type text NOT NULL,
    file_content bytea NOT NULL CHECK (octet_length(file_content) BETWEEN 1 AND 10485760),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.class_activities (
    activity_id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    class_id integer NOT NULL REFERENCES public.classes (class_id),
    created_by integer NOT NULL REFERENCES public.users (user_id),
    title text NOT NULL,
    instructions text NOT NULL,
    due_at timestamptz,
    file_name text,
    file_type text,
    file_content bytea CHECK (octet_length(file_content) BETWEEN 1 AND 10485760),
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK (num_nonnulls(file_name, file_type, file_content) IN (0, 3))
);

CREATE TABLE IF NOT EXISTS public.class_submissions (
    activity_id integer NOT NULL REFERENCES public.class_activities (activity_id) ON DELETE CASCADE,
    student_id integer NOT NULL REFERENCES public.users (user_id),
    file_name text NOT NULL,
    file_type text NOT NULL,
    file_content bytea NOT NULL CHECK (octet_length(file_content) BETWEEN 1 AND 10485760),
    submitted_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (activity_id, student_id)
);

CREATE INDEX IF NOT EXISTS class_materials_group_idx ON public.class_materials (class_id, material_id DESC);
CREATE INDEX IF NOT EXISTS class_activities_group_idx ON public.class_activities (class_id, activity_id DESC);

ALTER TABLE public.class_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_submissions ENABLE ROW LEVEL SECURITY;

COMMIT;
