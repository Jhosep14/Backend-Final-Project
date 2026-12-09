import { Router } from "express";
import { showClassroom } from "../controllers/classroomController.js";
import { requireRole } from "../middleware/roleAccess.js";

const router = Router();

router.get("/", requireRole("student", "teacher", "admin"), showClassroom);

export default router;
