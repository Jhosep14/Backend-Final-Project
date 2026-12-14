import { getTeacherClassResources, getTeacherGroups } from "../models/teacherModel.js";
import { showNotFound } from "./errorController.js";

export async function showTeacherDashboard(req, res) {
    const teacherId = req.session.userId;
    const { classes, group } = await getTeacherGroups(teacherId, req.query.group);
    if (!group && req.query.group !== undefined) return showNotFound(req, res);

    const resources = group ? await getTeacherClassResources(teacherId, group.id) : null;
    res.render("dashboard/teacher-dashboard", {
        title: "Teacher dashboard",
        classes,
        group: group ? {
            ...group,
            activitiesUrl: `/classroom/${group.id}/activities`,
        } : null,
        resources,
    });
}
