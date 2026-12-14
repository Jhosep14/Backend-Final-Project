import { getBookCovers } from "../models/bookModel.js";

export async function showAbout(req, res) {
    res.render("about", {
        title: "About",
        bookCovers: await getBookCovers(),
    });
}
