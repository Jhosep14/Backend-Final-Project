import { Router } from "express";
import { showNotFound } from "../controllers/errorController.js";

const router = Router();

router.use(showNotFound);

export default router;