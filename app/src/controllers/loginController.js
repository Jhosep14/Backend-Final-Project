export function showLogin(req, res) {
    if (res.locals.isAuthenticated) return res.redirect("/home");

    res.render("home", {
        title: "Sign in",
        openLogin: true,
    });
}
