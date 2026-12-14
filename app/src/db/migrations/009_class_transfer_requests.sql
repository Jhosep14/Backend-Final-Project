-- Student group transfers: Requested -> Approved -> Completed, or Rejected.
-- Creates an empty workflow; existing student enrollments are unchanged.
BEGIN;

SET LOCAL lock_timeout = '8s';

CREATE TABLE IF NOT EXISTS public.class_transfer_requests (
    request_id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    student_id integer NOT NULL REFERENCES public.users (user_id),
    from_class_id integer NOT NULL REFERENCES public.classes (class_id),
    to_class_id integer NOT NULL REFERENCES public.classes (class_id),
    status text NOT NULL DEFAULT 'requested'
        CHECK (status IN ('requested', 'approved', 'completed', 'rejected')),
    request_reason text NOT NULL DEFAULT '' CHECK (char_length(request_reason) <= 1000),
    requested_at timestamptz NOT NULL DEFAULT now(),
    approved_by integer REFERENCES public.users (user_id),
    approved_at timestamptz,
    completed_by integer REFERENCES public.users (user_id),
    completed_at timestamptz,
    rejected_by integer REFERENCES public.users (user_id),
    rejected_at timestamptz,
    rejection_reason text CHECK (char_length(btrim(rejection_reason)) BETWEEN 1 AND 1000),
    CONSTRAINT class_transfer_requests_different_groups CHECK (from_class_id <> to_class_id),
    CONSTRAINT class_transfer_requests_actor_dates CHECK (
        num_nonnulls(approved_by, approved_at) IN (0, 2)
        AND num_nonnulls(completed_by, completed_at) IN (0, 2)
        AND num_nonnulls(rejected_by, rejected_at, rejection_reason) IN (0, 3)
    ),
    CONSTRAINT class_transfer_requests_dates CHECK (
        approved_at >= requested_at
        AND completed_at >= approved_at
        AND rejected_at >= COALESCE(approved_at, requested_at)
    ),
    CONSTRAINT class_transfer_requests_stage CHECK (
        (status = 'requested' AND approved_at IS NULL AND completed_at IS NULL AND rejected_at IS NULL)
        OR (status = 'approved' AND approved_at IS NOT NULL AND completed_at IS NULL AND rejected_at IS NULL)
        OR (status = 'completed' AND approved_at IS NOT NULL AND completed_at IS NOT NULL AND rejected_at IS NULL)
        OR (status = 'rejected' AND completed_at IS NULL AND rejected_at IS NOT NULL)
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS class_transfer_requests_active_student_idx
    ON public.class_transfer_requests (student_id)
    WHERE status IN ('requested', 'approved');
CREATE INDEX IF NOT EXISTS class_transfer_requests_student_idx
    ON public.class_transfer_requests (student_id, requested_at DESC, request_id DESC);
CREATE INDEX IF NOT EXISTS class_transfer_requests_queue_idx
    ON public.class_transfer_requests (status, requested_at, request_id);

ALTER TABLE public.class_transfer_requests ENABLE ROW LEVEL SECURITY;

COMMIT;
