
const express = require("express");
const router = express.Router();

// Import dashboard controller
const {
    getDashboardStats
} = require("../controllers/adminDashboardController");

// Import authentication middleware
const {
    verifyToken,
    authorizeRole
} = require("../middleware/authMiddleware");

// GET ADMIN DASHBOARD STATISTICS
router.get(
    "/stats",
    verifyToken,
    authorizeRole("admin"),
    getDashboardStats
);

module.exports = router;
