import { getBookCovers } from "../models/bookModel.js";

export async function showHome(req, res) {
    res.render("home", {
        title: "Home",
        bookCovers: await getBookCovers(),
    });
}
