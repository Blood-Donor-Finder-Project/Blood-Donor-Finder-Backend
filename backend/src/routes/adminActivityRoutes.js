
const express = require("express");
const router = express.Router();

const {
    getRecentActivity
} = require("../controllers/adminActivityController");

const {
    verifyToken,
    authorizeRole
} = require("../middleware/authMiddleware");

// GET ADMIN RECENT ACTIVITY
router.get(
    "/recent-activity",
    verifyToken,
    authorizeRole("admin"),
    getRecentActivity
);

module.exports = router;
