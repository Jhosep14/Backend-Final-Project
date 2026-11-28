import express from "express";
import path from "path";
import { fileURLToPath } from "node:url";
import bookRoutes from "./routes/bookRoutes.js";
import classRoutes from "./routes/classesRoutes.js";
import aboutRoutes from "./routes/aboutRoutes.js";
import loginRoutes from "./routes/loginRoutes.js";
import { randomBytes } from "node:crypto";
import sessionMiddleware from "./middleware/sessionMiddleware.js";
import errorRoutes from "./routes/errorRoutes.js";
import { showInternalError } from "./controllers/errorController.js";



const app = express();

const currentDir = path.dirname(fileURLToPath(import.meta.url));

app.set("view engine", "ejs");
app.set("views", path.join(currentDir, "views"));

// Render forwards HTTPS requests through its proxy.
if (process.env.NODE_ENV === "production") {
    app.set("trust proxy", 1);
}

// Parse the fields submitted by your HTML forms.
app.use(express.urlencoded({
    extended: false,
    limit: "10kb",
}));

app.use(sessionMiddleware);

// Supply the CSRF field your login dialog already supports.
app.use((req, res, next) => {
    req.session.csrfToken ??= randomBytes(32).toString("hex");
    res.locals.csrfToken = req.session.csrfToken;
    next();
});


// Routing files
app.use(express.static(path.join(currentDir, "../../public")));
app.use("/book", bookRoutes);
app.use("/classes", classRoutes);
app.use("/about", aboutRoutes)
app.use("/login", loginRoutes)

app.get("/", (req, res) => {
    res.redirect("/home");

});

app.get("/home", (req, res) => {
    res.render("home", {
        title: 'Home Page',
        description: 'Welcome to our website!'
    });
});

app.get("/test-500", (req, res) => {
    throw new Error("Intentional test error");
});

// Error handlers
app.use(errorRoutes);
app.use(showInternalError);

export default app;