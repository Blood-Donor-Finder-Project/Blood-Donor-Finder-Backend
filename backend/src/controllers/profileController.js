
const pool = require("../config/database");
const fs = require("fs/promises");
const path = require("path");

// HELPER: DELETE PHOTO FILE
const deletePhotoFile = async (photoUrl) => {
    // Only delete files stored in our uploads folder
    if (
        typeof photoUrl !== "string" ||
        !photoUrl.startsWith("/uploads/")
    ) {
        return;
    }

    const fileName = photoUrl.slice("/uploads/".length);

    // Prevent directory traversal
    if (!fileName || path.basename(fileName) !== fileName) {
        return;
    }

    const filePath = path.join(
        __dirname,
        "../../uploads",
        fileName
    );

    try {
        await fs.unlink(filePath);
    } catch (error) {
        if (error.code !== "ENOENT") {
            console.error("Photo deletion error:", error);
        }
    }
};


// GET LOGGED-IN USER PROFILE
const getMyProfile = async (req, res) => {
    try {
        const userId = req.user.id;

        const result = await pool.query(
            `SELECT
                u.id,
                u.full_name,
                u.email,
                u.role,
                u.account_status,
                u.profile_photo_url,
                u.created_at,

                dp.blood_group AS donor_blood_group,
                dp.phone AS donor_phone,
                dp.province AS donor_province,
                dp.district AS donor_district,
                dp.availability,
                dp.is_searchable,
                dp.last_donation_date,

               rp.blood_group AS requester_blood_group,
               rp.phone AS requester_phone,
               rp.province AS requester_province,
               rp.district AS requester_district,
               rp.address AS requester_address,
               rp.date_of_birth AS requester_date_of_birth,
               rp.gender AS requester_gender,
               rp.commune AS requester_commune,
               rp.location AS requester_location
            FROM users u

            LEFT JOIN donor_profiles dp
                ON u.id = dp.user_id

            LEFT JOIN requester_profiles rp
                ON u.id = rp.user_id

            WHERE u.id = $1`,
            [userId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "User profile not found"
            });
        }

        const user = result.rows[0];

        let profile = null;

        if (user.role === "donor") {
            profile = {
                blood_group: user.donor_blood_group,
                phone: user.donor_phone,
                province: user.donor_province,
                district: user.donor_district,
                availability: user.availability,
                is_searchable: user.is_searchable,
                last_donation_date: user.last_donation_date
            };
        } else if (user.role === "requester") {
            profile = {
                blood_group: user.requester_blood_group,
                phone: user.requester_phone,
                province: user.requester_province,
                district: user.requester_district,
                address: user.requester_address,
                date_of_birth: user.requester_date_of_birth,
                gender: user.requester_gender,
                commune: user.requester_commune,
                location: user.requester_location
            };
        }
        return res.status(200).json({
            message: "Profile retrieved successfully",
            user: {
                id: user.id,
                full_name: user.full_name,
                email: user.email,
                role: user.role,
                account_status: user.account_status,
                profile_photo_url: user.profile_photo_url,
                created_at: user.created_at,
                profile
            }
        });

    } catch (error) {
        console.error("Get profile error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};


// UPDATE LOGGED-IN USER PROFILE
const updateMyProfile = async (req, res) => {
    let client;
    let transactionStarted = false;

    try {
        const {
            full_name,
            email,
            phone,
            province,
            district,
            blood_group,
            availability,
            is_searchable,
            last_donation_date,
            address,
            date_of_birth,
            gender,
            commune,
            location
        } = req.body;

        const userId = req.user.id;
        const userRole = req.user.role;

        // Validate full name
        if (
            full_name !== undefined &&
            (typeof full_name !== "string" || !full_name.trim())
        ) {
            return res.status(400).json({
                message: "Invalid full name"
            });
        }

        // Validate email
        if (
            email !== undefined &&
            (
                typeof email !== "string" ||
                !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
            )
        ) {
            return res.status(400).json({
                message: "Invalid email address"
            });
        }

        // Validate phone
        if (
            phone !== undefined &&
            (typeof phone !== "string" || !phone.trim())
        ) {
            return res.status(400).json({
                message: "Invalid phone number"
            });
        }

        // Validate province
        if (
            province !== undefined &&
            (typeof province !== "string" || !province.trim())
        ) {
            return res.status(400).json({
                message: "Invalid province"
            });
        }

        // Validate district
        if (
            district !== undefined &&
            district !== null &&
            typeof district !== "string"
        ) {
            return res.status(400).json({
                message: "Invalid district"
            });
        }
        // Validate street address
        if (
            address !== undefined &&
            address !== null &&
            (
                typeof address !== "string" ||
                address.trim().length > 255
            )
        ) {
            return res.status(400).json({
                message: "Invalid street address"
            });
        }

        // Validate date of birth
        if (date_of_birth !== undefined && date_of_birth !== null && date_of_birth !== "") {
            if (
                typeof date_of_birth !== "string" ||
                !/^\d{4}-\d{2}-\d{2}$/.test(date_of_birth) ||
                !Number.isFinite(Date.parse(date_of_birth)) ||
                new Date(date_of_birth).toISOString().slice(0, 10) !== date_of_birth
            ) {
                return res.status(400).json({
                    message: "Invalid date of birth. Use YYYY-MM-DD."
                });
            }

            if (date_of_birth > new Date().toISOString().slice(0, 10)) {
                return res.status(400).json({
                    message: "Date of birth cannot be in the future"
                });
            }
        }

        // Validate gender
        const validGenders = [
            "Female",
            "Male",
            "Other",
            "Prefer not to say"
        ];

        if (
            gender !== undefined &&
            gender !== null &&
            gender !== "" &&
            (
                typeof gender !== "string" ||
                !validGenders.includes(gender.trim())
            )
        ) {
            return res.status(400).json({
                message: "Invalid gender"
            });
        }
        // Validate commune
        if (
            commune !== undefined &&
            commune !== null &&
            (typeof commune !== "string" ||
                !commune.trim() ||
                commune.trim().length > 100)
        ) {
            return res.status(400).json({
                message: "Commune is required and must not exceed 100 characters"
            });
        }

        // Validate location
        if (
            location !== undefined &&
            location !== null &&
            (typeof location !== "string" ||
                !location.trim() ||
                location.trim().length > 255)
        ) {
            return res.status(400).json({
                message: "Location is required and must not exceed 255 characters"
            });
        }

        // Validate blood group
        const validBloodGroups = [
            "A+", "A-", "B+", "B-",
            "AB+", "AB-", "O+", "O-"
        ];

        let normalizedBloodGroup;

        if (blood_group !== undefined) {
            normalizedBloodGroup =
                typeof blood_group === "string"
                    ? blood_group.trim().toUpperCase()
                    : "";

            if (!validBloodGroups.includes(normalizedBloodGroup)) {
                return res.status(400).json({
                    message: "Please provide a valid blood group"
                });
            }
        }

        // Validate donor availability
        if (
            availability !== undefined &&
            typeof availability !== "boolean"
        ) {
            return res.status(400).json({
                message: "Availability must be true or false"
            });
        }

        // Validate search visibility
        if (
            is_searchable !== undefined &&
            typeof is_searchable !== "boolean"
        ) {
            return res.status(400).json({
                message: "Search visibility must be true or false"
            });
        }

        // Validate last donation date
        if (
            last_donation_date !== undefined &&
            last_donation_date !== null
        ) {
            if (
                typeof last_donation_date !== "string" ||
                !/^\d{4}-\d{2}-\d{2}$/.test(last_donation_date) ||
                !Number.isFinite(Date.parse(last_donation_date)) ||
                new Date(last_donation_date).toISOString().slice(0, 10)
                !== last_donation_date
            ) {
                return res.status(400).json({
                    message: "Invalid last donation date. Use YYYY-MM-DD."
                });
            }

            if (
                last_donation_date >
                new Date().toISOString().slice(0, 10)
            ) {
                return res.status(400).json({
                    message: "Last donation date cannot be in the future"
                });
            }
        }

        // Only donors and requesters can update profiles
        if (!["donor", "requester"].includes(userRole)) {
            return res.status(403).json({
                message: "This account cannot update a user profile"
            });
        }
        // Prevent requesters from updating donor-only fields
        if (
            userRole === "requester" &&
            (
                availability !== undefined ||
                is_searchable !== undefined ||
                last_donation_date !== undefined
            )
        ) {
            return res.status(400).json({
                message: "Requesters cannot update donor-specific fields"
            });
        }

        // Start database transaction
        client = await pool.connect();

        await client.query("BEGIN");
        transactionStarted = true;

        // Update common user information
        const userFields = [];
        const userValues = [];

        if (full_name !== undefined) {
            userValues.push(full_name.trim());
            userFields.push(`full_name = $${userValues.length}`);
        }

        if (email !== undefined) {
            userValues.push(email.trim().toLowerCase());
            userFields.push(`email = $${userValues.length}`);
        }

        if (userFields.length > 0) {
            userValues.push(userId);

            await client.query(
                `UPDATE users
                 SET ${userFields.join(", ")},
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = $${userValues.length}`,
                userValues
            );
        }

        // Update donor profile
        if (userRole === "donor") {
            const profileFields = [];
            const profileValues = [];

            if (blood_group !== undefined) {
                profileValues.push(normalizedBloodGroup);
                profileFields.push(`blood_group = $${profileValues.length}`);
            }

            if (phone !== undefined) {
                profileValues.push(phone.trim());
                profileFields.push(`phone = $${profileValues.length}`);
            }

            if (province !== undefined) {
                profileValues.push(province.trim());
                profileFields.push(`province = $${profileValues.length}`);
            }

            if (district !== undefined) {
                profileValues.push(district?.trim() || null);
                profileFields.push(`district = $${profileValues.length}`);
            }

            if (availability !== undefined) {
                profileValues.push(availability);
                profileFields.push(`availability = $${profileValues.length}`);
            }

            if (is_searchable !== undefined) {
                profileValues.push(is_searchable);
                profileFields.push(`is_searchable = $${profileValues.length}`);
            }

            if (last_donation_date !== undefined) {
                profileValues.push(last_donation_date || null);
                profileFields.push(
                    `last_donation_date = $${profileValues.length}`
                );
            }

            if (profileFields.length > 0) {
                profileValues.push(userId);

                await client.query(
                    `UPDATE donor_profiles
                     SET ${profileFields.join(", ")},
                         updated_at = CURRENT_TIMESTAMP
                     WHERE user_id = $${profileValues.length}`,
                    profileValues
                );
            }
        }

        // Update requester profile
        if (userRole === "requester") {
            const profileFields = [];
            const profileValues = [];

            if (blood_group !== undefined) {
                profileValues.push(normalizedBloodGroup);
                profileFields.push(`blood_group = $${profileValues.length}`);
            }

            if (phone !== undefined) {
                profileValues.push(phone.trim());
                profileFields.push(`phone = $${profileValues.length}`);
            }

            if (province !== undefined) {
                profileValues.push(province.trim());
                profileFields.push(`province = $${profileValues.length}`);
            }

            if (district !== undefined) {
                profileValues.push(district?.trim() || null);
                profileFields.push(`district = $${profileValues.length}`);
            }
            if (address !== undefined) {
                profileValues.push(address?.trim() || null);
                profileFields.push(`address = $${profileValues.length}`);
            }

            if (date_of_birth !== undefined) {
                profileValues.push(date_of_birth || null);
                profileFields.push(`date_of_birth = $${profileValues.length}`);
            }
            if (gender !== undefined) {
                profileValues.push(gender?.trim() || null);
                profileFields.push(`gender = $${profileValues.length}`);
            }
            // Update commune
            if (commune !== undefined) {
                profileValues.push(commune === null ? null : commune.trim());
                profileFields.push(`commune = $${profileValues.length}`);
            }

            // Update location
            if (location !== undefined) {
                profileValues.push(location === null ? null : location.trim());
                profileFields.push(`location = $${profileValues.length}`);
            }

            if (profileFields.length > 0) {
                profileValues.push(userId);

                await client.query(
                    `UPDATE requester_profiles
                     SET ${profileFields.join(", ")},
                         updated_at = CURRENT_TIMESTAMP
                     WHERE user_id = $${profileValues.length}`,
                    profileValues
                );
            }
        }

        await client.query("COMMIT");
        transactionStarted = false;

        return res.status(200).json({
            message: "Profile updated successfully"
        });

    } catch (error) {
        if (client && transactionStarted) {
            await client.query("ROLLBACK");
            transactionStarted = false;
        }

        // Handle duplicate email
        if (error.code === "23505") {
            return res.status(409).json({
                message: "This email address is already registered"
            });
        }

        console.error("Update profile error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });

    } finally {
        if (client) {
            client.release();
        }
    }
};


// UPLOAD OR CHANGE PROFILE PHOTO
const uploadProfilePhoto = async (req, res) => {
    try {
        // Check whether a photo was uploaded
        if (!req.file) {
            return res.status(400).json({
                message: "Please select a photo to upload"
            });
        }

        const userId = req.user.id;

        // Get the current photo
        const oldPhotoResult = await pool.query(
            `SELECT profile_photo_url
             FROM users
             WHERE id = $1`,
            [userId]
        );

        if (oldPhotoResult.rows.length === 0) {
            await deletePhotoFile(`/uploads/${req.file.filename}`);

            return res.status(404).json({
                message: "User not found"
            });
        }

        const oldPhotoUrl =
            oldPhotoResult.rows[0].profile_photo_url;

        // Create the new photo URL
        const newPhotoUrl = `/uploads/${req.file.filename}`;

        // Save the new photo URL in the database
        await pool.query(
            `UPDATE users
             SET profile_photo_url = $1,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $2`,
            [newPhotoUrl, userId]
        );

        // Delete the old photo after database update succeeds
        if (oldPhotoUrl && oldPhotoUrl !== newPhotoUrl) {
            await deletePhotoFile(oldPhotoUrl);
        }

        return res.status(200).json({
            message: "Profile photo uploaded successfully",
            profile_photo_url: newPhotoUrl
        });

    } catch (error) {
        // Remove newly uploaded file if saving failed
        if (req.file) {
            await deletePhotoFile(`/uploads/${req.file.filename}`);
        }

        console.error("Upload profile photo error:", error);

        return res.status(500).json({
            message: "Failed to upload profile photo"
        });
    }
};


// DELETE PROFILE PHOTO
const deleteProfilePhoto = async (req, res) => {
    try {
        const userId = req.user.id;

        // Find the current photo
        const result = await pool.query(
            `SELECT profile_photo_url
             FROM users
             WHERE id = $1`,
            [userId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        const oldPhotoUrl = result.rows[0].profile_photo_url;

        if (!oldPhotoUrl) {
            return res.status(404).json({
                message: "You do not have a profile photo"
            });
        }

        // Remove photo URL from database
        await pool.query(
            `UPDATE users
             SET profile_photo_url = NULL,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $1`,
            [userId]
        );

        // Delete the actual image file
        await deletePhotoFile(oldPhotoUrl);

        return res.status(200).json({
            message: "Profile photo deleted successfully"
        });

    } catch (error) {
        console.error("Delete profile photo error:", error);

        return res.status(500).json({
            message: "Failed to delete profile photo"
        });
    }
};


// EXPORT CONTROLLER FUNCTIONS
module.exports = {
    getMyProfile,
    updateMyProfile,
    uploadProfilePhoto,
    deleteProfilePhoto
};
