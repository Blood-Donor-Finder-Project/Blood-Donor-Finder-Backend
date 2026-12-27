const express = require("express");
const router = express.Router();

const contactRequestController = require("../controllers/contactRequestController");

const {
    verifyToken,
    authorizeRole
} = require("../middleware/authMiddleware");

// Create a contact request (requesters only)
router.post(
    "/",
    verifyToken,
    authorizeRole("requester"),
    contactRequestController.createContactRequest
);

// Get received contact requests (donors only)
router.get(
    "/received",
    verifyToken,
    authorizeRole("donor"),
    contactRequestController.getReceivedContactRequests
);
// Donor responds to a contact request
router.patch(
    "/:id/respond",
    verifyToken,
    authorizeRole("donor"),
    contactRequestController.respondToContactRequest
);
router.get(
    "/sent",
    verifyToken,
    authorizeRole("requester"),
    contactRequestController.getSentContactRequests
);

module.exports = router;