import { Router } from "express";
import { showDashboard, showSettings } from "../controllers/loginController.js";

const router = Router();

router.get("/admin-panel", showDashboard);
router.get("/settings", showSettings);

export default router;