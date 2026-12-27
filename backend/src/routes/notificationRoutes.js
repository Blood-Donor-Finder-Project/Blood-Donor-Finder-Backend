
const express = require("express");
const router = express.Router();

const {
    getNotifications,
    getUnreadCount,
    markNotificationAsRead,
    markAllNotificationsAsRead
} = require("../controllers/notificationController");

const { verifyToken } = require("../middleware/authMiddleware");

// Get all notifications
router.get("/", verifyToken, getNotifications);

// Get unread notification count
router.get("/unread-count", verifyToken, getUnreadCount);

// Mark all notifications as read
router.patch("/read-all", verifyToken, markAllNotificationsAsRead);

// Mark one notification as read
router.patch("/:id/read", verifyToken, markNotificationAsRead);

module.exports = router;
