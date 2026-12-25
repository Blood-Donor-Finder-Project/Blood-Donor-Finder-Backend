
const express = require("express");
const router = express.Router();

const donorController = require("../controllers/donorController");
const {
    verifyToken,
    authorizeRole
} = require("../middleware/authMiddleware");

// Search donors (requesters only)
router.get(
    "/search",
    verifyToken,
    authorizeRole("requester"),
    donorController.searchDonors
);
router.patch(
    "/availability",
    verifyToken,
    authorizeRole("donor"),
    donorController.updateAvailability
);
module.exports = router;
