import { timingSafeEqual } from "node:crypto";
import { Router } from "express";
import multer from "multer";
import {
    showActivitiesPanel, downloadActivityFile, saveUnit, savePost, saveMaterial,
    saveWorksheet, saveExternalLink, saveVideoLink, saveReply, saveStudentLink,
    saveStudentFile,
} from "../controllers/activitiesController.js";
import { requireRole } from "../middleware/roleAccess.js";

const router = Router();
const panel = "/:classId/activities";
const readAccess = requireRole("student", "teacher", "admin");
const teacher = requireRole("teacher");
const student = requireRole("student");

function verifyFormToken(req, res, next) {
    const token = req.body?._csrf;
    const submitted = Buffer.from(typeof token === "string" ? token : "");
    const expected = Buffer.from(req.session.csrfToken ?? "");

    if (!expected.length || submitted.length !== expected.length ||
        !timingSafeEqual(submitted, expected)) {
        return res.status(403).send("This form expired. Reload Activities and try again.");
    }
    next();
}

function readMultipart(parse, maxMB) {
    return (req, res, next) => {
        parse(req, res, error => {
            if (error?.code === "LIMIT_FILE_SIZE" || (maxMB && req.file?.size > maxMB * 1024 * 1024)) {
                return res.status(413).send(`Choose one file up to ${maxMB} MB.`);
            }
            if (error instanceof multer.MulterError) {
                return res.status(400).send("Check the submitted fields and try again.");
            }
            next(error);
        });
    };
}

function readFile(maxMB, fields) {
    const parse = multer({
        storage: multer.memoryStorage(),
        limits: { fileSize: maxMB * 1024 * 1024 + 1, files: 1, fields, fieldSize: 32 * 1024 },
    }).single("file");
    return readMultipart(parse, maxMB);
}

const formFields = readMultipart(multer({ limits: { fields: 4, fieldSize: 32 * 1024 } }).none());
const teacherFile = readFile(10, 5);
const studentFile = readFile(5, 2);

router.get(panel, readAccess, showActivitiesPanel);
router.get(`${panel}/files/:kind/:itemId`, readAccess, downloadActivityFile);

router.post(`${panel}/units`, teacher, formFields, verifyFormToken, saveUnit);
router.post(`${panel}/posts`, teacher, formFields, verifyFormToken, savePost);
router.post(`${panel}/materials`, teacher, teacherFile, verifyFormToken, saveMaterial);
router.post(`${panel}/worksheets`, teacher, teacherFile, verifyFormToken, saveWorksheet);
router.post(`${panel}/links/external`, teacher, formFields, verifyFormToken, saveExternalLink);
router.post(`${panel}/links/video`, teacher, formFields, verifyFormToken, saveVideoLink);

router.post(`${panel}/replies`, student, formFields, verifyFormToken, saveReply);
router.post(`${panel}/submissions/link`, student, formFields, verifyFormToken, saveStudentLink);
router.post(`${panel}/submissions/file`, student, studentFile, verifyFormToken, saveStudentFile);

export default router;
