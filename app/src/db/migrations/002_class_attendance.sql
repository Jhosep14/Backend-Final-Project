BEGIN;

SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS public.class_attendance (
    class_id integer NOT NULL REFERENCES public.classes (class_id),
    meeting_date date NOT NULL,
    meeting_time time without time zone NOT NULL,
    student_id integer NOT NULL REFERENCES public.users (user_id),
    status text NOT NULL CHECK (status IN ('present', 'late', 'absent')),
    recorded_by integer NOT NULL REFERENCES public.users (user_id),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    PRIMARY KEY (class_id, meeting_date, meeting_time, student_id)
);

ALTER TABLE public.class_attendance ENABLE ROW LEVEL SECURITY;

COMMIT;
