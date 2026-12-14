import { Router } from "express";
import {
    showAdminDashboard, saveStudentGroup, saveAccount, saveAccountProfile,
    saveAccountRole, saveTeacherAssignment, saveGroup, saveGroupDetails,
} from "../controllers/adminDashboardController.js";
import { requireRole } from "../middleware/roleAccess.js";
import verifyFormToken from "../middleware/verifyFormToken.js";
import { approveTransfer, completeTransfer, rejectTransfer } from "../controllers/transferController.js";

const router = Router();

router.use(requireRole("admin"));
router.get("/", showAdminDashboard);
router.post("/transfers/:requestId/approve", verifyFormToken, approveTransfer);
router.post("/transfers/:requestId/complete", verifyFormToken, completeTransfer);
router.post("/transfers/:requestId/reject", verifyFormToken, rejectTransfer);
router.post("/accounts", verifyFormToken, saveAccount);
router.post("/accounts/profile", verifyFormToken, saveAccountProfile);
router.post("/accounts/role", verifyFormToken, saveAccountRole);
router.post("/groups", verifyFormToken, saveGroup);
router.post("/groups/details", verifyFormToken, saveGroupDetails);
router.post("/groups/teacher", verifyFormToken, saveTeacherAssignment);
router.post(
    "/groups/student",
    verifyFormToken,
    saveStudentGroup
);

export default router;
