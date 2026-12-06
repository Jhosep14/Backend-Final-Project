BEGIN;

SET LOCAL lock_timeout = '5s';

-- Keep class_id and class_code unique. The same level can belong to several groups.
ALTER TABLE public.classes
    DROP CONSTRAINT IF EXISTS classes_class_level_key;

COMMIT;
