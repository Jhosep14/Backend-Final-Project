export function showNotFound(req, res) {
    res.status(404).render("errors/error404", {
        title: "Page not found",
    });
}


export function showInternalError(error, req, res, next) {
    if (res.headersSent) {
        return next(error);
    }
    res.status(500).render("errors/error500", {
        title: "Internal Server Error",
    });
}