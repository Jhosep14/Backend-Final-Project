-- Move the existing JavaScript cover and series metadata into PostgreSQL.
-- Apply after migration 007. Reapplying preserves populated metadata.
BEGIN;

SET LOCAL lock_timeout = '8s';

CREATE TABLE IF NOT EXISTS public.book_series (
    series_id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    series_name text NOT NULL UNIQUE
        CHECK (char_length(btrim(series_name)) BETWEEN 1 AND 80)
);

ALTER TABLE public.book_info
    ADD COLUMN IF NOT EXISTS series_id integer
        REFERENCES public.book_series (series_id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS book_cover_srcset text
        CHECK (char_length(btrim(book_cover_srcset)) > 0),
    ADD COLUMN IF NOT EXISTS book_cover_width integer CHECK (book_cover_width > 0),
    ADD COLUMN IF NOT EXISTS book_cover_height integer CHECK (book_cover_height > 0);

CREATE INDEX IF NOT EXISTS book_info_series_idx ON public.book_info (series_id);

INSERT INTO public.book_series (series_name)
VALUES ('Gateway'), ('Voices'), ('Ready For')
ON CONFLICT (series_name) DO NOTHING;

WITH metadata (code, series_name, filename, title, width, height) AS (
    VALUES
        ('ENG-A1-001', 'Gateway', 'gateway-a1', 'Gateway to the World A1', 425, 600),
        ('ENG-A2-001', 'Voices', 'voices-a2', 'Voices Elementary A2', 480, 600),
        ('ENG-B1-001', 'Voices', 'voices-b1', 'Voices Intermediate Plus B1', 464, 600),
        ('ENG-B2-001', 'Ready For', 'ready-b2', 'Ready for B2 First', 426, 600),
        ('ENG-C1-001', 'Voices', 'voices-c1', 'Voices Advanced C1', 640, 854),
        ('ENG-C2-001', 'Ready For', 'ready-c2', 'Ready for C2 Proficiency', 640, 906)
), covers AS (
    SELECT metadata.*, '/images/covers/' || filename || '.webp' AS cover_key,
        '/images/covers/' || filename || '-320.webp 320w, /images/covers/' ||
            filename || '.webp ' || width || 'w' AS srcset
    FROM metadata
)
UPDATE public.book_info AS book
SET series_id = COALESCE(book.series_id, series.series_id),
    book_cover_key = COALESCE(NULLIF(btrim(book.book_cover_key), ''), covers.cover_key),
    book_cover_srcset = CASE
        WHEN NULLIF(btrim(book.book_cover_key), '') IS NULL OR book.book_cover_key = covers.cover_key
        THEN COALESCE(book.book_cover_srcset, covers.srcset)
        ELSE book.book_cover_srcset END,
    book_cover_width = CASE
        WHEN NULLIF(btrim(book.book_cover_key), '') IS NULL OR book.book_cover_key = covers.cover_key
        THEN COALESCE(book.book_cover_width, covers.width)
        ELSE book.book_cover_width END,
    book_cover_height = CASE
        WHEN NULLIF(btrim(book.book_cover_key), '') IS NULL OR book.book_cover_key = covers.cover_key
        THEN COALESCE(book.book_cover_height, covers.height)
        ELSE book.book_cover_height END,
    -- Preserve the existing displayed titles for the two placeholder book names.
    book_name = CASE WHEN book.book_name = book.book_level || ' Student Book'
        THEN covers.title ELSE book.book_name END
FROM covers
JOIN public.book_series AS series ON series.series_name = covers.series_name
WHERE book.book_code = covers.code;

COMMIT;
