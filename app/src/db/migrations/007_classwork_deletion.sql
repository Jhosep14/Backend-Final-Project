BEGIN;

SET LOCAL lock_timeout = '8s';

ALTER TABLE public.class_posts
    DROP CONSTRAINT class_posts_unit_id_fkey,
    ADD CONSTRAINT class_posts_unit_id_fkey
        FOREIGN KEY (unit_id) REFERENCES public.class_units (unit_id) ON DELETE CASCADE;

ALTER TABLE public.class_materials
    DROP CONSTRAINT class_materials_unit_fk,
    ADD CONSTRAINT class_materials_unit_fk
        FOREIGN KEY (class_id, unit_id)
        REFERENCES public.class_units (class_id, unit_id) ON DELETE CASCADE;

ALTER TABLE public.class_links
    DROP CONSTRAINT class_links_unit_id_fkey,
    ADD CONSTRAINT class_links_unit_id_fkey
        FOREIGN KEY (unit_id) REFERENCES public.class_units (unit_id) ON DELETE CASCADE;

-- Detach archived records from a removed unit while retaining their class and submissions.
ALTER TABLE IF EXISTS public.class_activities
    ALTER COLUMN unit_id DROP NOT NULL,
    DROP CONSTRAINT class_activities_unit_fk,
    ADD CONSTRAINT class_activities_unit_fk
        FOREIGN KEY (class_id, unit_id)
        REFERENCES public.class_units (class_id, unit_id) ON DELETE SET NULL (unit_id);

COMMIT;
