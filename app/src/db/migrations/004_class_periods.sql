BEGIN;

SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS public.class_periods (
    period_id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    academic_year smallint NOT NULL,
    period_number smallint NOT NULL CHECK (period_number IN (1, 2)),
    start_date date NOT NULL,
    end_date date NOT NULL,
    UNIQUE (academic_year, period_number),
    CHECK (start_date <= end_date),
    CHECK (extract(year FROM start_date) = academic_year AND extract(year FROM end_date) = academic_year),
    EXCLUDE USING gist (daterange(start_date, end_date, '[]') WITH &&)
);

ALTER TABLE public.classes
    ADD COLUMN IF NOT EXISTS period_id integer REFERENCES public.class_periods (period_id),
    ADD COLUMN IF NOT EXISTS group_letter text CHECK (
        (period_id IS NULL AND group_letter IS NULL)
        OR (period_id IS NOT NULL AND group_letter IS NOT NULL AND group_letter IN ('A', 'B'))
    );

CREATE UNIQUE INDEX IF NOT EXISTS classes_period_level_group_idx
    ON public.classes (period_id, class_level, group_letter);

INSERT INTO public.class_periods (academic_year, period_number, start_date, end_date)
VALUES
    (2027, 1, DATE '2027-02-01', DATE '2027-07-31'),
    (2027, 2, DATE '2027-08-01', DATE '2027-12-31')
ON CONFLICT (academic_year, period_number) DO NOTHING;

ALTER TABLE public.class_periods ENABLE ROW LEVEL SECURITY;

COMMIT;
