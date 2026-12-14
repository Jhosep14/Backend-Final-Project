import { getClassroom } from "../models/classroomModel.js";
import { getStudentTransferData } from "../models/transferModel.js";

export async function showClassroom(req, res) {
    return renderClassroom(req, res);
}

export async function renderClassroom(req, res, { status = 200, transferError = "", transferForm = {} } = {}) {
    const [{ groups }, transferData] = await Promise.all([
        getClassroom(req.session.userId),
        res.locals.viewerRole === "student" ? getStudentTransferData(req.session.userId) : null,
    ]);

    return res.status(status).render("classroom", {
        title: "Classroom",
        transferData,
        transferError,
        transferForm,
        transferMessage: req.query.transfer === "requested" ? "Transfer request sent. Your current group is unchanged." : "",
        groups: groups.map(group => ({
            ...group,
            activitiesUrl: `/classroom/${group.id}/activities`,
        })),
    });
}
