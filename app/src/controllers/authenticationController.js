import bcrypt from "bcrypt";
import { timingSafeEqual } from "node:crypto";
import { findUserByEmail } from "../models/userModel.js";
import { getBookCovers } from "../models/bookModel.js";

// Reopen the login dialog with an error.
async function loginError(res, status, email, message) {
    return res.status(status).render("home", {
        title: "Sign in",
        loginEmail: email,
        loginError: message,
        bookCovers: await getBookCovers(),
    });
}

export async function signIn(req, res, next) {
    // 1. Read the submitted fields.
    const email = typeof req.body?.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";

    const password = typeof req.body?.password === "string"
        ? req.body.password
        : "";

    // 2. Verify the form's CSRF token against this session.
    const submittedToken = Buffer.from(
        typeof req.body?._csrf === "string" ? req.body._csrf : ""
    );

    const expectedToken = Buffer.from(
        req.session.csrfToken ?? ""
    );

    if (
        !expectedToken.length ||
        submittedToken.length !== expectedToken.length ||
        !timingSafeEqual(submittedToken, expectedToken)
    ) {
        return loginError(
            res, 403, email,
            "Your sign-in form expired. Please try again."
        );
    }

    // 3. Validate input before querying PostgreSQL.
    if (
        !email ||
        email.length > 254 ||
        !password ||
        Buffer.byteLength(password, "utf8") > 72
    ) {
        return loginError(
            res, 400, email,
            "Enter your email and password."
        );
    }

    // 4. Retrieve the account using your existing model.
    const user = await findUserByEmail(email);

    // 5. Compare the entered password with its stored hash.
    const matches = Boolean(user?.passwordHash) &&
        await bcrypt.compare(password, user.passwordHash);

    if (!matches) {
        return loginError(
            res, 401, email,
            "Invalid email or password."
        );
    }

    // 6. Replace the anonymous session after successful login.
    req.session.regenerate((error) => {
        if (error) return next(error);

        req.session.userId = user.id;
        req.session.userName = user.userName;

        // 7. Save to PostgreSQL before redirecting.
        req.session.save((error) => {
            if (error) return next(error);

            res.redirect(303, "/home");
        });
    });
}

export function signOut(req, res, next) {
    const submittedToken = Buffer.from(
        typeof req.body?._csrf === "string" ? req.body._csrf : ""
    );
    const expectedToken = Buffer.from(req.session.csrfToken ?? "");

    if (
        !expectedToken.length ||
        submittedToken.length !== expectedToken.length ||
        !timingSafeEqual(submittedToken, expectedToken)
    ) {
        return res.status(403).redirect("/home");
    }

    req.session.destroy((error) => {
        if (error) return next(error);

        res.clearCookie("englishland.sid");
        res.redirect(303, "/home");
    });
}
