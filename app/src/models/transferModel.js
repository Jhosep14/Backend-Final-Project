import pool from "../db/postgres.js";
import { moveStudentToGroup } from "./adminModel.js";

export class TransferRequestError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

function transferReason(value, required = false) {
    const reason = value ?? "";
    if (typeof reason !== "string" || reason.includes("\0") || reason.trim().length > 1000
        || (required && !reason.trim())) {
        throw new TransferRequestError(400, required
            ? "Enter a rejection reason between 1 and 1000 characters."
            : "The transfer reason must be text up to 1000 characters.");
    }
    return reason.trim();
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
        if (error.code === "23505" && error.constraint === "class_transfer_requests_active_student_idx") {
            throw new TransferRequestError(409, "You already have a transfer request awaiting a decision or completion.");
        }
        throw error;
    } finally {
        client.release();
    }
}

async function lockStudent(client, studentId) {
    const { rows: [student] } = await client.query(`
        SELECT u.user_id AS id, u.class_id AS "classId"
        FROM public.users AS u JOIN public.roles AS r USING (role_id)
        WHERE u.user_id = $1 AND r.role_name = 'student'
        FOR UPDATE OF u
    `, [studentId]);
    return student;
}

async function requireAdmin(client, adminId) {
    const { rowCount } = await client.query(`
        SELECT u.user_id
        FROM public.users AS u JOIN public.roles AS r USING (role_id)
        WHERE u.user_id = $1 AND r.role_name = 'admin'
        FOR SHARE OF u
    `, [adminId]);
    if (!rowCount) throw new TransferRequestError(403, "Only administrators can review or complete transfer requests.");
}

async function lockRequest(client, requestId) {
    const { rows: [request] } = await client.query(`
        SELECT * FROM public.class_transfer_requests WHERE request_id = $1 FOR UPDATE
    `, [requestId]);
    if (!request) throw new TransferRequestError(404, "This transfer request does not exist.");
    return request;
}

async function requireOriginalEnrollment(client, request) {
    const student = await lockStudent(client, request.student_id);
    if (!student || student.classId !== request.from_class_id) {
        throw new TransferRequestError(409,
            "The student's role or group has changed. Reject this request and ask the student to submit a new one.");
    }
}

export async function createTransferRequest(studentId, toClassId, reason) {
    const requestReason = transferReason(reason);
    return inTransaction(async client => {
        // Serialize requests for one student, including concurrent form submissions.
        const student = await lockStudent(client, studentId);
        if (!student) throw new TransferRequestError(403, "Only enrolled students can request a transfer.");
        if (student.classId === toClassId) {
            throw new TransferRequestError(400, "Choose a group different from your current group.");
        }
        const { rowCount: active } = await client.query(`
            SELECT request_id FROM public.class_transfer_requests
            WHERE student_id = $1 AND status IN ('requested', 'approved')
        `, [studentId]);
        if (active) throw new TransferRequestError(409, "You already have a transfer request awaiting a decision or completion.");
        const { rowCount: target } = await client.query(
            "SELECT class_id FROM public.classes WHERE class_id = $1 FOR KEY SHARE", [toClassId],
        );
        if (!target) throw new TransferRequestError(404, "Choose an existing class group.");
        const { rows: [request] } = await client.query(`
            INSERT INTO public.class_transfer_requests (student_id, from_class_id, to_class_id, request_reason)
            VALUES ($1, $2, $3, $4) RETURNING request_id AS id
        `, [studentId, student.classId, toClassId, requestReason]);
        return request.id;
    });
}

export async function approveTransferRequest(adminId, requestId) {
    return inTransaction(async client => {
        await requireAdmin(client, adminId);
        const request = await lockRequest(client, requestId);
        if (request.status !== "requested") {
            throw new TransferRequestError(409, "Only a requested transfer can be approved.");
        }
        await requireOriginalEnrollment(client, request);
        await client.query(`
            UPDATE public.class_transfer_requests
            SET status = 'approved', approved_by = $2, approved_at = clock_timestamp()
            WHERE request_id = $1
        `, [requestId, adminId]);
    });
}

export async function completeTransferRequest(adminId, requestId) {
    return inTransaction(async client => {
        await requireAdmin(client, adminId);
        const request = await lockRequest(client, requestId);
        if (request.status !== "approved") {
            throw new TransferRequestError(409, "Approve the request before completing the transfer.");
        }
        await requireOriginalEnrollment(client, request);
        if (!(await moveStudentToGroup(request.student_id, request.to_class_id, client))) {
            throw new TransferRequestError(409, "The student's enrollment could not be updated. Reload the request.");
        }
        await client.query(`
            UPDATE public.class_transfer_requests
            SET status = 'completed', completed_by = $2, completed_at = clock_timestamp()
            WHERE request_id = $1
        `, [requestId, adminId]);
    });
}

export async function rejectTransferRequest(adminId, requestId, reason) {
    const rejectionReason = transferReason(reason, true);
    return inTransaction(async client => {
        await requireAdmin(client, adminId);
        const request = await lockRequest(client, requestId);
        if (!["requested", "approved"].includes(request.status)) {
            throw new TransferRequestError(409, "Only a requested or approved transfer can be rejected.");
        }
        await client.query(`
            UPDATE public.class_transfer_requests
            SET status = 'rejected', rejected_by = $2, rejected_at = clock_timestamp(), rejection_reason = $3
            WHERE request_id = $1
        `, [requestId, adminId, rejectionReason]);
    });
}

async function listRequests(studentId = null) {
    const { rows } = await pool.query(`
        SELECT q.request_id AS id, q.student_id AS "studentId", q.status,
               q.from_class_id AS "fromClassId", q.to_class_id AS "toClassId",
               source.class_name AS "fromName", target.class_name AS "toName",
               q.request_reason AS reason, q.requested_at AS "requestedAt",
               q.approved_at AS "approvedAt", q.completed_at AS "completedAt",
               q.rejected_at AS "rejectedAt", q.rejection_reason AS "rejectionReason",
               concat_ws(' ', profile.user_name, profile.user_last_name) AS "studentName",
               profile.user_email AS "studentEmail", u.class_id AS "currentClassId",
               r.role_name AS "currentRole",
               concat_ws(' ', approver.user_name, approver.user_last_name) AS "approvedByName",
               concat_ws(' ', completer.user_name, completer.user_last_name) AS "completedByName",
               concat_ws(' ', rejecter.user_name, rejecter.user_last_name) AS "rejectedByName"
        FROM public.class_transfer_requests AS q
        JOIN public.users AS u ON u.user_id = q.student_id
        JOIN public.roles AS r USING (role_id)
        JOIN public.class_info AS source ON source.class_id = q.from_class_id
        JOIN public.class_info AS target ON target.class_id = q.to_class_id
        LEFT JOIN public.user_info AS profile ON profile.user_id = q.student_id
        LEFT JOIN public.user_info AS approver ON approver.user_id = q.approved_by
        LEFT JOIN public.user_info AS completer ON completer.user_id = q.completed_by
        LEFT JOIN public.user_info AS rejecter ON rejecter.user_id = q.rejected_by
        WHERE ($1::int IS NULL OR q.student_id = $1)
        ORDER BY CASE q.status WHEN 'requested' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END,
                 q.requested_at DESC, q.request_id DESC
    `, [studentId]);
    return rows.map(request => ({
        ...request,
        stale: request.currentRole !== "student" || request.currentClassId !== request.fromClassId,
    }));
}

export function getAdminTransferRequests() {
    return listRequests();
}

export async function getStudentTransferData(studentId) {
    const [enrollment, choices, requests] = await Promise.all([
        pool.query(`
            SELECT u.class_id AS id, i.class_name AS name
            FROM public.users AS u JOIN public.roles AS r USING (role_id)
            JOIN public.class_info AS i ON i.class_id = u.class_id
            WHERE u.user_id = $1 AND r.role_name = 'student'
        `, [studentId]),
        pool.query(`
            SELECT c.class_id AS id, i.class_name AS name, i.class_code AS code,
                   to_char(c.start_date, 'Mon YYYY') || ' – ' || to_char(c.end_date, 'Mon YYYY') AS period
            FROM public.classes AS c JOIN public.class_info AS i USING (class_id)
            JOIN public.users AS u ON u.user_id = $1
            JOIN public.roles AS r ON r.role_id = u.role_id
            WHERE r.role_name = 'student' AND c.class_id <> u.class_id
            ORDER BY c.start_date, c.class_level, i.class_name, c.class_id
        `, [studentId]),
        listRequests(studentId),
    ]);
    return {
        currentGroup: enrollment.rows[0] ?? null,
        groups: choices.rows,
        requests,
        activeRequest: requests.find(request => ["requested", "approved"].includes(request.status)) ?? null,
    };
}
