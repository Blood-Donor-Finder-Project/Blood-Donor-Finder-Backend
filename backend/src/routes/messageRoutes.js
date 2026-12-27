
const express = require("express");
const router = express.Router();

const {
    getMessages,
    sendMessage,
    markMessagesAsRead
} = require("../controllers/messageController");

const { verifyToken } = require("../middleware/authMiddleware");

// GET ALL MESSAGES
router.get(
    "/:id/messages",
    verifyToken,
    getMessages
);

// SEND A MESSAGE
router.post(
    "/:id/messages",
    verifyToken,
    sendMessage
);
// MARK MESSAGES AS READ
router.patch(
    "/:id/messages/read",
    verifyToken,
    markMessagesAsRead
);


module.exports = router;
