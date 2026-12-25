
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
        if (!hospital_id || !blood_group || !quantity) {
            return res.status(400).json({
                message: "Hospital, blood group, and quantity are required"
            });
        }

        // Validate blood group
        const validBloodGroups = [
            "A+", "A-", "B+", "B-",
            "AB+", "AB-", "O+", "O-"
        ];

        if (!validBloodGroups.includes(blood_group.toUpperCase())) {
            return res.status(400).json({
                message: "Invalid blood group"
            });
        }

        // Validate quantity
        if (!Number.isInteger(quantity) || quantity <= 0) {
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

        const requestUrgency = urgency || "normal";

        if (!validUrgencies.includes(requestUrgency)) {
            return res.status(400).json({
                message: "Invalid urgency"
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
            [hospital_id]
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
                hospital_id,
                blood_group.toUpperCase(),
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

// CANCEL MY BLOOD REQUEST
const cancelBloodRequest = async (req, res) => {
    try {
        // Get logged-in user's ID
        const userId = req.user.id;

        // Get blood request ID from URL
        const requestId = req.params.id;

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
        // Get blood request ID from URL
        const requestId = req.params.id;

        // Get new status from request body
        const { status } = req.body;

        // Check allowed statuses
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

        // Update blood request status
        const result = await pool.query(
            `UPDATE blood_requests
             SET status = $1,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $2
             RETURNING *`,
            [status, requestId]
        );

        // Check if request exists
        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "Blood request not found"
            });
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
    cancelBloodRequest,
    getAllBloodRequests,
    updateBloodRequestStatus 

};
