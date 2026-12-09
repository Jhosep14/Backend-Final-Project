import { Router } from "express";
import { showTeacherDashboard } from "../controllers/teacherDashboardController.js";
import { requireRole } from "../middleware/roleAccess.js";

const router = Router();

router.get("/", requireRole("teacher"), showTeacherDashboard);

export default router;
