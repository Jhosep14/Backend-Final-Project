import { Router } from "express";
import { bookFilter } from "../middleware/bookFilter.js";
import { showBooks } from "../controllers/bookController.js";
import { requireRole } from "../middleware/roleAccess.js";

const router = Router();

router.use(requireRole("student", "teacher", "admin"));
router.get("/", bookFilter, showBooks);

export default router;