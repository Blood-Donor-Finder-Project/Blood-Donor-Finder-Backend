
const pool = require("../config/database");

// CREATE BLOOD REQUEST
const createBloodRequest = async (req, res) => {
    try {
        const {
            hospital_id,
            blood_group,
            quantity,
            urgency,
            description
        } = req.body || {};

        // Get logged-in user's ID
        const userId = req.user.id;

        // Validate required fields
        if (
            hospital_id === undefined ||
            hospital_id === null ||
            blood_group === undefined ||
            blood_group === null ||
            quantity === undefined ||
            quantity === null
        ) {
            return res.status(400).json({
                message: "Hospital, blood group, and quantity are required"
            });
        }

        // Validate hospital ID
        const hospitalId = Number(hospital_id);

        if (!Number.isInteger(hospitalId) || hospitalId <= 0) {
            return res.status(400).json({
                message: "Invalid hospital ID"
            });
        }

        // Validate blood group
        const validBloodGroups = [
            "A+", "A-", "B+", "B-",
            "AB+", "AB-", "O+", "O-"
        ];

        if (
            typeof blood_group !== "string" ||
            !validBloodGroups.includes(blood_group.trim().toUpperCase())
        ) {
            return res.status(400).json({
                message: "Invalid blood group"
            });
        }

        // Validate quantity
        if (
            typeof quantity !== "number" ||
            !Number.isInteger(quantity) ||
            quantity <= 0
        ) {
            return res.status(400).json({
                message: "Quantity must be a positive whole number"
            });
        }

        // Validate urgency
        const validUrgencies = [
            "normal",
            "urgent",
            "emergency"
        ];

        const requestUrgency = urgency === undefined ? "normal" : urgency;

        if (
            typeof requestUrgency !== "string" ||
            !validUrgencies.includes(requestUrgency)
        ) {
            return res.status(400).json({
                message: "Invalid urgency"
            });
        }

        // Validate description
        if (
            description !== undefined &&
            description !== null &&
            typeof description !== "string"
        ) {
            return res.status(400).json({
                message: "Description must be a string"
            });
        }
        // Find requester profile
        const requesterResult = await pool.query(
            `SELECT id
             FROM requester_profiles
             WHERE user_id = $1`,
            [userId]
        );

        if (requesterResult.rows.length === 0) {
            return res.status(404).json({
                message: "Requester profile not found"
            });
        }

        const requesterId = requesterResult.rows[0].id;
        // Check hospital
        const hospitalResult = await pool.query(
            `SELECT id
             FROM hospitals
             WHERE id = $1 AND is_active = true`,
            [hospitalId]
        );

        if (hospitalResult.rows.length === 0) {
            return res.status(404).json({
                message: "Hospital not found or inactive"
            });
        }

        // Save blood request
        const result = await pool.query(
            `INSERT INTO blood_requests (
                requester_id,
                hospital_id,
                blood_group,
                quantity,
                urgency,
                description
            )
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING *`,
            [
                requesterId,
                hospitalId,
                blood_group.trim().toUpperCase(),
                quantity,
                requestUrgency,
                description?.trim() || null
            ]
        );

        return res.status(201).json({
            message: "Blood request created successfully",
            request: result.rows[0]
        });

    } catch (error) {
        console.error("Create blood request error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};

// GET MY BLOOD REQUESTS
const getMyBloodRequests = async (req, res) => {
    try {
        // Get logged-in user's ID
        const userId = req.user.id;

        // Find requester's profile ID
        const requesterResult = await pool.query(
            `SELECT id
             FROM requester_profiles
             WHERE user_id = $1`,
            [userId]
        );

        if (requesterResult.rows.length === 0) {
            return res.status(404).json({
                message: "Requester profile not found"
            });
        }

        const requesterId = requesterResult.rows[0].id;

        // Get this requester's blood requests
        const result = await pool.query(
            `SELECT
                br.id,
                br.blood_group,
                br.quantity,
                br.urgency,
                br.status,
                br.description,
                br.created_at,
                h.name AS hospital_name,
                h.province AS hospital_province,
                h.district AS hospital_district,
                h.address AS hospital_address
             FROM blood_requests br
             INNER JOIN hospitals h
                ON br.hospital_id = h.id
             WHERE br.requester_id = $1
             ORDER BY br.created_at DESC`,
            [requesterId]
        );

        return res.status(200).json({
            message: "Blood requests retrieved successfully",
            count: result.rows.length,
            requests: result.rows
        });

    } catch (error) {
        console.error("Get blood requests error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};
// PUBLIC: GET ACTIVE BLOOD REQUESTS
const getPublicBloodRequests = async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT
                br.id,
                br.blood_group,
                br.quantity,
                br.urgency,
                br.status,
                br.description,
                br.created_at,
                h.name AS hospital_name,
                h.province AS hospital_province,
                h.district AS hospital_district,
                h.address AS hospital_address
             FROM blood_requests br
             INNER JOIN hospitals h
                ON br.hospital_id = h.id
             WHERE br.status IN ('pending', 'approved')
               AND h.is_active = true
             ORDER BY
                CASE br.urgency
                    WHEN 'emergency' THEN 1
                    WHEN 'urgent' THEN 2
                    ELSE 3
                END,
                br.created_at DESC`
        );

        return res.status(200).json({
            message: "Public blood requests retrieved successfully",
            count: result.rows.length,
            requests: result.rows
        });

    } catch (error) {
        console.error("Get public blood requests error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};

// CANCEL MY BLOOD REQUEST
const cancelBloodRequest = async (req, res) => {
    try {
        // Get logged-in user's ID
        const userId = req.user.id;

        // Get and validate blood request ID from URL
        const requestId = Number(req.params.id);

        if (!Number.isInteger(requestId) || requestId <= 0) {
            return res.status(400).json({
                message: "Invalid blood request ID"
            });
        }

        // Find the requester's profile
        const requesterResult = await pool.query(
            `SELECT id
             FROM requester_profiles
             WHERE user_id = $1`,
            [userId]
        );

        if (requesterResult.rows.length === 0) {
            return res.status(404).json({
                message: "Requester profile not found"
            });
        }

        const requesterId = requesterResult.rows[0].id;

        // Update only this requester's pending request
        const result = await pool.query(
            `UPDATE blood_requests
             SET status = 'cancelled',
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $1
               AND requester_id = $2
               AND status = 'pending'
             RETURNING *`,
            [requestId, requesterId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "Pending blood request not found"
            });
        }

        return res.status(200).json({
            message: "Blood request cancelled successfully",
            request: result.rows[0]
        });

    } catch (error) {
        console.error("Cancel blood request error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};

// ADMIN: GET ALL BLOOD REQUESTS
const getAllBloodRequests = async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT
                br.id,
                br.blood_group,
                br.quantity,
                br.urgency,
                br.status,
                br.description,
                br.created_at,
                br.updated_at,

                u.full_name AS requester_name,
                u.email AS requester_email,

                h.name AS hospital_name,
                h.province AS hospital_province,
                h.district AS hospital_district

             FROM blood_requests br

             INNER JOIN requester_profiles rp
                ON br.requester_id = rp.id

             INNER JOIN users u
                ON rp.user_id = u.id

             INNER JOIN hospitals h
                ON br.hospital_id = h.id

             ORDER BY br.created_at DESC`
        );

        return res.status(200).json({
            message: "All blood requests retrieved successfully",
            count: result.rows.length,
            requests: result.rows
        });

    } catch (error) {
        console.error("Get all blood requests error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};

// ADMIN: UPDATE BLOOD REQUEST STATUS
const updateBloodRequestStatus = async (req, res) => {
    try {
        // 1. Validate blood request ID
        const requestId = Number(req.params.id);

        if (!Number.isInteger(requestId) || requestId <= 0) {
            return res.status(400).json({
                message: "Invalid blood request ID"
            });
        }

        // 2. Get new status
        const { status } = req.body || {};

        const allowedStatuses = [
            "approved",
            "rejected",
            "fulfilled"
        ];

        if (!allowedStatuses.includes(status)) {
            return res.status(400).json({
                message: "Invalid status. Use approved, rejected, or fulfilled."
            });
        }

        // 3. Find current request status
        const existingRequest = await pool.query(
            `SELECT id, status
             FROM blood_requests
             WHERE id = $1`,
            [requestId]
        );

        if (existingRequest.rows.length === 0) {
            return res.status(404).json({
                message: "Blood request not found"
            });
        }

        const currentStatus = existingRequest.rows[0].status;

        // 4. Define allowed status transitions
        const allowedTransitions = {
            pending: ["approved", "rejected"],
            approved: ["fulfilled"],
            rejected: [],
            cancelled: [],
            fulfilled: []
        };

        if (!allowedTransitions[currentStatus]?.includes(status)) {
            return res.status(409).json({
                message: `Cannot change blood request from ${currentStatus} to ${status}`
            });
        }

        // 5. Update request only if its status has not changed
        const result = await pool.query(
            `UPDATE blood_requests
             SET status = $1,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $2
               AND status = $3
             RETURNING *`,
            [status, requestId, currentStatus]
        );

        if (result.rows.length === 0) {
            return res.status(409).json({
                message: "Blood request status changed. Please try again."
            });
        }
        // 6. Notify the requester about the status update
        try {
            const requesterResult = await pool.query(
                `SELECT user_id
             FROM requester_profiles
              WHERE id = $1`,
                [result.rows[0].requester_id]
            );

            if (requesterResult.rows.length > 0) {
                const requesterUserId = requesterResult.rows[0].user_id;

                const notificationContent =
                    `Your blood request #${requestId} has been ${status}.`;

                await pool.query(
                    `INSERT INTO notifications (
                user_id,
                type,
                content
            )
            VALUES ($1, $2, $3)`,
                    [
                        requesterUserId,
                        "blood_request_update",
                        notificationContent
                    ]
                );
            }
        } catch (notificationError) {
            console.error(
                "Blood request notification error:",
                notificationError
            );
        }

        return res.status(200).json({
            message: "Blood request status updated successfully",
            request: result.rows[0]
        });

    } catch (error) {
        console.error("Update blood request status error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};

module.exports = {
    createBloodRequest,
    getMyBloodRequests,
    getPublicBloodRequests,
    cancelBloodRequest,
    getAllBloodRequests,
    updateBloodRequestStatus
};
