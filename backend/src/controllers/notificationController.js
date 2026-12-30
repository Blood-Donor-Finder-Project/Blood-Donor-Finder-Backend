const pool = require("../config/database");

// GET ALL NOTIFICATIONS
const getNotifications = async (req, res) => {
    try {
        const userId = req.user.id;

        const result = await pool.query(
            `SELECT *
             FROM notifications
             WHERE user_id = $1
             ORDER BY created_at DESC`,
            [userId]
        );

        res.status(200).json({
            message: "Notifications retrieved successfully",
            notifications: result.rows
        });

    } catch (error) {
        console.error("Get notifications error:", error);

        res.status(500).json({
            message: "Server error while retrieving notifications"
        });
    }
};


// GET UNREAD NOTIFICATION COUNT
const getUnreadCount = async (req, res) => {
    try {
        const userId = req.user.id;

        const result = await pool.query(
            `SELECT COUNT(*) AS unread_count
             FROM notifications
             WHERE user_id = $1
             AND is_read = false`,
            [userId]
        );

        res.status(200).json({
            unread_count: Number(result.rows[0].unread_count)
        });

    } catch (error) {
        console.error("Get unread count error:", error);

        res.status(500).json({
            message: "Server error while counting unread notifications"
        });
    }
};


// MARK ONE NOTIFICATION AS READ
const markNotificationAsRead = async (req, res) => {
    try {
        const userId = req.user.id;
        const notificationId = Number(req.params.id);

        if (!Number.isInteger(notificationId) || notificationId <= 0) {
            return res.status(400).json({
                message: "Invalid notification ID"
            });
        }
        const result = await pool.query(
            `UPDATE notifications
             SET is_read = true
             WHERE id = $1
             AND user_id = $2
             RETURNING *`,
            [notificationId, userId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "Notification not found"
            });
        }

        res.status(200).json({
            message: "Notification marked as read",
            notification: result.rows[0]
        });

    } catch (error) {
        console.error("Mark notification as read error:", error);

        res.status(500).json({
            message: "Server error while updating notification"
        });
    }
};


// MARK ALL NOTIFICATIONS AS READ
const markAllNotificationsAsRead = async (req, res) => {
    try {
        const userId = req.user.id;

        const result = await pool.query(
            `UPDATE notifications
             SET is_read = true
             WHERE user_id = $1
             AND is_read = false`,
            [userId]
        );

        res.status(200).json({
            message: "All notifications marked as read",
            updated_count: result.rowCount
        });

    } catch (error) {
        console.error("Mark all notifications as read error:", error);

        res.status(500).json({
            message: "Server error while updating notifications"
        });
    }
};


module.exports = {
    getNotifications,
    getUnreadCount,
    markNotificationAsRead,
    markAllNotificationsAsRead
};