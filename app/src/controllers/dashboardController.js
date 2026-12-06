import { getAdminDirectory } from "../models/adminModel.js";
import { getTeacherClassResources, getTeacherGroups } from "../models/teacherModel.js";
import { showNotFound } from "./errorController.js";

export async function showDashboard(req, res) {
    const teacherId = req.session.userId;
    const { classes, group } = await getTeacherGroups(teacherId, req.query.group);
    if (!group && req.query.group !== undefined) return showNotFound(req, res);

    const resources = group ? await getTeacherClassResources(teacherId, group.id) : null;
    res.render("dashboard/dashboard", {
        title: "Teacher dashboard",
        classes,
        group,
        resources,
    });
}

export async function showAdminDashboard(req, res) {
    const directory = await getAdminDirectory();
    res.render("dashboard/admin-dashboard", {
        title: "Admin dashboard",
        directory,
        enabledForms: [],
    });
}
