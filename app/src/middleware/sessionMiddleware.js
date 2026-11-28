import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import pool from "../db/postgres.js";

const PgSessionStore = connectPgSimple(session);

if (!process.env.SESSION_SECRET) {
    throw new Error("SESSION_SECRET is required.");
}

export default session({
    name: "englishland.sid",
    secret: process.env.SESSION_SECRET,

    store: new PgSessionStore({
        pool,
        schemaName: "public",
        tableName: "user_sessions",
        createTableIfMissing: false,
    }),

    resave: false,
    saveUninitialized: false,

    cookie: {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        maxAge: 8 * 60 * 60 * 1000,
    },
});