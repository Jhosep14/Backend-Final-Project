import { findUserRole } from "../models/userModel.js";

export async function loadViewerRole(req, res, next) {
    if (req.session.userId) {
        res.locals.viewerRole = await findUserRole(req.session.userId);
    }
    next();
}

export function requireRole(...roles) {
    return (req, res, next) => {
        res.set("Cache-Control", "no-store");

        if (!req.session.userId) {
            return res.status(401).render("errors/access", {
                code: 401,
                title: "Sign in required",
                description: "Sign in to open this page.",
            });
        }

        if (!roles.includes(res.locals.viewerRole)) {
            return res.status(403).render("errors/access", {
                code: 403,
                title: "Access denied",
                description: "Your account does not have access to this page.",
            });
        }

        next();
    };
}
