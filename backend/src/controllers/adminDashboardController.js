
const pool = require("../config/database");

// GET ADMIN DASHBOARD STATISTICS
const getDashboardStats = async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT
                (SELECT COUNT(*)
                 FROM users
                 WHERE role = 'donor'
                 AND account_status = 'active'
                ) AS total_donors,

                (SELECT COUNT(*)
                 FROM users
                 WHERE role = 'requester'
                 AND account_status = 'active'
                ) AS total_requesters,

                (SELECT COUNT(*)
                 FROM hospitals
                 WHERE is_active = true
                ) AS total_hospitals,

                (SELECT COUNT(*)
                 FROM blood_requests
                ) AS total_blood_requests,

                (SELECT COUNT(*)
                 FROM blood_requests
                 WHERE status = 'pending'
                ) AS pending_blood_requests
        `);

        return res.status(200).json({
            message: "Dashboard statistics retrieved successfully",
            statistics: result.rows[0]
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
