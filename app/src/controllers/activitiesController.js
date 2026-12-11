import {
    ActivityInputError, getActivitiesPanel, getActivityDownload,
    createUnit, createPost, createMaterial, createExternalLink,
    createVideoLink, renameClasswork, removeClasswork, replyToPost, submitLink, submitFile,
} from "../models/activitiesModel.js";
import { showNotFound } from "./errorController.js";

function positiveId(value) {
    return typeof value === "string" && /^[1-9]\d{0,9}$/.test(value) &&
        Number(value) <= 2147483647 ? Number(value) : null;
}

function requestScope(req) {
    const classId = positiveId(req.params.classId);
    return classId ? { classId, userId: req.session.userId } : null;
}

export async function showActivitiesPanel(req, res) {
    const scope = requestScope(req);
    if (!scope) return showNotFound(req, res);

    const panel = await getActivitiesPanel(scope);
    if (!panel) return showNotFound(req, res);

    return res.render("dashboard/activities-panel", panel);
}

function saveActivity(save) {
    return async (req, res) => {
        const scope = requestScope(req);
        if (!scope) return showNotFound(req, res);

        try {
            const saved = await save(scope, req.body ?? {}, req.file);
            if (!saved) return showNotFound(req, res);
            return res.redirect(303, `/classroom/${scope.classId}/activities`);
        } catch (error) {
            if (error instanceof ActivityInputError) {
                return res.status(400).send(error.message);
            }
            throw error;
        }
    };
}

export const saveUnit = saveActivity(createUnit);
export const savePost = saveActivity(createPost);
export const saveMaterial = saveActivity(createMaterial);
export const saveExternalLink = saveActivity(createExternalLink);
export const saveVideoLink = saveActivity(createVideoLink);
export const saveClassworkTitle = saveActivity(renameClasswork);
export const deleteClasswork = saveActivity(removeClasswork);
export const saveReply = saveActivity(replyToPost);
export const saveStudentLink = saveActivity(submitLink);
export const saveStudentFile = saveActivity(submitFile);

export async function downloadActivityFile(req, res) {
    const scope = requestScope(req);
    const kind = req.params.kind;
    const itemId = positiveId(req.params.itemId);
    const studentId = positiveId(req.query.studentId);
    if (!scope || !itemId || (kind === "submission" && !studentId)) {
        return showNotFound(req, res);
    }

    const file = await getActivityDownload(scope, { kind, itemId, studentId });
    if (!file) return showNotFound(req, res);

    res.attachment(file.name);
    res.type("application/octet-stream");
    res.set("X-Content-Type-Options", "nosniff");
    return res.send(file.bytes);
}
