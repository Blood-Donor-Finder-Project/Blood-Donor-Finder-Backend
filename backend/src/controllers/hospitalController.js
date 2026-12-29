
const pool = require("../config/database");

// GET ALL ACTIVE HOSPITALS
const getAllHospitals = async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT *
             FROM hospitals
             WHERE is_active = true
             ORDER BY name ASC`
        );

        return res.status(200).json({
            message: "Hospitals retrieved successfully",
            hospitals: result.rows
        });

    } catch (error) {
        console.error("Get hospitals error:", error);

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
// CREATE HOSPITAL
const createHospital = async (req, res) => {
    try {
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

        // Validate required fields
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

        // Validate coordinates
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

        // Insert hospital into database
        const result = await pool.query(
            `INSERT INTO hospitals
                (name, category, province, district, address, phone, latitude, longitude)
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

        return res.status(201).json({
            message: "Hospital created successfully",
            hospital: result.rows[0]
        });

    } catch (error) {
        console.error("Create hospital error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};

// UPDATE HOSPITAL
const updateHospital = async (req, res) => {
    try {
        const hospitalId = Number(req.params.id);

        // Validate hospital ID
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

        // Validate required fields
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

        // Validate optional text fields
        if (
            (district !== undefined && district !== null && typeof district !== "string") ||
            (phone !== undefined && phone !== null && typeof phone !== "string")
        ) {
            return res.status(400).json({
                message: "District and phone must be text"
            });
        }

        // Validate coordinates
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

        // Update hospital in database
        const result = await pool.query(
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

        // Check hospital existence
        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "Hospital not found"
            });
        }

        return res.status(200).json({
            message: "Hospital updated successfully",
            hospital: result.rows[0]
        });

    } catch (error) {
        console.error("Update hospital error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};

// DEACTIVATE HOSPITAL
const deactivateHospital = async (req, res) => {
    try {
        const hospitalId = Number(req.params.id);

        // Validate hospital ID
        if (!Number.isInteger(hospitalId) || hospitalId <= 0) {
            return res.status(400).json({
                message: "Invalid hospital ID"
            });
        }

        const result = await pool.query(
            `UPDATE hospitals
             SET is_active = false,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $1
             AND is_active = true
             RETURNING *`,
            [hospitalId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "Active hospital not found"
            });
        }

        return res.status(200).json({
            message: "Hospital deactivated successfully",
            hospital: result.rows[0]
        });

    } catch (error) {
        console.error("Deactivate hospital error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};

 // REACTIVATE HOSPITAL
const reactivateHospital = async (req, res) => {
    try {
        const hospitalId = Number(req.params.id);

        // Validate hospital ID
        if (!Number.isInteger(hospitalId) || hospitalId <= 0) {
            return res.status(400).json({
                message: "Invalid hospital ID"
            });
        }

        const result = await pool.query(
            `UPDATE hospitals
             SET is_active = true,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $1
             AND is_active = false
             RETURNING *`,
            [hospitalId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "Inactive hospital not found"
            });
        }

        return res.status(200).json({
            message: "Hospital reactivated successfully",
            hospital: result.rows[0]
        });

    } catch (error) {
        console.error("Reactivate hospital error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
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
    getHospitalById,
    createHospital,
    updateHospital,
    deactivateHospital,
    reactivateHospital,
    deleteHospital 
};
