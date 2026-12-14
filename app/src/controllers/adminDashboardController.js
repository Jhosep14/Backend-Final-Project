import bcrypt from "bcrypt";
import {
    AdminOperationError, getAdminDirectory, moveStudentToGroup,
    editProfile, createAccount, changeAccountRole, assignGroupTeacher, createGroup, editGroup,
} from "../models/adminModel.js";
import { getAdminTransferRequests } from "../models/transferModel.js";

export async function showAdminDashboard(req, res) {
    return renderAdminDashboard(req, res);
}

export async function renderAdminDashboard(req, res, { status = 200, transferError = "", transferForm = {} } = {}) {
    const [directory, transferRequests] = await Promise.all([getAdminDirectory(), getAdminTransferRequests()]);
    const transferMessages = {
        approved: "Request approved. The student remains in their current group until completion.",
        completed: "Transfer completed. The student is now enrolled in the requested group.",
        rejected: "Transfer request rejected. The student's enrollment is unchanged.",
    };
    return res.status(status).render("dashboard/admin-dashboard", {
        title: "Admin dashboard",
        directory,
        transferRequests,
        transferError,
        transferForm,
        transferMessage: Object.hasOwn(transferMessages, req.query.transfer) ? transferMessages[req.query.transfer] : "",
        enabledForms: [
            "createAccount", "editProfile", "changeRole", "createGroup",
            "editGroup", "assignTeacher", "moveStudent",
        ],
    });
}
function positiveId(value) {
    if (
        typeof value !== "string" ||
        !/^[1-9]\d{0,9}$/.test(value) ||
        Number(value) > 2147483647
    ) {
        return null;
    }

    return Number(value);
}

function requiredId(value, label) {
    const id = positiveId(value);
    if (!id) throw new AdminOperationError(400, `Enter a valid ${label} ID.`);
    return id;
}

function readText(value) {
    return typeof value === "string" ? value.trim() : "";
}

function profileFields(body) {
    const firstName = readText(body.firstName);
    const lastName = readText(body.lastName);
    const email = readText(body.email).toLowerCase();
    const dateOfBirth = readText(body.dateOfBirth);
    if (!firstName || !lastName || firstName.length > 80 || lastName.length > 80
        || firstName.includes("\0") || lastName.includes("\0")
        || email.length > 254 || email.includes("\0") || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new AdminOperationError(400, "Enter a valid first name, last name, and email address.");
    }
    if (dateOfBirth) {
        const date = new Date(`${dateOfBirth}T00:00:00Z`);
        const today = new Intl.DateTimeFormat("en-CA", {
            year: "numeric", month: "2-digit", day: "2-digit", timeZone: "America/Lima",
        }).format(new Date());
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth) || dateOfBirth.startsWith("0000")
            || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== dateOfBirth
            || dateOfBirth > today) {
            throw new AdminOperationError(400, "Enter a valid date of birth that is not in the future.");
        }
    }
    return { firstName, lastName, email, dateOfBirth };
}

function roleFields(body) {
    const role = readText(body.role);
    if (!["student", "teacher", "admin"].includes(role)) {
        throw new AdminOperationError(400, "Choose student, teacher, or admin as the account role.");
    }
    return { role, classId: role === "student" ? requiredId(body.classId, "class") : null };
}

function groupFields(body) {
    const name = readText(body.name);
    const code = readText(body.code);
    const level = readText(body.level);
    const monthlyPrice = readText(body.monthlyPrice);
    const groupLetter = readText(body.groupLetter);
    if (!name || name.length > 120 || name.includes("\0") || !code || code.length > 80 || code.includes("\0")) {
        throw new AdminOperationError(400, "Enter a group name up to 120 characters and a class code up to 80 characters.");
    }
    if (!["A1", "A2", "B1", "B2", "C1", "C2"].includes(level) || !/^[A-Z]$/.test(groupLetter)) {
        throw new AdminOperationError(400, "Choose a valid level and a group letter from A to Z.");
    }
    if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(monthlyPrice)) {
        throw new AdminOperationError(400, "Enter a nonnegative monthly price up to 99999999.99 with at most two decimal places.");
    }
    return { name, code, level, monthlyPrice, groupLetter, periodId: requiredId(body.periodId, "period") };
}

function saveOperation(save) {
    return async (req, res) => {
        try {
            return await save(req, res);
        } catch (error) {
            if (error instanceof AdminOperationError) {
                return res.status(error.status).send(error.message);
            }
            if (error.code === "23505") {
                const messages = {
                    user_info_user_email_key: "That email address is already in use.",
                    class_info_class_code_key: "That class code is already in use.",
                    classes_period_level_group_idx: "That group letter is already used for this level and period.",
                };
                return res.status(409).send(messages[error.constraint] ?? "That record already exists.");
            }
            if (error.code === "23503") {
                return res.status(409).send("A related account or group changed. Reload the dashboard and try again.");
            }
            throw error;
        }
    };
}

export const saveAccount = saveOperation(async (req, res) => {
    const fields = { ...profileFields(req.body ?? {}), ...roleFields(req.body ?? {}) };
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (password.length < 12 || Buffer.byteLength(password, "utf8") > 72) {
        throw new AdminOperationError(400, "Use an initial password of at least 12 characters and at most 72 UTF-8 bytes.");
    }
    const passwordHash = await bcrypt.hash(password, 12);
    await createAccount({ ...fields, passwordHash });
    return res.redirect(303, "/admin-dashboard#directory");
});

export const saveAccountProfile = saveOperation(async (req, res) => {
    const accountId = requiredId(req.body?.accountId, "account");
    const { firstName, lastName, email, dateOfBirth } = profileFields(req.body ?? {});
    if (!(await editProfile(accountId, firstName, lastName, email, dateOfBirth))) {
        throw new AdminOperationError(404, "Choose an existing account.");
    }
    if (accountId === req.session.userId) req.session.userName = firstName;
    return res.redirect(303, "/admin-dashboard#directory");
});

export const saveAccountRole = saveOperation(async (req, res) => {
    const accountId = requiredId(req.body?.accountId, "account");
    const { role, classId } = roleFields(req.body ?? {});
    if (!(await changeAccountRole(accountId, role, classId))) {
        throw new AdminOperationError(404, "Choose an existing account.");
    }
    const redirect = accountId === req.session.userId && role !== "admin" ? "/home" : "/admin-dashboard#directory";
    return res.redirect(303, redirect);
});

export const saveTeacherAssignment = saveOperation(async (req, res) => {
    const classId = requiredId(req.body?.classId, "class");
    const teacherId = requiredId(req.body?.teacherId, "teacher");
    if (!(await assignGroupTeacher(classId, teacherId))) {
        throw new AdminOperationError(404, "Choose an existing class group.");
    }
    return res.redirect(303, "/admin-dashboard#directory");
});

export const saveGroup = saveOperation(async (req, res) => {
    const fields = groupFields(req.body ?? {});
    const teacherId = requiredId(req.body?.teacherId, "teacher");
    await createGroup({ ...fields, teacherId });
    return res.redirect(303, "/admin-dashboard#directory");
});

export const saveGroupDetails = saveOperation(async (req, res) => {
    const classId = requiredId(req.body?.classId, "class");
    const fields = groupFields(req.body ?? {});
    if (!(await editGroup(classId, fields))) {
        throw new AdminOperationError(404, "Choose an existing class group.");
    }
    return res.redirect(303, "/admin-dashboard#directory");
});

export async function saveStudentGroup(req, res) {
    const studentId = positiveId(req.body?.studentId);
    const classId = positiveId(req.body?.classId);

    if (!studentId || !classId) {
        return res.status(400).send(
            "Enter valid student and class IDs."
        );
    }

    const updated = await moveStudentToGroup(studentId, classId);

    if (!updated) {
        return res.status(404).send(
            "Choose an existing student and class group."
        );
    }

    return res.redirect(303, "/admin-dashboard#directory");
}
