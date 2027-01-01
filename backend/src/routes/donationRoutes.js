
const express = require("express");
const router = express.Router();

const {
    createDonation,
    getMyDonations,
    getAllDonations,
    updateDonationStatus
} = require("../controllers/donationController");

const {
    verifyToken,
    authorizeRole
} = require("../middleware/authMiddleware");


// CREATE DONATION (DONOR ONLY)
router.post(
    "/",
    verifyToken,
    authorizeRole("donor"),
    createDonation
);


// GET MY DONATIONS (DONOR ONLY)
router.get(
    "/my-donations",
    verifyToken,
    authorizeRole("donor"),
    getMyDonations
);


// GET ALL DONATIONS (ADMIN ONLY)
router.get(
    "/",
    verifyToken,
    authorizeRole("admin"),
    getAllDonations
);


// UPDATE DONATION STATUS (ADMIN ONLY)
router.patch(
    "/:id/status",
    verifyToken,
    authorizeRole("admin"),
    updateDonationStatus
);


module.exports = router;
