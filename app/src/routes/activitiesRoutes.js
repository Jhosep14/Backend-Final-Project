import { timingSafeEqual } from "node:crypto";
import { Router } from "express";
import multer from "multer";
import {
    showActivitiesPanel, downloadActivityFile, saveUnit, savePost, saveMaterial,
    saveExternalLink, saveVideoLink, saveClassworkTitle, deleteClasswork, saveReply, saveStudentLink,
    saveStudentFile,
} from "../controllers/activitiesController.js";
import { requireRole } from "../middleware/roleAccess.js";

const router = Router();
const panel = "/:classId/activities";
const readAccess = requireRole("student", "teacher", "admin");
const publishAccess = requireRole("teacher", "admin");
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
const materialFile = readFile(10, 4);
const studentFile = readFile(5, 2);

router.get(panel, readAccess, showActivitiesPanel);
router.get(`${panel}/files/:kind/:itemId`, readAccess, downloadActivityFile);

router.post(`${panel}/units`, publishAccess, formFields, verifyFormToken, saveUnit);
router.post(`${panel}/posts`, publishAccess, formFields, verifyFormToken, savePost);
router.post(`${panel}/materials`, publishAccess, materialFile, verifyFormToken, saveMaterial);
router.post(`${panel}/links/external`, publishAccess, formFields, verifyFormToken, saveExternalLink);
router.post(`${panel}/links/video`, publishAccess, formFields, verifyFormToken, saveVideoLink);
router.post(`${panel}/rename`, publishAccess, formFields, verifyFormToken, saveClassworkTitle);
router.post(`${panel}/remove`, publishAccess, formFields, verifyFormToken, deleteClasswork);

router.post(`${panel}/replies`, student, formFields, verifyFormToken, saveReply);
router.post(`${panel}/submissions/link`, student, formFields, verifyFormToken, saveStudentLink);
router.post(`${panel}/submissions/file`, student, studentFile, verifyFormToken, saveStudentFile);

export default router;
