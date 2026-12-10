import { basename } from "node:path";
import { fileTypeFromBuffer } from "file-type";
import pool from "../db/postgres.js";
import { formatPeriod } from "./classesModel.js";

export class ActivityInputError extends Error { }

const MB = 1024 * 1024;
const acceptedMimes = new Set([
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.oasis.opendocument.text",
    "application/rtf",
    "image/jpeg", "image/png", "image/webp", "image/gif", "image/avif",
    "image/heic", "image/heif", "image/heic-sequence", "image/heif-sequence",
]);

function queryForClass({ classId, userId }, sql, values = []) {
    return pool.query(`
        WITH class_access AS (
            SELECT c.class_id, u.user_id, r.role_name
            FROM public.classes AS c
            JOIN public.users AS u ON u.user_id = $2
            JOIN public.roles AS r ON r.role_id = u.role_id
            WHERE c.class_id = $1
              AND (
                  r.role_name = 'admin'
                  OR (r.role_name = 'teacher' AND c.teacher_id = u.user_id)
                  OR (r.role_name = 'student' AND u.class_id = c.class_id)
              )
        )
        ${sql}
    `, [classId, userId, ...values]);
}

function formId(value, label) {
    if (typeof value !== "string" || !/^[1-9]\d{0,9}$/.test(value) ||
        Number(value) > 2147483647) {
        throw new ActivityInputError(`Choose a valid ${label}.`);
    }
    return Number(value);
}

function text(value, label, max, optional = false) {
    const result = typeof value === "string" ? value.trim() : "";
    if ((!result && !optional) || result.includes("\0") || result.length > max) {
        throw new ActivityInputError(`${label} must be valid text up to ${max} characters.`);
    }
    return result;
}

function httpUrl(value) {
    if (typeof value !== "string" || value.length > 2048) return null;
    const address = value.trim();
    if (!URL.canParse(address)) return null;

    const url = new URL(address);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
        return null;
    }
    return url.href;
}

function submittedUrl(value) {
    const url = httpUrl(value);
    if (!url) throw new ActivityInputError("Enter a valid HTTP or HTTPS link.");
    return url;
}

function limaDeadline(value) {
    if (!value) return null;

    // The browser sends a local date and time. Use UTC here only to check the calendar.
    if (typeof value !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
        throw new ActivityInputError("Enter a valid deadline in Lima time.");
    }
    const checked = new Date(`${value}:00Z`);
    if (!Number.isFinite(checked.getTime()) || checked.toISOString().slice(0, 16) !== value) {
        throw new ActivityInputError("Enter a valid deadline in Lima time.");
    }
    return value;
}

async function uploadValues(file, maxMB) {
    if (!Buffer.isBuffer(file?.buffer) || !file.buffer.length || file.buffer.length > maxMB * MB) {
        throw new ActivityInputError(`Choose one nonempty file up to ${maxMB} MB.`);
    }

    const name = text(basename(file.originalname.replaceAll("\\", "/")), "File name", 255);
    const detected = await fileTypeFromBuffer(file.buffer).catch(() => null);
    let mime = detected?.mime;

    if (!mime && /\.txt$/i.test(name) && !file.buffer.includes(0)) {
        try {
            new TextDecoder("utf-8", { fatal: true }).decode(file.buffer);
            mime = "text/plain";
        } catch {
            throw new ActivityInputError("Save the text file as UTF-8 and try again.");
        }
    }
    if (mime !== "text/plain" && !acceptedMimes.has(mime)) {
        throw new ActivityInputError("Choose a supported document or image.");
    }
    return [name, mime, file.buffer];
}

function groupBy(rows, key) {
    const groups = new Map();
    for (const row of rows) {
        const id = row[key];
        if (!groups.has(id)) groups.set(id, []);
        groups.get(id).push(row);
    }
    return groups;
}

export async function getActivitiesPanel(scope) {
    const { rows: [classroom] } = await queryForClass(scope, `
        SELECT c.class_id AS id, c.class_level AS level, i.class_name AS name,
               i.class_code AS code, COALESCE(p.start_date, c.start_date)::text AS "startDate",
               COALESCE(p.end_date, c.end_date)::text AS "endDate"
        FROM class_access AS access
        JOIN public.classes AS c USING (class_id)
        JOIN public.class_info AS i USING (class_id)
        LEFT JOIN public.class_periods AS p ON p.period_id = c.period_id
    `);
    if (!classroom) return null;

    const [units, items, worksheets, replies, submissions] = await Promise.all([
        queryForClass(scope, `
            SELECT u.unit_id AS id, u.title
            FROM class_access AS access JOIN public.class_units AS u USING (class_id)
            ORDER BY u.created_at, u.unit_id
        `),
        queryForClass(scope, `
            SELECT u.unit_id AS "unitId", item.*
            FROM class_access AS access JOIN public.class_units AS u USING (class_id)
            JOIN LATERAL (
                SELECT 'post' AS type, p.post_id AS id, p.title, p.message AS description,
                       NULL::text AS url, NULL::text AS "fileName", p.created_at AS "createdAt"
                FROM public.class_posts AS p WHERE p.unit_id = u.unit_id
                UNION ALL
                SELECT 'material', m.material_id, m.title, m.description, NULL::text,
                       m.file_name, m.created_at
                FROM public.class_materials AS m WHERE m.class_id = u.class_id AND m.unit_id = u.unit_id
                UNION ALL
                SELECT l.link_type, l.link_id, l.title, NULL::text, l.url, NULL::text, l.created_at
                FROM public.class_links AS l WHERE l.unit_id = u.unit_id
            ) AS item ON true
        `),
        queryForClass(scope, `
            SELECT a.activity_id AS id, a.unit_id AS "unitId", a.title, a.instructions,
                   a.file_name AS "fileName", a.due_at AS "dueAt", a.created_at AS "createdAt",
                   COALESCE(a.due_at <= now(), false) AS closed
            FROM class_access AS access JOIN public.class_activities AS a USING (class_id)
            ORDER BY a.created_at, a.activity_id
        `),
        queryForClass(scope, `
            SELECT p.post_id AS "postId", reply.message,
                   COALESCE(NULLIF(concat_ws(' ', i.user_name, i.user_last_name), ''), 'Student') AS author
            FROM class_access AS access
            JOIN public.class_units AS u USING (class_id)
            JOIN public.class_posts AS p USING (unit_id)
            JOIN public.class_post_replies AS reply USING (post_id)
            LEFT JOIN public.user_info AS i ON i.user_id = reply.student_id
            ORDER BY reply.created_at, reply.reply_id
        `),
        queryForClass(scope, `
            SELECT s.activity_id AS "activityId", s.student_id AS "studentId",
                   s.file_name AS "fileName", s.submission_url AS "submissionUrl",
                   s.submitted_at AS "submittedAt",
                   NULLIF(concat_ws(' ', i.user_name, i.user_last_name), '') AS "studentName"
            FROM class_access AS access
            JOIN public.class_activities AS a USING (class_id)
            JOIN public.class_submissions AS s USING (activity_id)
            LEFT JOIN public.user_info AS i ON i.user_id = s.student_id
            WHERE access.role_name IN ('teacher', 'admin') OR s.student_id = access.user_id
            ORDER BY s.submitted_at DESC, s.student_id
        `),
    ]);

    const repliesByPost = groupBy(replies.rows, "postId");
    const unitItems = [
        ...items.rows.map(item => ({
            ...item,
            url: httpUrl(item.url),
            replies: item.type === "post" ? repliesByPost.get(item.id) ?? [] : [],
        })),
        ...worksheets.rows.map(item => ({ ...item, type: "worksheet" })),
    ].sort((left, right) => left.createdAt - right.createdAt ||
        left.type.localeCompare(right.type) || left.id - right.id);
    const itemsByUnit = groupBy(unitItems, "unitId");

    return {
        classroom: {
            ...classroom,
            period: formatPeriod(classroom.startDate, classroom.endDate),
            url: "/classroom",
        },
        units: units.rows.map(unit => ({ ...unit, items: itemsByUnit.get(unit.id) ?? [] })),
        activities: worksheets.rows,
        submissionsByActivity: groupBy(
            submissions.rows.map(item => ({ ...item, submissionUrl: httpUrl(item.submissionUrl) })),
            "activityId",
        ),
    };
}

export async function createUnit(scope, form) {
    const { rowCount } = await queryForClass(scope, `
        INSERT INTO public.class_units (class_id, title)
        SELECT class_id, $3 FROM class_access WHERE role_name = 'teacher'
    `, [text(form.title, "Unit title", 120)]);
    return rowCount === 1;
}

export async function createPost(scope, form) {
    const { rowCount } = await queryForClass(scope, `
        INSERT INTO public.class_posts (unit_id, created_by, title, message)
        SELECT u.unit_id, access.user_id, $4, $5
        FROM class_access AS access JOIN public.class_units AS u USING (class_id)
        WHERE access.role_name = 'teacher' AND u.unit_id = $3
    `, [formId(form.unitId, "unit"), text(form.title, "Title", 120),
    text(form.message, "Message", 4000)]);
    return rowCount === 1;
}

export async function createMaterial(scope, form, file) {
    const values = [formId(form.unitId, "unit"), text(form.title, "Title", 120),
    text(form.description, "Description", 4000, true), ...await uploadValues(file, 10)];
    const { rowCount } = await queryForClass(scope, `
        INSERT INTO public.class_materials
            (class_id, unit_id, uploaded_by, title, description, file_name, file_type, file_content)
        SELECT u.class_id, u.unit_id, access.user_id, $4, $5, $6, $7, $8
        FROM class_access AS access JOIN public.class_units AS u USING (class_id)
        WHERE access.role_name = 'teacher' AND u.unit_id = $3
    `, values);
    return rowCount === 1;
}

export async function createWorksheet(scope, form, file) {
    const values = [formId(form.unitId, "unit"), text(form.title, "Title", 120),
    text(form.instructions, "Instructions", 4000), limaDeadline(form.dueAt),
    ...await uploadValues(file, 10)];
    const { rowCount } = await queryForClass(scope, `
        INSERT INTO public.class_activities
            (class_id, unit_id, created_by, title, instructions, due_at, file_name, file_type, file_content)
        SELECT u.class_id, u.unit_id, access.user_id, $4, $5,
               $6::timestamp AT TIME ZONE 'America/Lima', $7, $8, $9
        FROM class_access AS access JOIN public.class_units AS u USING (class_id)
        WHERE access.role_name = 'teacher' AND u.unit_id = $3
    `, values);
    return rowCount === 1;
}

async function createLink(scope, form, type) {
    const { rowCount } = await queryForClass(scope, `
        INSERT INTO public.class_links (unit_id, created_by, title, link_type, url)
        SELECT u.unit_id, access.user_id, $4, $5, $6
        FROM class_access AS access JOIN public.class_units AS u USING (class_id)
        WHERE access.role_name = 'teacher' AND u.unit_id = $3
    `, [formId(form.unitId, "unit"), text(form.title, "Title", 120), type, submittedUrl(form.url)]);
    return rowCount === 1;
}

export function createExternalLink(scope, form) {
    return createLink(scope, form, "link");
}

export function createVideoLink(scope, form) {
    return createLink(scope, form, "video");
}

export async function replyToPost(scope, form) {
    const { rowCount } = await queryForClass(scope, `
        INSERT INTO public.class_post_replies (post_id, student_id, message)
        SELECT p.post_id, access.user_id, $4
        FROM class_access AS access
        JOIN public.class_units AS u USING (class_id)
        JOIN public.class_posts AS p USING (unit_id)
        WHERE access.role_name = 'student' AND p.post_id = $3
    `, [formId(form.postId, "post"), text(form.message, "Reply", 2000)]);
    return rowCount === 1;
}

async function saveSubmission(scope, activityId, url, [name, mime, bytes]) {
    const { rowCount } = await queryForClass(scope, `
        INSERT INTO public.class_submissions AS existing
            (activity_id, student_id, submission_url, file_name, file_type, file_content)
        SELECT a.activity_id, access.user_id, $4, $5, $6, $7
        FROM class_access AS access JOIN public.class_activities AS a USING (class_id)
        WHERE access.role_name = 'student' AND a.activity_id = $3
          AND (a.due_at IS NULL OR a.due_at > now())
        ON CONFLICT (activity_id, student_id) DO UPDATE
        SET submission_url = COALESCE(EXCLUDED.submission_url, existing.submission_url),
            file_name = COALESCE(EXCLUDED.file_name, existing.file_name),
            file_type = COALESCE(EXCLUDED.file_type, existing.file_type),
            file_content = COALESCE(EXCLUDED.file_content, existing.file_content),
            submitted_at = now()
    `, [activityId, url, name, mime, bytes]);
    return rowCount === 1;
}

export function submitLink(scope, form) {
    return saveSubmission(scope, formId(form.activityId, "worksheet"), submittedUrl(form.url),
        [null, null, null]);
}

export async function submitFile(scope, form, file) {
    const activityId = formId(form.activityId, "worksheet");
    return saveSubmission(scope, activityId, null, await uploadValues(file, 5));
}

const downloads = {
    material: `
        SELECT m.file_name AS name, m.file_content AS bytes
        FROM class_access AS access JOIN public.class_materials AS m USING (class_id)
        WHERE m.material_id = $3
    `,
    worksheet: `
        SELECT a.file_name AS name, a.file_content AS bytes
        FROM class_access AS access JOIN public.class_activities AS a USING (class_id)
        WHERE a.activity_id = $3 AND a.file_content IS NOT NULL
    `,
    submission: `
        SELECT s.file_name AS name, s.file_content AS bytes
        FROM class_access AS access
        JOIN public.class_activities AS a USING (class_id)
        JOIN public.class_submissions AS s USING (activity_id)
        WHERE a.activity_id = $3 AND s.student_id = $4 AND s.file_content IS NOT NULL
          AND (access.role_name IN ('teacher', 'admin') OR s.student_id = access.user_id)
    `,
};

export async function getActivityDownload(scope, { kind, itemId, studentId }) {
    if (!Object.hasOwn(downloads, kind)) return null;
    const values = kind === "submission" ? [itemId, studentId] : [itemId];
    const { rows } = await queryForClass(scope, downloads[kind], values);
    return rows[0] ?? null;
}
