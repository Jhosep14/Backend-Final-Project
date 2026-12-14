import {
    TransferRequestError, createTransferRequest,
    approveTransferRequest, completeTransferRequest, rejectTransferRequest,
} from "../models/transferModel.js";
import { renderClassroom } from "./classroomController.js";
import { renderAdminDashboard } from "./adminDashboardController.js";

function requiredId(value, label) {
    if (typeof value !== "string" || !/^[1-9]\d{0,9}$/.test(value) || Number(value) > 2147483647) {
        throw new TransferRequestError(400, `Choose a valid ${label}.`);
    }
    return Number(value);
}

export async function submitTransferRequest(req, res) {
    try {
        const targetId = requiredId(req.body?.targetClassId, "destination group");
        await createTransferRequest(req.session.userId, targetId, req.body?.reason);
        return res.redirect(303, "/classroom?transfer=requested#transfers");
    } catch (error) {
        if (!(error instanceof TransferRequestError)) throw error;
        return renderClassroom(req, res, {
            status: error.status,
            transferError: error.message,
            transferForm: {
                targetClassId: typeof req.body?.targetClassId === "string" ? req.body.targetClassId : "",
                reason: typeof req.body?.reason === "string" ? req.body.reason : "",
            },
        });
    }
}

function reviewTransfer(save, saved) {
    return async (req, res) => {
        try {
            const requestId = requiredId(req.params.requestId, "transfer request");
            await save(req.session.userId, requestId, req.body?.rejectionReason);
            return res.redirect(303, `/admin-dashboard?transfer=${saved}#transfers`);
        } catch (error) {
            if (!(error instanceof TransferRequestError)) throw error;
            return renderAdminDashboard(req, res, {
                status: error.status,
                transferError: error.message,
                transferForm: {
                    requestId: req.params.requestId,
                    rejectionReason: typeof req.body?.rejectionReason === "string" ? req.body.rejectionReason : "",
                },
            });
        }
    };
}

export const approveTransfer = reviewTransfer(approveTransferRequest, "approved");
export const completeTransfer = reviewTransfer(completeTransferRequest, "completed");
export const rejectTransfer = reviewTransfer(rejectTransferRequest, "rejected");
