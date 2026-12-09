import { getAdminDirectory } from "../models/adminModel.js";

export async function showAdminDashboard(req, res) {
    const directory = await getAdminDirectory();
    res.render("dashboard/admin-dashboard", {
        title: "Admin dashboard",
        directory,
        enabledForms: [],
    });
}
