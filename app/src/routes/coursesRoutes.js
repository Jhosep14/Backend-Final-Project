import { Router } from "express";
import { coursesFilter } from "../middleware/coursesFilter.js";
import { showCourses } from "../controllers/coursesController.js";

const router = Router();

router.get("/", coursesFilter, showCourses);

export default router;
