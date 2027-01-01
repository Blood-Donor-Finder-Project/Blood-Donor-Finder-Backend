
const pool = require("../config/database");
const logAdminActivity = require("../utils/adminActivityLogger");

// GET ALL ACTIVE HOSPITALS
const getAllHospitals = async (req, res) => {
    try {
        // Get province from query parameter
        const { province } = req.query;

        // Validate province
        if (province !== undefined &&
            (typeof province !== "string" || !province.trim())) {
            return res.status(400).json({
                message: "Invalid province"
            });
        }

        const result = await pool.query(
            `SELECT *
             FROM hospitals
             WHERE is_active = true
             AND (
                 $1::text IS NULL
                 OR LOWER(TRIM(province)) = LOWER(TRIM($1))
             )
             ORDER BY name ASC`,
            [province ? province.trim() : null]
        );

        return res.status(200).json({
            message: "Hospitals retrieved successfully",
            province: province ? province.trim() : "All provinces",
            count: result.rows.length,
            hospitals: result.rows
        });

    } catch (error) {
        console.error("Get hospitals error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};

const getHospitalProvinces = async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT DISTINCT province
             FROM hospitals
             WHERE is_active = true
             ORDER BY province ASC`
        );

        return res.status(200).json({
            message: "Hospital provinces retrieved successfully",
            count: result.rows.length,
            provinces: result.rows.map(row => row.province)
        });

    } catch (error) {
        console.error("Get hospital provinces error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};


// GET HOSPITAL BY ID
const getHospitalById = async (req, res) => {
    try {
        const hospitalId = Number(req.params.id);

        // Validate hospital ID
        if (!Number.isInteger(hospitalId) || hospitalId <= 0) {
            return res.status(400).json({
                message: "Invalid hospital ID"
            });
        }

        const result = await pool.query(
            `SELECT *
             FROM hospitals
             WHERE id = $1
             AND is_active = true`,
            [hospitalId]
        );

        // Check hospital existence
        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "Hospital not found"
            });
        }

        return res.status(200).json({
            message: "Hospital retrieved successfully",
            hospital: result.rows[0]
        });

    } catch (error) {
        console.error("Get hospital by ID error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};
// CREATE HOSPITAL (ADMIN ONLY)
const createHospital = async (req, res) => {
    let client;

    try {
        client = await pool.connect();

        const adminId = req.user.id;

        const {
            name,
            category,
            province,
            district,
            address,
            phone,
            latitude,
            longitude
        } = req.body || {};

        // 1. Validate required fields
        if (
            typeof name !== "string" ||
            !name.trim() ||
            typeof category !== "string" ||
            !["Public", "Private"].includes(category) ||
            typeof province !== "string" ||
            !province.trim() ||
            typeof address !== "string" ||
            !address.trim()
        ) {
            return res.status(400).json({
                message: "Name, valid category, province and address are required"
            });
        }

        // 2. Validate optional text fields
        if (
            (district !== undefined && district !== null && typeof district !== "string") ||
            (phone !== undefined && phone !== null && typeof phone !== "string")
        ) {
            return res.status(400).json({
                message: "District and phone must be text"
            });
        }

        // 3. Validate latitude and longitude
        const lat =
            latitude === undefined || latitude === null || latitude === ""
                ? null
                : Number(latitude);

        const lng =
            longitude === undefined || longitude === null || longitude === ""
                ? null
                : Number(longitude);

        if (
            (lat === null) !== (lng === null) ||
            (lat !== null &&
                (!Number.isFinite(lat) || lat < -90 || lat > 90)) ||
            (lng !== null &&
                (!Number.isFinite(lng) || lng < -180 || lng > 180))
        ) {
            return res.status(400).json({
                message: "Valid latitude and longitude must be provided together"
            });
        }

        // 4. Start database transaction
        await client.query("BEGIN");

        // 5. Insert hospital
        const result = await client.query(
            `INSERT INTO hospitals
                (
                    name,
                    category,
                    province,
                    district,
                    address,
                    phone,
                    latitude,
                    longitude
                )
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             RETURNING *`,
            [
                name.trim(),
                category,
                province.trim(),
                district?.trim() || null,
                address.trim(),
                phone?.trim() || null,
                lat,
                lng
            ]
        );

        const hospital = result.rows[0];

        // 6. Record admin activity
        await logAdminActivity(
            client,
            adminId,
            "create_hospital",
            "hospitals",
            hospital.id,
            `Admin created hospital: ${hospital.name}`
        );

        // 7. Commit transaction
        await client.query("COMMIT");

        return res.status(201).json({
            message: "Hospital created successfully",
            hospital
        });

    } catch (error) {
        if (client) {
            await client.query("ROLLBACK").catch(() => { });
        }

        console.error("Create hospital error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });

    } finally {
        if (client) {
            client.release();
        }
    }
};

const updateHospital = async (req, res) => {
    const client = await pool.connect();

    try {
        const hospitalId = Number(req.params.id);
        const adminId = req.user.id;

        if (!Number.isInteger(hospitalId) || hospitalId <= 0) {
            return res.status(400).json({
                message: "Invalid hospital ID"
            });
        }

        const {
            name,
            category,
            province,
            district,
            address,
            phone,
            latitude,
            longitude
        } = req.body || {};

        if (
            typeof name !== "string" ||
            !name.trim() ||
            typeof category !== "string" ||
            !["Public", "Private"].includes(category) ||
            typeof province !== "string" ||
            !province.trim() ||
            typeof address !== "string" ||
            !address.trim()
        ) {
            return res.status(400).json({
                message: "Name, valid category, province and address are required"
            });
        }

        if (
            (district !== undefined && district !== null && typeof district !== "string") ||
            (phone !== undefined && phone !== null && typeof phone !== "string")
        ) {
            return res.status(400).json({
                message: "District and phone must be text"
            });
        }

        const lat = latitude === undefined || latitude === null || latitude === ""
            ? null
            : Number(latitude);

        const lng = longitude === undefined || longitude === null || longitude === ""
            ? null
            : Number(longitude);

        if (
            (lat === null) !== (lng === null) ||
            (lat !== null && (!Number.isFinite(lat) || lat < -90 || lat > 90)) ||
            (lng !== null && (!Number.isFinite(lng) || lng < -180 || lng > 180))
        ) {
            return res.status(400).json({
                message: "Valid latitude and longitude must be provided together"
            });
        }

        await client.query("BEGIN");

        const result = await client.query(
            `UPDATE hospitals
             SET name = $1,
                 category = $2,
                 province = $3,
                 district = $4,
                 address = $5,
                 phone = $6,
                 latitude = $7,
                 longitude = $8,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $9
             RETURNING *`,
            [
                name.trim(),
                category,
                province.trim(),
                district?.trim() || null,
                address.trim(),
                phone?.trim() || null,
                lat,
                lng,
                hospitalId
            ]
        );

        if (result.rows.length === 0) {
            await client.query("ROLLBACK");

            return res.status(404).json({
                message: "Hospital not found"
            });
        }

        const hospital = result.rows[0];

        await logAdminActivity(
            client,
            adminId,
            "update_hospital",
            "hospitals",
            hospital.id,
            `Admin updated hospital: ${hospital.name}`
        );

        await client.query("COMMIT");

        return res.status(200).json({
            message: "Hospital updated successfully",
            hospital
        });

    } catch (error) {
        await client.query("ROLLBACK");

        console.error("Update hospital error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });

    } finally {
        client.release();
    }
};

const deactivateHospital = async (req, res) => {
    const client = await pool.connect();

    try {
        const hospitalId = Number(req.params.id);
        const adminId = req.user.id;

        if (!Number.isInteger(hospitalId) || hospitalId <= 0) {
            return res.status(400).json({
                message: "Invalid hospital ID"
            });
        }

        await client.query("BEGIN");

        const result = await client.query(
            `UPDATE hospitals
             SET is_active = false,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $1
             AND is_active = true
             RETURNING *`,
            [hospitalId]
        );

        if (result.rows.length === 0) {
            await client.query("ROLLBACK");

            return res.status(404).json({
                message: "Active hospital not found"
            });
        }

        const hospital = result.rows[0];

        await logAdminActivity(
            client,
            adminId,
            "deactivate_hospital",
            "hospitals",
            hospital.id,
            `Admin deactivated hospital: ${hospital.name}`
        );

        await client.query("COMMIT");

        return res.status(200).json({
            message: "Hospital deactivated successfully",
            hospital
        });

    } catch (error) {
        await client.query("ROLLBACK");

        console.error("Deactivate hospital error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });

    } finally {
        client.release();
    }
};


const reactivateHospital = async (req, res) => {
    const client = await pool.connect();

    try {
        const hospitalId = Number(req.params.id);
        const adminId = req.user.id;

        // Validate hospital ID
        if (!Number.isInteger(hospitalId) || hospitalId <= 0) {
            return res.status(400).json({
                message: "Invalid hospital ID"
            });
        }

        await client.query("BEGIN");

        const result = await client.query(
            `UPDATE hospitals
             SET is_active = true,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $1
             AND is_active = false
             RETURNING *`,
            [hospitalId]
        );

        if (result.rows.length === 0) {
            await client.query("ROLLBACK");

            return res.status(404).json({
                message: "Inactive hospital not found"
            });
        }

        const hospital = result.rows[0];

        // Record admin activity
        await logAdminActivity(
            client,
            adminId,
            "reactivate_hospital",
            "hospitals",
            hospital.id,
            `Admin reactivated hospital: ${hospital.name}`
        );

        await client.query("COMMIT");

        return res.status(200).json({
            message: "Hospital reactivated successfully",
            hospital
        });

    } catch (error) {
        await client.query("ROLLBACK");

        console.error("Reactivate hospital error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });

    } finally {
        client.release();
    }
};

// PERMANENTLY DELETE HOSPITAL
const deleteHospital = async (req, res) => {
    try {
        const hospitalId = Number(req.params.id);

        // Validate hospital ID
        if (!Number.isInteger(hospitalId) || hospitalId <= 0) {
            return res.status(400).json({
                message: "Invalid hospital ID"
            });
        }

        const result = await pool.query(
            `DELETE FROM hospitals
             WHERE id = $1
             RETURNING *`,
            [hospitalId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "Hospital not found"
            });
        }

        return res.status(200).json({
            message: "Hospital permanently deleted successfully",
            hospital: result.rows[0]
        });

    } catch (error) {
        // Prevent deleting hospitals referenced by other records
        if (error.code === "23503") {
            return res.status(409).json({
                message: "Cannot permanently delete this hospital because it is used by existing records. Deactivate it instead."
            });
        }

        console.error("Delete hospital error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};
module.exports = {
    getAllHospitals,
    getHospitalProvinces,
    getHospitalById,
    createHospital,
    updateHospital,
    deactivateHospital,
    reactivateHospital,
    deleteHospital
};