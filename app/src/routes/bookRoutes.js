import { Router } from "express";
import { bookFilter } from "../middleware/bookFilter.js";
import { openBook, showBooks } from "../controllers/bookController.js";
import { requireRole } from "../middleware/roleAccess.js";

const router = Router();

router.use(requireRole("student", "teacher", "admin"));
router.get("/", bookFilter, showBooks);
router.get("/:bookId/open", openBook);

export default router;
