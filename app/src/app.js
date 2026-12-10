import express from "express";
import path from "path";
import { fileURLToPath } from "node:url";
import bookRoutes from "./routes/bookRoutes.js";
import coursesRoutes from "./routes/coursesRoutes.js";
import classroomRoutes from "./routes/classroomRoutes.js";
import aboutRoutes from "./routes/aboutRoutes.js";
import loginRoutes from "./routes/loginRoutes.js";
import { randomBytes } from "node:crypto";
import sessionMiddleware from "./middleware/sessionMiddleware.js";
import errorRoutes from "./routes/errorRoutes.js";
import { showInternalError } from "./controllers/errorController.js";
import legacyDashboardRoutes from "./routes/legacyDashboardRoutes.js";
import teacherDashboardRoutes from "./routes/teacherDashboardRoutes.js";
import adminDashboardRoutes from "./routes/adminDashboardRoutes.js";
import { loadViewerRole } from "./middleware/roleAccess.js";
import { bookCovers } from "./models/bookCovers.js";
import activitiesRoutes from "./routes/activitiesRoutes.js";


const app = express();

const currentDir = path.dirname(fileURLToPath(import.meta.url));

app.set("view engine", "ejs");
app.set("views", path.join(currentDir, "views"));
app.locals.loginEmail = "";
app.locals.loginError = "";
app.locals.openLogin = false;
app.locals.csrfToken = "";
app.locals.isAuthenticated = false;
app.locals.bookCovers = bookCovers;

// Render forwards HTTPS requests through its proxy.
if (process.env.NODE_ENV === "production") {
    app.set("trust proxy", 1);
}

// Parse the fields submitted by HTML forms.
app.use(express.urlencoded({
    extended: false,
    limit: "10kb",
}));

app.use(sessionMiddleware);

// Supply the CSRF field and auth status to all views.
app.use((req, res, next) => {
    req.session.csrfToken ??= randomBytes(32).toString("hex");
    res.locals.csrfToken = req.session.csrfToken;
    res.locals.isAuthenticated = Boolean(req.session.userId); // true if logged in, false otherwise
    res.locals.userName = req.session.userName;
    res.locals.viewerRole = null;
    next();
});

// Routing files
app.use(express.static(path.join(currentDir, "../../public")));
app.use(loadViewerRole);
app.use("/book", bookRoutes);
app.use("/courses", coursesRoutes);
app.use("/classroom", classroomRoutes);
app.use("/about", aboutRoutes)
app.use("/login", loginRoutes)
app.use("/dashboard", legacyDashboardRoutes);
app.use("/teacher-dashboard", teacherDashboardRoutes);
app.use("/admin-dashboard", adminDashboardRoutes);
app.use("/classroom", activitiesRoutes);

app.get("/", (req, res) => {
    res.redirect("/home");

});

app.get("/home", (req, res) => {
    res.render("home", {
        title: "Home",
    });
});

// Error handlers
app.use(errorRoutes);
app.use(showInternalError);

export default app;
