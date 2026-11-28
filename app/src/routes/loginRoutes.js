import { Router } from "express";
import { showLogin } from "../controllers/loginController.js";
import { signIn } from "../controllers/authenticationController.js";

const router = Router();

router.get("/", showLogin);
router.post("/", signIn);

export default router;