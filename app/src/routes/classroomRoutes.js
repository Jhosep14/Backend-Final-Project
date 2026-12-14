import { Router } from "express";
import { showClassroom } from "../controllers/classroomController.js";
import { requireRole } from "../middleware/roleAccess.js";
import verifyFormToken from "../middleware/verifyFormToken.js";
import { submitTransferRequest } from "../controllers/transferController.js";

const router = Router();

router.get("/", requireRole("student", "teacher", "admin"), showClassroom);
router.post("/transfers", requireRole("student"), verifyFormToken, submitTransferRequest);

export default router;
