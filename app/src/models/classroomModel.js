import pool from "../db/postgres.js";
import { formatPeriod } from "./classesModel.js";

export async function getClassroom(userId) {
    const { rows } = await pool.query(`
        SELECT
            c.class_id AS id,
            c.class_level AS level,
            ci.class_name AS name,
            COALESCE(p.start_date, c.start_date)::text AS "startDate",
            COALESCE(p.end_date, c.end_date)::text AS "endDate",
            CASE WHEN r.role_name = 'student' THEN c.assessment_url END AS "assessmentUrl",
            unit.title AS "latestUnitTitle",
            latest.title AS "latestActivityTitle"
        FROM public.users AS viewer
        JOIN public.roles AS r ON r.role_id = viewer.role_id
        JOIN public.classes AS c ON (
            r.role_name = 'admin'
            OR (r.role_name = 'teacher' AND c.teacher_id = viewer.user_id)
            OR (r.role_name = 'student' AND c.class_id = viewer.class_id)
        )
        JOIN public.class_info AS ci ON ci.class_id = c.class_id
        LEFT JOIN public.class_periods AS p ON p.period_id = c.period_id
        LEFT JOIN LATERAL (
            SELECT item.unit_id, item.title
            FROM (
                SELECT p.unit_id, p.title, p.created_at, p.post_id AS id, 'post' AS kind
                FROM public.class_posts AS p
                JOIN public.class_units AS u USING (unit_id)
                WHERE u.class_id = c.class_id
                UNION ALL
                SELECT unit_id, title, created_at, material_id AS id, 'material' AS kind
                FROM public.class_materials
                WHERE class_id = c.class_id
                UNION ALL
                SELECT l.unit_id, l.title, l.created_at, l.link_id AS id, 'link' AS kind
                FROM public.class_links AS l
                JOIN public.class_units AS u USING (unit_id)
                WHERE u.class_id = c.class_id
            ) AS item
            ORDER BY item.created_at DESC, item.id DESC, item.kind
            LIMIT 1
        ) AS latest ON true
        LEFT JOIN LATERAL (
            SELECT u.title
            FROM public.class_units AS u
            WHERE u.class_id = c.class_id
              AND (latest.unit_id IS NULL OR u.unit_id = latest.unit_id)
            ORDER BY u.created_at DESC, u.unit_id DESC
            LIMIT 1
        ) AS unit ON true
        WHERE viewer.user_id = $1
        ORDER BY c.class_level, c.class_id
    `, [userId]);

    const groups = rows.map(row => ({
        id: row.id,
        level: row.level,
        name: row.name,
        period: formatPeriod(row.startDate, row.endDate),
        latestUnitTitle: row.latestUnitTitle,
        latestActivityTitle: row.latestActivityTitle,
    }));

    return { groups, assessmentUrl: rows[0]?.assessmentUrl ?? null };
}
