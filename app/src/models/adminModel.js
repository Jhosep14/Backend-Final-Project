import pool from "../db/postgres.js";

export class AdminOperationError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

async function inTransaction(save) {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const result = await save(client);
        await client.query("COMMIT");
        return result;
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

async function getRoleId(client, role) {
    const { rows: [record] } = await client.query(
        "SELECT role_id FROM public.roles WHERE role_name = $1", [role],
    );
    if (!record) throw new AdminOperationError(400, "Choose an existing account role.");
    return record.role_id;
}

async function requireStudentGroup(client, role, classId) {
    if (role !== "student") return null;
    const { rowCount } = await client.query(
        "SELECT class_id FROM public.classes WHERE class_id = $1 FOR KEY SHARE", [classId],
    );
    if (!rowCount) throw new AdminOperationError(404, "Choose an existing class group for the student.");
    return classId;
}

async function requireAvailableEmail(client, email, userId = null) {
    const { rowCount } = await client.query(`
        SELECT user_id FROM public.user_info
        WHERE lower(user_email) = lower($1) AND user_id IS DISTINCT FROM $2::int
    `, [email, userId]);
    if (rowCount) throw new AdminOperationError(409, "That email address is already in use.");
}

async function requireTeacher(client, teacherId) {
    const { rowCount } = await client.query(`
        SELECT u.user_id
        FROM public.users AS u
        JOIN public.roles AS r USING (role_id)
        JOIN public.teacher_info AS t ON t.teacher_id = u.user_id
        WHERE u.user_id = $1 AND r.role_name = 'teacher'
        FOR UPDATE OF u
    `, [teacherId]);
    if (!rowCount) throw new AdminOperationError(404, "Choose an existing teacher account.");
}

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

export async function moveStudentToGroup(studentId, classId, client = pool) {
    const { rowCount } = await client.query(`
        UPDATE public.users AS u
        SET class_id = $2
        FROM public.roles AS r
        WHERE u.user_id = $1
          AND r.role_id = u.role_id
          AND r.role_name = 'student'
          AND EXISTS (
              SELECT 1
              FROM public.classes
              WHERE class_id = $2
          )
    `, [studentId, classId]);

    return rowCount === 1;
}

export async function editProfile(userId, user_name, user_last_name, user_email, user_dob) {
    return inTransaction(async client => {
        const { rowCount } = await client.query(
            "SELECT user_id FROM public.user_info WHERE user_id = $1 FOR UPDATE", [userId],
        );
        if (!rowCount) return false;
        await requireAvailableEmail(client, user_email, userId);
        const { rows: [updatedUser] } = await client.query(`
            UPDATE public.user_info
            SET user_name = $2,
                user_last_name = $3,
                user_email = $4,
                user_dob = NULLIF($5, '')::date
            WHERE user_id = $1
            RETURNING user_id
        `, [userId, user_name, user_last_name, user_email, user_dob]);
        return Boolean(updatedUser);
    });
}

export async function createAccount({ firstName, lastName, email, dateOfBirth, passwordHash, role, classId }) {
    return inTransaction(async client => {
        const roleId = await getRoleId(client, role);
        const studentGroup = await requireStudentGroup(client, role, classId);
        await requireAvailableEmail(client, email);
        const { rows: [account] } = await client.query(`
            INSERT INTO public.users (role_id, class_id)
            VALUES ($1, $2) RETURNING user_id AS id
        `, [roleId, studentGroup]);
        await client.query(`
            INSERT INTO public.user_info
                (user_id, user_name, user_last_name, user_email, user_dob, user_password_hash)
            VALUES ($1, $2, $3, $4, NULLIF($5, '')::date, $6)
        `, [account.id, firstName, lastName, email, dateOfBirth, passwordHash]);
        if (role === "teacher") {
            await client.query(
                "INSERT INTO public.teacher_info (teacher_id, role_id) VALUES ($1, $2)",
                [account.id, roleId],
            );
        }
        return account.id;
    });
}

export async function changeAccountRole(userId, role, classId) {
    return inTransaction(async client => {
        // Serialize role changes so concurrent requests cannot remove every admin.
        await client.query("SELECT role_id FROM public.roles WHERE role_name = 'admin' FOR UPDATE");
        const { rows: [account] } = await client.query(`
            SELECT u.user_id, r.role_name
            FROM public.users AS u JOIN public.roles AS r USING (role_id)
            WHERE u.user_id = $1 FOR UPDATE OF u
        `, [userId]);
        if (!account) return false;
        const roleId = await getRoleId(client, role);
        const studentGroup = await requireStudentGroup(client, role, classId);
        if (account.role_name === "admin" && role !== "admin") {
            const { rows: [admins] } = await client.query(`
                SELECT count(*)::int AS total FROM public.users AS u
                JOIN public.roles AS r USING (role_id) WHERE r.role_name = 'admin'
            `);
            if (admins.total <= 1) throw new AdminOperationError(409, "Keep at least one administrator account.");
        }
        if (account.role_name === "teacher" && role !== "teacher") {
            const { rowCount } = await client.query(
                "SELECT class_id FROM public.classes WHERE teacher_id = $1 LIMIT 1", [userId],
            );
            if (rowCount) throw new AdminOperationError(409, "Reassign this teacher's groups before changing their role.");
            await client.query("DELETE FROM public.teacher_info WHERE teacher_id = $1", [userId]);
        }
        await client.query(
            "UPDATE public.users SET role_id = $2, class_id = $3 WHERE user_id = $1",
            [userId, roleId, studentGroup],
        );
        if (role === "teacher") {
            await client.query(`
                INSERT INTO public.teacher_info (teacher_id, role_id) VALUES ($1, $2)
                ON CONFLICT (teacher_id) DO NOTHING
            `, [userId, roleId]);
        }
        return true;
    });
}

export async function assignGroupTeacher(classId, teacherId) {
    return inTransaction(async client => {
        // Lock the account before the group, matching the role-change lock order.
        await requireTeacher(client, teacherId);
        const { rowCount } = await client.query(
            "SELECT class_id FROM public.classes WHERE class_id = $1 FOR UPDATE", [classId],
        );
        if (!rowCount) return false;
        await client.query("UPDATE public.classes SET teacher_id = $2 WHERE class_id = $1", [classId, teacherId]);
        return true;
    });
}

async function getGroupResources(client, periodId, level) {
    const { rows: [period] } = await client.query(`
        SELECT start_date::text AS "startDate", end_date::text AS "endDate",
               (extract(month FROM end_date) - extract(month FROM start_date) + 1)::int AS duration
        FROM public.class_periods WHERE period_id = $1
    `, [periodId]);
    if (!period) throw new AdminOperationError(404, "Choose an existing class period.");
    const { rows: books } = await client.query(
        "SELECT book_id FROM public.book_info WHERE book_level = $1 ORDER BY book_id LIMIT 2", [level],
    );
    if (!books.length) throw new AdminOperationError(404, "No course book is configured for the selected level.");
    if (books.length > 1) {
        throw new AdminOperationError(409, "More than one course book is configured for this level. A single book is required to assign it automatically.");
    }
    return { ...period, bookId: books[0].book_id };
}

export async function createGroup({ name, code, level, monthlyPrice, periodId, groupLetter, teacherId }) {
    return inTransaction(async client => {
        const period = await getGroupResources(client, periodId, level);
        await requireTeacher(client, teacherId);
        const { rows: [group] } = await client.query(`
            INSERT INTO public.classes
                (teacher_id, book_id, class_level, monthly_price, start_date, end_date,
                 duration_months, period_id, group_letter)
            VALUES ($1, $2, $3, $4, $5::date, $6::date, $7, $8, $9)
            RETURNING class_id AS id
        `, [teacherId, period.bookId, level, monthlyPrice, period.startDate, period.endDate,
        period.duration, periodId, groupLetter]);
        await client.query(
            "INSERT INTO public.class_info (class_id, class_name, class_code) VALUES ($1, $2, $3)",
            [group.id, name, code],
        );
        return group.id;
    });
}

export async function editGroup(classId, { name, code, level, monthlyPrice, periodId, groupLetter }) {
    return inTransaction(async client => {
        const { rowCount } = await client.query(
            "SELECT class_id FROM public.classes WHERE class_id = $1 FOR UPDATE", [classId],
        );
        if (!rowCount) return false;
        const period = await getGroupResources(client, periodId, level);
        await client.query(`
            UPDATE public.classes
            SET book_id = $2, class_level = $3, monthly_price = $4,
                start_date = $5::date, end_date = $6::date, duration_months = $7,
                period_id = $8, group_letter = $9
            WHERE class_id = $1
        `, [classId, period.bookId, level, monthlyPrice, period.startDate, period.endDate,
        period.duration, periodId, groupLetter]);
        await client.query(`
            INSERT INTO public.class_info (class_id, class_name, class_code) VALUES ($1, $2, $3)
            ON CONFLICT (class_id) DO UPDATE
            SET class_name = EXCLUDED.class_name, class_code = EXCLUDED.class_code
        `, [classId, name, code]);
        return true;
    });
}
