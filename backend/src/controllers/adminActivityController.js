
const pool = require("../config/database");

// GET ADMIN RECENT ACTIVITY
const getRecentActivity = async (req, res) => {
    try {
        // 1. Get recent user registrations
        const registrations = await pool.query(`
            SELECT
                'registration' AS activity_type,
                u.id AS activity_id,
                u.full_name AS description,
                u.role AS details,
                u.created_at AS activity_date
            FROM users u
            WHERE u.role IN ('donor', 'requester')
            ORDER BY u.created_at DESC
            LIMIT 10
        `);

        // 2. Get recent blood requests
        const bloodRequests = await pool.query(`
            SELECT
                'blood_request' AS activity_type,
                br.id AS activity_id,
                u.full_name AS description,
                CONCAT(
                    br.blood_group,
                    ' - ',
                    br.quantity,
                    ' unit(s) - ',
                    br.status
                ) AS details,
                br.created_at AS activity_date
            FROM blood_requests br
            JOIN requester_profiles rp
                ON br.requester_id = rp.id
            JOIN users u
                ON rp.user_id = u.id
            ORDER BY br.created_at DESC
            LIMIT 10
        `);

        // 3. Get recent contact requests
        const contactRequests = await pool.query(`
            SELECT
                'contact_request' AS activity_type,
                cr.id AS activity_id,
                requester.full_name AS description,
                CONCAT(
                    'Contacted donor: ',
                    donor.full_name,
                    ' - Status: ',
                    cr.status
                ) AS details,
                cr.created_at AS activity_date
            FROM contact_requests cr
            JOIN requester_profiles rp
                ON cr.requester_id = rp.id
            JOIN users requester
                ON rp.user_id = requester.id
            JOIN donor_profiles dp
                ON cr.donor_id = dp.id
            JOIN users donor
                ON dp.user_id = donor.id
            ORDER BY cr.created_at DESC
            LIMIT 10
        `);
        // 4. Get recent admin activities
        const adminActivities = await pool.query(`
        SELECT
        'admin_action' AS activity_type,
         aal.id AS activity_id,
         aal.description AS description,
        CONCAT(
            'Admin: ',
            admin.full_name,
            ' - Action: ',
            aal.action_type
        )
            AS details,
         aal.created_at AS activity_date
         FROM admin_activity_logs aal
         JOIN users admin
         ON aal.admin_id = admin.id
         ORDER BY aal.created_at DESC
         LIMIT 10
        `);

        // 5. Combine all activities
        const activities = [
            ...registrations.rows,
            ...bloodRequests.rows,
            ...contactRequests.rows,
            ...adminActivities.rows
        ];


        // 5. Sort activities by newest first
        activities.sort((a, b) => {
            return new Date(b.activity_date) - new Date(a.activity_date);
        });

        // 6. Return only the latest 20 activities
        const recentActivities = activities.slice(0, 20);

        return res.status(200).json({
            message: "Recent activities retrieved successfully",
            total: recentActivities.length,
            activities: recentActivities
        });

    } catch (error) {
        console.error("Recent activity error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};

module.exports = {
    getRecentActivity
};
