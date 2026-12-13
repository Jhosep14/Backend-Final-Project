import { timingSafeEqual } from "node:crypto";

export default function verifyFormToken(req, res, next) {
    const token = req.body?._csrf;

    const submitted = Buffer.from(
        typeof token === "string" ? token : ""
    );

    const expected = Buffer.from(
        req.session.csrfToken ?? ""
    );

    if (
        !expected.length ||
        submitted.length !== expected.length ||
        !timingSafeEqual(submitted, expected)
    ) {
        return res.status(403).send(
            "This form expired. Reload the dashboard and try again."
        );
    }

    next();
}