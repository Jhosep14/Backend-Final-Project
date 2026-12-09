import pool from "../db/postgres.js";

export async function getAdminDirectory() {
    const [groups, teachers, students, periods] = await Promise.all([
        pool.query(`
            SELECT
                c.class_id AS id,
                c.class_level AS level,
                ci.class_name AS name,
                ci.class_code AS code,
                concat_ws(' ', ui.user_name, ui.user_last_name) AS teacher
            FROM public.classes AS c
            LEFT JOIN public.class_info AS ci ON ci.class_id = c.class_id
            LEFT JOIN public.user_info AS ui ON ui.user_id = c.teacher_id
            ORDER BY c.class_level, ci.class_name, c.class_id
        `),
        pool.query(`
            SELECT
                u.user_id AS id,
                concat_ws(' ', ui.user_name, ui.user_last_name) AS name,
                ui.user_email AS email,
                count(c.class_id)::int AS "groupCount"
            FROM public.users AS u
            JOIN public.roles AS r ON r.role_id = u.role_id
            LEFT JOIN public.user_info AS ui ON ui.user_id = u.user_id
            LEFT JOIN public.classes AS c ON c.teacher_id = u.user_id
            WHERE r.role_name = 'teacher'
            GROUP BY u.user_id, ui.user_name, ui.user_last_name, ui.user_email
            ORDER BY ui.user_last_name, ui.user_name, u.user_id
        `),
        pool.query(`
            SELECT
                u.user_id AS id,
                concat_ws(' ', ui.user_name, ui.user_last_name) AS name,
                ui.user_email AS email,
                u.class_id AS "classId",
                ci.class_name AS "groupName"
            FROM public.users AS u
            JOIN public.roles AS r ON r.role_id = u.role_id
            LEFT JOIN public.user_info AS ui ON ui.user_id = u.user_id
            LEFT JOIN public.class_info AS ci ON ci.class_id = u.class_id
            WHERE r.role_name = 'student'
            ORDER BY ui.user_last_name, ui.user_name, u.user_id
        `),
        pool.query(`
            SELECT period_id AS id,
                   to_char(start_date, 'FMMonth') || ' – ' || to_char(end_date, 'FMMonth YYYY') AS label
            FROM public.class_periods
            ORDER BY start_date, period_id
        `),
    ]);

    return { groups: groups.rows, teachers: teachers.rows, students: students.rows, periods: periods.rows };
}
