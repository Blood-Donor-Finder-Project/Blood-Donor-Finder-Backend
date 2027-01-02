
const pool = require("../config/database");

// CREATE A CONTACT REQUEST
const createContactRequest = async (req, res) => {
    try {
        const { donor_id, blood_request_id, initial_message } = req.body || {};

        // 1. Validate donor ID
        if (!Number.isInteger(donor_id) || donor_id <= 0) {
            return res.status(400).json({
                message: "A valid donor_id is required"
            });
        }

        // 2. Validate optional blood request ID
        if (
            blood_request_id !== undefined &&
            blood_request_id !== null &&
            (!Number.isInteger(blood_request_id) || blood_request_id <= 0)
        ) {
            return res.status(400).json({
                message: "Invalid blood_request_id"
            });
        }

        // 3. Validate optional initial message
        if (
            initial_message !== undefined &&
            initial_message !== null &&
            typeof initial_message !== "string"
        ) {
            return res.status(400).json({
                message: "Initial message must be text"
            });
        }

        const message = initial_message?.trim() || null;

        // 4. Find the logged-in requester's profile
        const requesterResult = await pool.query(
            `SELECT id
             FROM requester_profiles
             WHERE user_id = $1`,
            [req.user.id]
        );

        if (requesterResult.rows.length === 0) {
            return res.status(404).json({
                message: "Requester profile not found"
            });
        }

        const requesterId = requesterResult.rows[0].id;

        // 5. Find and validate the donor
        const donorResult = await pool.query(
            `SELECT dp.id, dp.user_id
             FROM donor_profiles dp
             INNER JOIN users u ON dp.user_id = u.id
             WHERE dp.id = $1
               AND u.account_status = 'active'
               AND dp.availability = true
               AND dp.is_searchable = true`,
            [donor_id]
        );

        if (donorResult.rows.length === 0) {
            return res.status(404).json({
                message: "Donor not found or currently unavailable"
            });
        }

        // 6. Prevent requester from contacting themselves
        if (donorResult.rows[0].user_id === req.user.id) {
            return res.status(400).json({
                message: "You cannot send a contact request to yourself"
            });
        }

        // 7. Check optional blood request ownership
        if (blood_request_id !== undefined && blood_request_id !== null) {
            const bloodRequestResult = await pool.query(
                `SELECT id
                 FROM blood_requests
                 WHERE id = $1 AND requester_id = $2`,
                [blood_request_id, requesterId]
            );

            if (bloodRequestResult.rows.length === 0) {
                return res.status(404).json({
                    message: "Blood request not found"
                });
            }
        }

        // 8. Prevent duplicate pending requests
        const existingRequest = await pool.query(
            `SELECT id
             FROM contact_requests
             WHERE requester_id = $1
               AND donor_id = $2
               AND status = 'pending'`,
            [requesterId, donor_id]
        );

        if (existingRequest.rows.length > 0) {
            return res.status(409).json({
                message: "You already have a pending request for this donor"
            });
        }

        // 9. Create contact request
        const result = await pool.query(
            `INSERT INTO contact_requests
             (requester_id, donor_id, blood_request_id, initial_message)
             VALUES ($1, $2, $3, $4)
             RETURNING *`,
            [
                requesterId,
                donor_id,
                blood_request_id ?? null,
                message
            ]
        );

        // 10. Create notification for the donor
        const requesterNameResult = await pool.query(
            `SELECT u.full_name
             FROM requester_profiles rp
             INNER JOIN users u ON rp.user_id = u.id
             WHERE rp.id = $1`,
            [requesterId]
        );
        const requesterName =
            requesterNameResult.rows[0]?.full_name || "A requester";

        try {
            await pool.query(
                `INSERT INTO notifications (user_id, type, content)
         VALUES ($1, $2, $3)`,
                [
                    donorResult.rows[0].user_id,
                    "contact_request",
                    `${requesterName} sent you a blood donation contact request.`
                ]
            );
        } catch (notificationError) {
            console.error("Create contact request notification error:", notificationError);
        }

        return res.status(201).json({
            message: "Contact request created successfully",
            contact_request: result.rows[0]
        });

    } catch (error) {
        console.error("Create contact request error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};
// GET CONTACT REQUESTS RECEIVED BY THE LOGGED-IN DONOR
const getReceivedContactRequests = async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT
                cr.id AS contact_request_id,
                cr.requester_id,
                cr.donor_id,
                cr.blood_request_id,
                cr.status,
                cr.initial_message,
                cr.created_at,
                cr.updated_at,

                u.id AS requester_user_id,
                u.full_name AS requester_name,
                u.email AS requester_email,
                u.profile_photo_url AS requester_profile_photo_url,

                rp.phone AS requester_phone,
                rp.province AS requester_province,
                rp.district AS requester_district,
                rp.blood_group AS requester_blood_group

            FROM contact_requests cr

            INNER JOIN donor_profiles dp
                ON cr.donor_id = dp.id

            INNER JOIN requester_profiles rp
                ON cr.requester_id = rp.id

            INNER JOIN users u
                ON rp.user_id = u.id

            WHERE dp.user_id = $1

            ORDER BY cr.created_at DESC`,
            [req.user.id]
        );

        return res.status(200).json({
            message: "Received contact requests retrieved successfully",
            count: result.rows.length,
            contact_requests: result.rows
        });

    } catch (error) {
        console.error("Get received contact requests error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};
// DONOR RESPONDS TO A CONTACT REQUEST
const respondToContactRequest = async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body || {};

        // 1. Validate contact request ID
        const contactRequestId = Number(id);

        if (!Number.isInteger(contactRequestId) || contactRequestId <= 0) {
            return res.status(400).json({
                message: "Invalid contact request ID"
            });
        }

        // 2. Validate response status
        if (!["accepted", "rejected"].includes(status)) {
            return res.status(400).json({
                message: "Status must be accepted or rejected"
            });
        }

        // 3. Update only a pending request belonging to this donor
        const result = await pool.query(
            `UPDATE contact_requests cr
             SET status = $1,
                 updated_at = CURRENT_TIMESTAMP
             FROM donor_profiles dp
             WHERE cr.donor_id = dp.id
               AND dp.user_id = $2
               AND cr.id = $3
               AND cr.status = 'pending'
             RETURNING cr.*`,
            [status, req.user.id, contactRequestId]
        );

        // 4. Check whether a request was updated
        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "Contact request not found, not assigned to you, or already responded to"
            });
        }
        // 5. Find the requester's user ID
        const requesterResult = await pool.query(
            `SELECT rp.user_id
             FROM requester_profiles rp
             INNER JOIN contact_requests cr
             ON cr.requester_id = rp.id
             WHERE cr.id = $1`,
            [contactRequestId]
        );
        if (requesterResult.rows.length === 0) {
            throw new Error("Requester user not found");
        }
        const requesterUserId = requesterResult.rows[0].user_id;
        // 6. Create notification for the requester
        try {
            const notificationType =
                status === "accepted"
                    ? "contact_accepted"
                    : "contact_rejected";

            const notificationContent =
                status === "accepted"
                    ? "Your contact request has been accepted by the donor."
                    : "Your contact request has been rejected by the donor.";

            await pool.query(
                `INSERT INTO notifications (user_id, type, content)
                 VALUES ($1, $2, $3)`,
                [requesterUserId, notificationType, notificationContent]
            );

        } catch (notificationError) {
            console.error("Contact request response notification error:", notificationError);
        }
        return res.status(200).json({
            message: `Contact request ${status} successfully`,
            contact_request: result.rows[0]
        });

    } catch (error) {
        console.error("Respond to contact request error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};
// GET CONTACT REQUESTS SENT BY THE LOGGED-IN REQUESTER
const getSentContactRequests = async (req, res) => {
    try {
        // 1. Find the logged-in requester's profile
        const requesterResult = await pool.query(
            `SELECT id
             FROM requester_profiles
             WHERE user_id = $1`,
            [req.user.id]
        );

        if (requesterResult.rows.length === 0) {
            return res.status(404).json({
                message: "Requester profile not found"
            });
        }

        const requesterId = requesterResult.rows[0].id;

        // 2. Retrieve contact requests sent by this requester
        const result = await pool.query(
            `SELECT
                cr.id AS contact_request_id,
                cr.requester_id,
                cr.donor_id,
                cr.blood_request_id,
                cr.status,
                cr.initial_message,
                cr.created_at,
                cr.updated_at,

                u.id AS donor_user_id,
                u.full_name AS donor_name,
                u.email AS donor_email,
                u.profile_photo_url AS donor_profile_photo_url,

                dp.phone AS donor_phone,
                dp.province AS donor_province,
                dp.district AS donor_district,
                dp.blood_group AS donor_blood_group

             FROM contact_requests cr

             INNER JOIN donor_profiles dp
                ON cr.donor_id = dp.id

             INNER JOIN users u
                ON dp.user_id = u.id

             WHERE cr.requester_id = $1

             ORDER BY cr.created_at DESC`,
            [requesterId]
        );

        // 3. Return contact request history
        return res.status(200).json({
            message: "Sent contact requests retrieved successfully",
            count: result.rows.length,
            contact_requests: result.rows
        });

    } catch (error) {
        console.error("Get sent contact requests error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};

module.exports = {
    createContactRequest,
    getReceivedContactRequests,
    respondToContactRequest,
    getSentContactRequests

};
