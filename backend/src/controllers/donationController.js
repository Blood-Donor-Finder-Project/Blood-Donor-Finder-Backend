
const pool = require("../config/database");
const logAdminActivity = require("../utils/adminActivityLogger");

// CREATE DONATION (DONOR ONLY)
const createDonation = async (req, res) => {
    try {
        const userId = req.user.id;
        const { blood_request_id, donation_date } = req.body;

        if (!blood_request_id || !donation_date) {
            return res.status(400).json({
                message: "Blood request ID and donation date are required"
            });
        }

        const requestId = Number(blood_request_id);

        if (!Number.isInteger(requestId) || requestId <= 0) {
            return res.status(400).json({
                message: "Invalid blood request ID"
            });
        }

        const parsedDate = new Date(donation_date);

        if (
            Number.isNaN(parsedDate.getTime()) ||
            parsedDate.toISOString().slice(0, 10) !== donation_date
        ) {
            return res.status(400).json({
                message: "Invalid donation date. Use YYYY-MM-DD format"
            });
        }

        // FIND DONOR PROFILE
        const donorResult = await pool.query(
            `
            SELECT id
            FROM donor_profiles
            WHERE user_id = $1
            `,
            [userId]
        );

        if (donorResult.rows.length === 0) {
            return res.status(404).json({
                message: "Donor profile not found"
            });
        }

        const donorId = donorResult.rows[0].id;

        // CHECK BLOOD REQUEST
        const requestResult = await pool.query(
            `
            SELECT id, hospital_id, status
            FROM blood_requests
            WHERE id = $1
            `,
            [requestId]
        );

        if (requestResult.rows.length === 0) {
            return res.status(404).json({
                message: "Blood request not found"
            });
        }

        const bloodRequest = requestResult.rows[0];

        if (bloodRequest.status !== "approved") {
            return res.status(400).json({
                message: "Donation can only be submitted for an approved blood request"
            });
        }

        // CREATE DONATION
        const result = await pool.query(
            `
            INSERT INTO donations (
                donor_id,
                blood_request_id,
                hospital_id,
                donation_date
            )
            VALUES ($1, $2, $3, $4)
            RETURNING *
            `,
            [
                donorId,
                requestId,
                bloodRequest.hospital_id,
                donation_date
            ]
        );

        return res.status(201).json({
            message: "Donation submitted successfully",
            donation: result.rows[0]
        });

    } catch (error) {
        console.error("Create donation error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};


// GET MY DONATIONS (DONOR ONLY)
const getMyDonations = async (req, res) => {
    try {
        const userId = req.user.id;

        const result = await pool.query(
            `
            SELECT
                d.*,
                h.name AS hospital_name,
                h.province AS hospital_province,
                br.blood_group,
                br.quantity,
                br.status AS blood_request_status
            FROM donations d
            JOIN donor_profiles dp
                ON d.donor_id = dp.id
            JOIN hospitals h
                ON d.hospital_id = h.id
            JOIN blood_requests br
                ON d.blood_request_id = br.id
            WHERE dp.user_id = $1
            ORDER BY d.created_at DESC
            `,
            [userId]
        );

        return res.status(200).json({
            message: "Your donations retrieved successfully",
            total: result.rows.length,
            donations: result.rows
        });

    } catch (error) {
        console.error("Get my donations error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};


// GET ALL DONATIONS (ADMIN ONLY)
const getAllDonations = async (req, res) => {
    try {
        const { status } = req.query;

        const allowedStatuses = [
            "pending",
            "confirmed",
            "completed",
            "cancelled"
        ];

        if (status && !allowedStatuses.includes(status)) {
            return res.status(400).json({
                message: "Invalid donation status"
            });
        }

        const result = await pool.query(
            `
            SELECT
                d.*,
                donor.full_name AS donor_name,
                donor.email AS donor_email,
                h.name AS hospital_name,
                br.blood_group,
                br.quantity
            FROM donations d
            JOIN donor_profiles dp
                ON d.donor_id = dp.id
            JOIN users donor
                ON dp.user_id = donor.id
            JOIN hospitals h
                ON d.hospital_id = h.id
            JOIN blood_requests br
                ON d.blood_request_id = br.id
            WHERE ($1::varchar IS NULL OR d.status = $1)
            ORDER BY d.created_at DESC
            `,
            [status || null]
        );

        return res.status(200).json({
            message: "Donations retrieved successfully",
            total: result.rows.length,
            donations: result.rows
        });

    } catch (error) {
        console.error("Get all donations error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};


// UPDATE DONATION STATUS (ADMIN ONLY)
const updateDonationStatus = async (req, res) => {
    const client = await pool.connect();

    try {
        const donationId = Number(req.params.id);
        const adminId = req.user.id;
        const { status } = req.body;

        if (!Number.isInteger(donationId) || donationId <= 0) {
            return res.status(400).json({
                message: "Invalid donation ID"
            });
        }

        const allowedStatuses = [
            "confirmed",
            "completed",
            "cancelled"
        ];

        if (!allowedStatuses.includes(status)) {
            return res.status(400).json({
                message: "Status must be confirmed, completed, or cancelled"
            });
        }

        await client.query("BEGIN");

        const donationResult = await client.query(
            `
            SELECT *
            FROM donations
            WHERE id = $1
            FOR UPDATE
            `,
            [donationId]
        );

        if (donationResult.rows.length === 0) {
            await client.query("ROLLBACK");

            return res.status(404).json({
                message: "Donation not found"
            });
        }

        const donation = donationResult.rows[0];

        // VALIDATE STATUS TRANSITIONS
        if (
            donation.status === "completed" ||
            donation.status === "cancelled"
        ) {
            await client.query("ROLLBACK");

            return res.status(400).json({
                message: "This donation can no longer be updated"
            });
        }

        if (
            status === "completed" &&
            donation.status !== "confirmed"
        ) {
            await client.query("ROLLBACK");

            return res.status(400).json({
                message: "Donation must be confirmed before completion"
            });
        }

        if (
            status === "confirmed" &&
            donation.status !== "pending"
        ) {
            await client.query("ROLLBACK");

            return res.status(400).json({
                message: "Only pending donations can be confirmed"
            });
        }

        let result;

        if (status === "confirmed") {
            result = await client.query(
                `
                UPDATE donations
                SET
                    status = 'confirmed',
                    confirmed_by_admin_id = $1,
                    confirmed_at = CURRENT_TIMESTAMP,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = $2
                RETURNING *
                `,
                [adminId, donationId]
            );

        } else if (status === "completed") {
            result = await client.query(
                `
                UPDATE donations
                SET
                    status = 'completed',
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = $1
                RETURNING *
                `,
                [donationId]
            );

        } else {
            result = await client.query(
                `
                UPDATE donations
                SET
                    status = 'cancelled',
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = $1
                RETURNING *
                `,
                [donationId]
            );
        }

        // RECORD ADMIN ACTIVITY
        const actionType = {
            confirmed: "confirm_donation",
            completed: "complete_donation",
            cancelled: "cancel_donation"
        };

        await logAdminActivity(
            client,
            adminId,
            actionType[status],
            "donations",
            donationId,
            `Admin changed donation #${donationId} status to ${status}`
        );

        await client.query("COMMIT");

        return res.status(200).json({
            message: `Donation ${status} successfully`,
            donation: result.rows[0]
        });

    } catch (error) {
        await client.query("ROLLBACK");

        console.error("Update donation status error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });

    } finally {
        client.release();
    }
};


module.exports = {
    createDonation,
    getMyDonations,
    getAllDonations,
    updateDonationStatus
};
