import { getBookCovers } from "../models/bookModel.js";

export async function showLogin(req, res) {
    if (res.locals.isAuthenticated) return res.redirect("/home");

    res.render("home", {
        title: "Sign in",
        openLogin: true,
        bookCovers: await getBookCovers(),
    });
}
