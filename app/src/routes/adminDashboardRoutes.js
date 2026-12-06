import { Router } from "express";
import { showAdminDashboard } from "../controllers/dashboardController.js";
import { requireRole } from "../middleware/roleAccess.js";

const router = Router();

router.use(requireRole("admin"));
router.get("/", showAdminDashboard);

export default router;
