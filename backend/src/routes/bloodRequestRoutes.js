
const express = require("express");
const router = express.Router();

const bloodRequestController = require("../controllers/bloodRequestController");
// PUBLIC: View active blood requests
router.get(
    "/public",
    bloodRequestController.getPublicBloodRequests
);
const {
    verifyToken,
    authorizeRole
} = require("../middleware/authMiddleware");

// Create blood request (requesters only)
router.post(
    "/",
    verifyToken,
    authorizeRole("requester"),
    bloodRequestController.createBloodRequest
);
router.get(
    "/my-requests",
    verifyToken,
    authorizeRole("requester"),
    bloodRequestController.getMyBloodRequests
);
// Cancel my blood request
router.patch(
    "/:id/cancel",
    verifyToken,
    authorizeRole("requester"),
    bloodRequestController.cancelBloodRequest
);
// ADMIN: View all blood requests
router.get(
    "/admin/all",
    verifyToken,
    authorizeRole("admin"),
    bloodRequestController.getAllBloodRequests
);
// ADMIN: Update blood request status
router.patch(
    "/admin/:id/status",
    verifyToken,
    authorizeRole("admin"),
    bloodRequestController.updateBloodRequestStatus
);
module.exports = router;
