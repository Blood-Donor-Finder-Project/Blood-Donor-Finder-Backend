
const pool = require("../config/database");
// SEARCH AVAILABLE BLOOD DONORS
const searchDonors = async (req, res) => {
    try {
        // Get search filters from URL query
        const { blood_group, province, district } = req.query;

        // Start SQL query
        let query = `
            SELECT
                dp.id AS donor_id,
                u.id AS user_id,
                u.full_name,
                dp.blood_group,
                dp.phone,
                dp.province,
                dp.district,
                dp.availability
            FROM donor_profiles dp
            INNER JOIN users u
                ON dp.user_id = u.id
            WHERE
                dp.availability = true
                AND dp.is_searchable = true
                AND u.account_status = 'active'
        `;

        // Store filter values safely
        const values = [];
        let parameterIndex = 1;

        // Filter by blood group
        if (blood_group) {
            query += ` AND dp.blood_group = $${parameterIndex}`;
            values.push(blood_group.toUpperCase());
            parameterIndex++;
        }

        // Filter by province
        if (province) {
            query += ` AND LOWER(dp.province) = LOWER($${parameterIndex})`;
            values.push(province.trim());
            parameterIndex++;
        }

        // Filter by district
        if (district) {
            query += ` AND LOWER(dp.district) = LOWER($${parameterIndex})`;
            values.push(district.trim());
            parameterIndex++;
        }

        // Sort results by name
        query += ` ORDER BY u.full_name ASC`;

        // Execute query
        const result = await pool.query(query, values);

        // Return donor information
        return res.status(200).json({
            message: "Donors found successfully",
            count: result.rows.length,
            donors: result.rows
        });

    } catch (error) {
        console.error("Search donors error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};

// UPDATE DONOR AVAILABILITY
const updateAvailability = async (req, res) => {
    try {
        const { availability, is_searchable } = req.body || {};

        // Validate both values
        if (
            typeof availability !== "boolean" ||
            typeof is_searchable !== "boolean"
        ) {
            return res.status(400).json({
                message: "Availability and is_searchable must be true or false"
            });
        }

        // Get logged-in donor ID from JWT
        const donorId = req.user.id;

        // Update donor availability
        const result = await pool.query(
            `UPDATE donor_profiles
             SET availability = $1,
                 is_searchable = $2
             WHERE user_id = $3
             RETURNING user_id, availability, is_searchable`,
            [availability, is_searchable, donorId]
        );

        // Check whether donor profile exists
        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "Donor profile not found"
            });
        }

        return res.status(200).json({
            message: "Donor availability updated successfully",
            donor: result.rows[0]
        });

    } catch (error) {
        console.error("Update donor availability error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};


module.exports = {
    searchDonors,
    updateAvailability 
};
