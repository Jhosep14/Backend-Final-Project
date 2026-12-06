import { Router } from "express";
import { timingSafeEqual } from "node:crypto";
import multer from "multer";
import { showDashboard } from "../controllers/dashboardController.js";
import { requireRole } from "../middleware/roleAccess.js";
import {
    showSettings, saveProfile, savePassword, savePhoto,
} from "../controllers/settingController.js";

const router = Router();

function requireSignIn(req, res, next) {
    if (!req.session?.userId) return res.redirect(303, "/home");
    next();
}

function verifySettingsToken(req, res, next) {
    const token = req.body?._csrf;
    const submitted = Buffer.from(typeof token === "string" ? token : "");
    const expected = Buffer.from(req.session.csrfToken ?? "");

    if (!expected.length || submitted.length !== expected.length
        || !timingSafeEqual(submitted, expected)) {
        return res.status(403).send("This form expired. Reload Settings and try again.");
    }

    next();
}

const parsePhoto = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 1 },
}).single("photo");

function readPhoto(req, res, next) {
    parsePhoto(req, res, (error) => {
        if (error instanceof multer.MulterError) {
            return res.status(400).send("Upload one photo no larger than 5 MB.");
        }
        next(error);
    });
}

const requireTeacherDashboard = requireRole("teacher");

router.get("/", requireTeacherDashboard, showDashboard);
router.get("/admin-panel", requireTeacherDashboard, (req, res) => {
    res.redirect("/dashboard");
});
router.use("/settings", requireSignIn);
router.get("/settings", showSettings);
router.post("/settings/profile", verifySettingsToken, saveProfile);
router.post("/settings/password", verifySettingsToken, savePassword);
router.post("/settings/photo", readPhoto, verifySettingsToken, savePhoto);

export default router;