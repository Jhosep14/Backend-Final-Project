import pool from "../db/postgres.js";
import { getClasses } from "./classesModel.js";

export async function getTeacherGroups(teacherId, requestedGroup) {
    const classes = await getClasses({ teacherId });
    const group = requestedGroup === undefined
        ? classes[0]
        : classes.find(item => String(item.id) === requestedGroup);

    return { classes, group };
}

export async function getTeacherClassResources(teacherId, classId) {
    const { rows } = await pool.query(`
        SELECT
            b.book_name AS "bookTitle",
            s.user_id AS "studentId",
            concat_ws(' ', profile.user_name, profile.user_last_name) AS "studentName",
            profile.user_email AS "studentEmail"
        FROM public.classes AS c
        JOIN public.book_info AS b ON b.book_id = c.book_id
        LEFT JOIN public.users AS s ON s.class_id = c.class_id
            AND s.role_id = (SELECT role_id FROM public.roles WHERE role_name = 'student')
        LEFT JOIN public.user_info AS profile ON profile.user_id = s.user_id
        WHERE c.teacher_id = $1 AND c.class_id = $2
        ORDER BY profile.user_last_name, profile.user_name, s.user_id
    `, [teacherId, classId]);

    return {
        bookTitle: rows[0]?.bookTitle,
        students: rows.filter(row => row.studentId !== null).map(row => ({
            id: row.studentId,
            name: row.studentName || "Student " + row.studentId,
            email: row.studentEmail,
        })),
    };
}
