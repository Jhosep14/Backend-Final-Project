import { Router } from "express";
import { showLogin } from "../controllers/loginController.js";
import { signIn, signOut } from "../controllers/authenticationController.js";

const router = Router();

router.get("/", showLogin);
router.post("/", signIn);
router.post("/logout", signOut);

export default router;