
const pool = require("../config/database");

// GET ADMIN DASHBOARD STATISTICS
const getDashboardStats = async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT
                -- USER STATISTICS
                (SELECT COUNT(*)
                 FROM users
                 WHERE role IN ('donor', 'requester')
                ) AS total_users,

                (SELECT COUNT(*)
                 FROM users
                 WHERE role = 'donor'
                ) AS total_donors,

                (SELECT COUNT(*)
                 FROM users
                 WHERE role = 'requester'
                ) AS total_requesters,

                (SELECT COUNT(*)
                 FROM users
                 WHERE role IN ('donor', 'requester')
                 AND account_status = 'active'
                ) AS active_users,

                (SELECT COUNT(*)
                 FROM users
                 WHERE role IN ('donor', 'requester')
                 AND account_status = 'deactivated'
                ) AS deactivated_users,

                -- BLOOD REQUEST STATISTICS
                (SELECT COUNT(*)
                 FROM blood_requests
                ) AS total_blood_requests,

                (SELECT COUNT(*)
                 FROM blood_requests
                 WHERE status = 'pending'
                ) AS pending_blood_requests,

                (SELECT COUNT(*)
                 FROM blood_requests
                 WHERE status = 'approved'
                ) AS approved_blood_requests,

                (SELECT COUNT(*)
                 FROM blood_requests
                 WHERE status = 'fulfilled'
                ) AS fulfilled_blood_requests,

                (SELECT COUNT(*)
                 FROM blood_requests
                 WHERE status = 'rejected'
                ) AS rejected_blood_requests,

                (SELECT COUNT(*)
                 FROM blood_requests
                 WHERE status = 'cancelled'
                ) AS cancelled_blood_requests,

                (SELECT COUNT(*)
                 FROM blood_requests
                 WHERE urgency IN ('urgent', 'emergency')
                ) AS urgent_blood_requests,

                -- HOSPITAL STATISTICS
                (SELECT COUNT(*)
                 FROM hospitals
                ) AS total_hospitals,

                (SELECT COUNT(*)
                 FROM hospitals
                 WHERE is_active = true
                ) AS active_hospitals,

                (SELECT COUNT(*)
                 FROM hospitals
                 WHERE is_active = false
                ) AS deactivated_hospitals,

                (SELECT COUNT(*)
                 FROM hospitals
                 WHERE category = 'Public'
                ) AS public_hospitals,

                (SELECT COUNT(*)
                 FROM hospitals
                 WHERE category = 'Private'
                ) AS private_hospitals,

                -- CONTACT REQUEST STATISTICS
                (SELECT COUNT(*)
                 FROM contact_requests
                ) AS total_contact_requests,

                (SELECT COUNT(*)
                 FROM contact_requests
                 WHERE status = 'pending'
                ) AS pending_contact_requests,

                (SELECT COUNT(*)
                 FROM contact_requests
                 WHERE status = 'accepted'
                ) AS accepted_contact_requests,

                (SELECT COUNT(*)
                 FROM contact_requests
                 WHERE status = 'rejected'
                ) AS rejected_contact_requests,

                -- DONATION STATISTICS
                (SELECT COUNT(*)
                 FROM donations
                ) AS total_donations,

                (SELECT COUNT(*)
                 FROM donations
                 WHERE status = 'pending'
                ) AS pending_donations,

                (SELECT COUNT(*)
                 FROM donations
                 WHERE status = 'confirmed'
                ) AS confirmed_donations,

                (SELECT COUNT(*)
                 FROM donations
                 WHERE status = 'completed'
                ) AS completed_donations,

                (SELECT COUNT(*)
                 FROM donations
                 WHERE status = 'cancelled'
                ) AS cancelled_donations
        `);
        const statistics = Object.fromEntries(
            Object.entries(result.rows[0]).map(([key, value]) => [
                key,
                Number(value)
            ])
        );

        return res.status(200).json({
            message: "Dashboard statistics retrieved successfully",
            statistics: statistics
        });


    } catch (error) {
        console.error("Dashboard statistics error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};


module.exports = {
    getDashboardStats
};
