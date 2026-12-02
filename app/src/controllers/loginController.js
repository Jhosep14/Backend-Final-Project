export function showLogin(req, res) {
    res.render("forms/login", {
        title: "Login",
    });
}

export function showDashboard(req, res) {
    res.render("dashboard/admin-panel", {
        title: "Dashboard",
    });
}

export function showSettings(req, res) {
    res.render("dashboard/settings", {
        title: "Settings",
    });
}