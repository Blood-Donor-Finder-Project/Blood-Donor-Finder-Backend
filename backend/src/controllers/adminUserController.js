
const pool = require("../config/database");
const logAdminActivity = require("../utils/adminActivityLogger");

// GET ALL USERS + SEARCH + FILTER
const getAllUsers = async (req, res) => {
    try {
        const { search, role, account_status } = req.query;

        // Build SQL query conditions
        const conditions = ["u.role IN ('donor', 'requester')"];
        const values = [];

        if (search && search.trim() !== "") {
            values.push(`%${search.trim()}%`);

            conditions.push(`
                (
                    u.full_name ILIKE $${values.length}
                    OR u.email ILIKE $${values.length}
                )
            `);
        }

        if (role) {
            if (!["donor", "requester"].includes(role)) {
                return res.status(400).json({
                    message: "Role must be donor or requester"
                });
            }

            values.push(role);
            conditions.push(`u.role = $${values.length}`);
        }

        if (account_status) {
            if (!["active", "deactivated"].includes(account_status)) {
                return res.status(400).json({
                    message: "Account status must be active or deactivated"
                });
            }

            values.push(account_status);
            conditions.push(`u.account_status = $${values.length}`);
        }

        const query = `
            SELECT
                u.id,
                u.full_name,
                u.email,
                u.role,
                u.account_status,
                u.profile_photo_url,
                u.created_at,
                CASE
                    WHEN u.role = 'donor' THEN dp.phone
                    WHEN u.role = 'requester' THEN rp.phone
                END AS phone,
                CASE
                    WHEN u.role = 'donor' THEN dp.province
                    WHEN u.role = 'requester' THEN rp.province
                END AS province,
                CASE
                    WHEN u.role = 'donor' THEN dp.district
                    WHEN u.role = 'requester' THEN rp.district
                END AS district
            FROM users u
            LEFT JOIN donor_profiles dp
                ON u.id = dp.user_id
            LEFT JOIN requester_profiles rp
                ON u.id = rp.user_id
            WHERE ${conditions.join(" AND ")}
            ORDER BY u.created_at DESC
        `;

        const result = await pool.query(query, values);

        return res.status(200).json({
            message: "Users retrieved successfully",
            total: result.rows.length,
            users: result.rows
        });

    } catch (error) {
        console.error("Get all users error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};


// GET USER BY ID
const getUserById = async (req, res) => {
    try {
        const userId = Number(req.params.id);

        if (!Number.isInteger(userId) || userId <= 0) {
            return res.status(400).json({
                message: "Invalid user ID"
            });
        }

        const result = await pool.query(`
            SELECT
                u.id,
                u.full_name,
                u.email,
                u.role,
                u.account_status,
                u.profile_photo_url,
                u.created_at,
                u.updated_at,
                CASE
                    WHEN u.role = 'donor' THEN dp.phone
                    WHEN u.role = 'requester' THEN rp.phone
                END AS phone,
                CASE
                    WHEN u.role = 'donor' THEN dp.province
                    WHEN u.role = 'requester' THEN rp.province
                END AS province,
                CASE
                    WHEN u.role = 'donor' THEN dp.district
                    WHEN u.role = 'requester' THEN rp.district
                END AS district,
                dp.blood_group AS donor_blood_group,
                dp.availability AS donor_availability,
                rp.blood_group AS requester_blood_group
            FROM users u
            LEFT JOIN donor_profiles dp
                ON u.id = dp.user_id
            LEFT JOIN requester_profiles rp
                ON u.id = rp.user_id
            WHERE u.id = $1
            AND u.role IN ('donor', 'requester')
        `, [userId]);

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        return res.status(200).json({
            message: "User details retrieved successfully",
            user: result.rows[0]
        });

    } catch (error) {
        console.error("Get user by ID error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};
// DEACTIVATE USER ACCOUNT

const deactivateUser = async (req, res) => {
    const client = await pool.connect();

    try {
        const userId = Number(req.params.id);
        const adminId = req.user.id;

        if (!Number.isInteger(userId) || userId <= 0) {
            return res.status(400).json({
                message: "Invalid user ID"
            });
        }

        await client.query("BEGIN");

        const result = await client.query(`
            UPDATE users
            SET
                account_status = 'deactivated',
                updated_at = CURRENT_TIMESTAMP
            WHERE id = $1
            AND role IN ('donor', 'requester')
            AND account_status = 'active'
            RETURNING id, full_name, email, role, account_status
        `, [userId]);

        if (result.rows.length === 0) {
            await client.query("ROLLBACK");

            return res.status(404).json({
                message: "Active donor or requester account not found"
            });
        }

        const user = result.rows[0];

        await logAdminActivity(
            client,
            adminId,
            "deactivate_user",
            "users",
            user.id,
            `Admin deactivated the account of ${user.full_name}`
        );

        await client.query("COMMIT");

        return res.status(200).json({
            message: "User account deactivated successfully",
            user
        });

    } catch (error) {
        await client.query("ROLLBACK");

        console.error("Deactivate user error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });

    } finally {
        client.release();
    }
};
const activateUser = async (req, res) => {
    const client = await pool.connect();

    try {
        const userId = Number(req.params.id);
        const adminId = req.user.id;

        if (!Number.isInteger(userId) || userId <= 0) {
            return res.status(400).json({
                message: "Invalid user ID"
            });
        }

        await client.query("BEGIN");

        const result = await client.query(`
            UPDATE users
            SET
                account_status = 'active',
                updated_at = CURRENT_TIMESTAMP
            WHERE id = $1
            AND role IN ('donor', 'requester')
            AND account_status = 'deactivated'
            RETURNING id, full_name, email, role, account_status
        `, [userId]);

        if (result.rows.length === 0) {
            await client.query("ROLLBACK");

            return res.status(404).json({
                message: "Deactivated donor or requester account not found"
            });
        }

        const user = result.rows[0];

        await logAdminActivity(
            client,
            adminId,
            "activate_user",
            "users",
            user.id,
            `Admin reactivated the account of ${user.full_name}`
        );

        await client.query("COMMIT");

        return res.status(200).json({
            message: "User account reactivated successfully",
            user
        });

    } catch (error) {
        await client.query("ROLLBACK");

        console.error("Activate user error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });

    } finally {
        client.release();
    }
};

module.exports = {
    getAllUsers,
    getUserById,
    deactivateUser,
    activateUser
};
