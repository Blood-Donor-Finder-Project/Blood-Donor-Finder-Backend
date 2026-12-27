
const pool = require("../config/database");

// GET ALL MESSAGES IN A CONTACT REQUEST
const getMessages = async (req, res) => {
    try {
        const contactRequestId = Number(req.params.id);
        const userId = req.user.id;

        if (!Number.isInteger(contactRequestId) || contactRequestId <= 0) {
            return res.status(400).json({
                message: "Invalid contact request ID"
            });
        }

        // Check whether the logged-in user belongs to this accepted conversation
        const contactResult = await pool.query(
            `SELECT
                cr.id,
                rp.user_id AS requester_user_id,
                dp.user_id AS donor_user_id
             FROM contact_requests cr
             JOIN requester_profiles rp ON cr.requester_id = rp.id
             JOIN donor_profiles dp ON cr.donor_id = dp.id
             WHERE cr.id = $1
             AND cr.status = 'accepted'
             AND (rp.user_id = $2 OR dp.user_id = $2)`,
            [contactRequestId, userId]
        );

        if (contactResult.rows.length === 0) {
            return res.status(404).json({
                message: "Accepted conversation not found or you do not have access"
            });
        }

        // Get all messages in this conversation
        const result = await pool.query(
            `SELECT
                id,
                contact_request_id,
                sender_id,
                receiver_id,
                message_text,
                is_read,
                created_at
             FROM messages
             WHERE contact_request_id = $1
             ORDER BY created_at ASC`,
            [contactRequestId]
        );

        return res.status(200).json({
            message: "Messages retrieved successfully",
            count: result.rows.length,
            messages: result.rows
        });

    } catch (error) {
        console.error("Get messages error:", error);
        return res.status(500).json({
            message: "Internal server error"
        });
    }
};


// SEND A MESSAGE
const sendMessage = async (req, res) => {
    try {
        const contactRequestId = Number(req.params.id);
        const userId = req.user.id;
        const { message_text } = req.body || {};

        if (!Number.isInteger(contactRequestId) || contactRequestId <= 0) {
            return res.status(400).json({
                message: "Invalid contact request ID"
            });
        }

        if (
            typeof message_text !== "string" ||
            message_text.trim().length === 0
        ) {
            return res.status(400).json({
                message: "Message cannot be empty"
            });
        }

        // Check the accepted contact request and find the other user
        const contactResult = await pool.query(
            `SELECT
                cr.id,
                rp.user_id AS requester_user_id,
                dp.user_id AS donor_user_id
             FROM contact_requests cr
             JOIN requester_profiles rp ON cr.requester_id = rp.id
             JOIN donor_profiles dp ON cr.donor_id = dp.id
             WHERE cr.id = $1
             AND cr.status = 'accepted'
             AND (rp.user_id = $2 OR dp.user_id = $2)`,
            [contactRequestId, userId]
        );

        if (contactResult.rows.length === 0) {
            return res.status(404).json({
                message: "Accepted conversation not found or you do not have access"
            });
        }

        const contact = contactResult.rows[0];

        // Find the receiver
        const receiverId =
            contact.requester_user_id === userId
                ? contact.donor_user_id
                : contact.requester_user_id;

        // Save the message in the database
        const result = await pool.query(
            `INSERT INTO messages
                (contact_request_id, sender_id, receiver_id, message_text)
             VALUES ($1, $2, $3, $4)
             RETURNING *`,
            [
                contactRequestId,
                userId,
                receiverId,
                message_text.trim()
            ]
        );
        // Create notification for the receiver
        try {
            await pool.query(
                `INSERT INTO notifications (user_id, type, content)
                  VALUES ($1, $2, $3)`,
                [
                    receiverId,
                    "new_message",
                    "You received a new message."
                ]
            );
        } catch (notificationError) {
            console.error("New message notification error:", notificationError);
        }


        return res.status(201).json({
            message: "Message sent successfully",
            sent_message: result.rows[0]
        });

    } catch (error) {
        console.error("Send message error:", error);
        return res.status(500).json({
            message: "Internal server error"
        });
    }
};

// MARK RECEIVED MESSAGES AS READ
const markMessagesAsRead = async (req, res) => {
    try {
        const contactRequestId = Number(req.params.id);
        const userId = req.user.id;

        if (!Number.isInteger(contactRequestId) || contactRequestId <= 0) {
            return res.status(400).json({
                message: "Invalid contact request ID"
            });
        }

        // Check that the user belongs to this accepted conversation
        const contactResult = await pool.query(
            `SELECT cr.id
             FROM contact_requests cr
             JOIN requester_profiles rp ON cr.requester_id = rp.id
             JOIN donor_profiles dp ON cr.donor_id = dp.id
             WHERE cr.id = $1
             AND cr.status = 'accepted'
             AND (rp.user_id = $2 OR dp.user_id = $2)`,
            [contactRequestId, userId]
        );

        if (contactResult.rows.length === 0) {
            return res.status(404).json({
                message: "Accepted conversation not found or you do not have access"
            });
        }

        // Mark only messages received by the logged-in user as read
        const result = await pool.query(
            `UPDATE messages
             SET is_read = TRUE
             WHERE contact_request_id = $1
             AND receiver_id = $2
             AND is_read = FALSE
             RETURNING *`,
            [contactRequestId, userId]
        );
        // Create notification for the receiver
        try {
            await pool.query(
                `INSERT INTO notifications (user_id, type, content)
                VALUES ($1, $2, $3)`,
                [
                    receiverId,
                    "new_message",
                    "You received a new message."
                ]
            );
        } catch (notificationError) {
            console.error("New message notification error:", notificationError);
        }

        return res.status(200).json({
            message: "Messages marked as read successfully",
            updated_count: result.rows.length,
            messages: result.rows
        });

    } catch (error) {
        console.error("Mark messages as read error:", error);
        return res.status(500).json({
            message: "Internal server error"
        });
    }
};



module.exports = {
    getMessages,
    sendMessage,
    markMessagesAsRead
};
