
const pool = require("../config/database");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

// REGISTER A NEW USER
const register = async (req, res) => {
    let client;
    let transactionStarted = false;

    try {
        const {
            full_name,
            email,
            password,
            role,
            phone,
            province,
            district,
            blood_group,
            address,
            date_of_birth,
            gender,
            commune,
            location
        } = req.body || {};

        // Validate basic data types
        if (
            typeof full_name !== "string" ||
            typeof email !== "string" ||
            typeof password !== "string" ||
            typeof role !== "string" ||
            typeof phone !== "string" ||
            typeof province !== "string" ||
            (district !== undefined &&
                district !== null &&
                typeof district !== "string")
        ) {
            return res.status(400).json({
                message: "Invalid registration information"
            });
        }

        // Normalize information
        const normalizedName = full_name.trim();
        const normalizedEmail = email.trim().toLowerCase();
        const normalizedRole = role.trim().toLowerCase();
        const normalizedPhone = phone.trim();
        const normalizedProvince = province.trim();
        const normalizedDistrict = district?.trim() || null;

        const normalizedBloodGroup =
            typeof blood_group === "string"
                ? blood_group.trim().toUpperCase()
                : "";

        // Validate common required information
        if (
            !normalizedName ||
            !normalizedEmail ||
            !password ||
            !normalizedRole ||
            !normalizedPhone ||
            !normalizedProvince
        ) {
            return res.status(400).json({
                message: "Please provide all required information"
            });
        }

        // Validate email
        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!emailPattern.test(normalizedEmail)) {
            return res.status(400).json({
                message: "Please provide a valid email address"
            });
        }

        // Validate password
        if (password.length < 8) {
            return res.status(400).json({
                message: "Password must be at least 8 characters"
            });
        }

        // Only donor and requester can register
        if (!["donor", "requester"].includes(normalizedRole)) {
            return res.status(400).json({
                message: "Invalid registration role"
            });
        }

        const validBloodGroups = [
            "A+", "A-", "B+", "B-",
            "AB+", "AB-", "O+", "O-"
        ];

        // Keep existing donor validation
        if (
            normalizedRole === "donor" &&
            !validBloodGroups.includes(normalizedBloodGroup)
        ) {
            return res.status(400).json({
                message: "Please provide a valid blood group"
            });
        }

        // Requester-specific validation
        let normalizedAddress;
        let normalizedDateOfBirth;
        let normalizedGender;
        let normalizedCommune;
        let normalizedLocation;

        if (normalizedRole === "requester") {
            // Blood group
            if (!validBloodGroups.includes(normalizedBloodGroup)) {
                return res.status(400).json({
                    message: "Please provide a valid blood group"
                });
            }

            // Address
            if (typeof address !== "string" || !address.trim()) {
                return res.status(400).json({
                    message: "Address is required"
                });
            }

            normalizedAddress = address.trim();

            if (normalizedAddress.length > 255) {
                return res.status(400).json({
                    message: "Address must not exceed 255 characters"
                });
            }

            // Location
            if (typeof location !== "string" || !location.trim()) {
                return res.status(400).json({
                    message: "Location is required"
                });
            }

            normalizedLocation = location.trim();

            if (normalizedLocation.length > 255) {
                return res.status(400).json({
                    message: "Location must not exceed 255 characters"
                });
            }

            // Commune
            if (typeof commune !== "string" || !commune.trim()) {
                return res.status(400).json({
                    message: "Commune is required"
                });
            }

            normalizedCommune = commune.trim();

            if (normalizedCommune.length > 100) {
                return res.status(400).json({
                    message: "Commune must not exceed 100 characters"
                });
            }

            // Date of birth: require a real YYYY-MM-DD date
            if (
                typeof date_of_birth !== "string" ||
                !/^\d{4}-\d{2}-\d{2}$/.test(date_of_birth)
            ) {
                return res.status(400).json({
                    message: "Date of birth is required in YYYY-MM-DD format"
                });
            }

            const parsedDate = new Date(`${date_of_birth}T00:00:00.000Z`);

            if (
                Number.isNaN(parsedDate.getTime()) ||
                parsedDate.toISOString().slice(0, 10) !== date_of_birth
            ) {
                return res.status(400).json({
                    message: "Please provide a real date of birth"
                });
            }

            const today = new Date().toISOString().slice(0, 10);

            if (date_of_birth > today) {
                return res.status(400).json({
                    message: "Date of birth cannot be in the future"
                });
            }

            normalizedDateOfBirth = date_of_birth;

            // Gender
            const validGenders = [
                "Female",
                "Male",
                "Prefer not to say"
            ];

            if (
                typeof gender !== "string" ||
                !validGenders.includes(gender.trim())
            ) {
                return res.status(400).json({
                    message: "Gender must be Female, Male, or Prefer not to say"
                });
            }

            normalizedGender = gender.trim();
        }

        // Hash password
        const passwordHash = await bcrypt.hash(password, 10);

        // Connect to PostgreSQL
        client = await pool.connect();

        // Start transaction
        await client.query("BEGIN");
        transactionStarted = true;

        // Check duplicate email
        const existingUser = await client.query(
            "SELECT id FROM users WHERE LOWER(email) = $1",
            [normalizedEmail]
        );

        if (existingUser.rows.length > 0) {
            await client.query("ROLLBACK");
            transactionStarted = false;

            return res.status(409).json({
                message: "Email is already registered"
            });
        }

        // Insert user
        const userResult = await client.query(
            `INSERT INTO users
                (full_name, email, password_hash, role)
             VALUES ($1, $2, $3, $4)
             RETURNING id, full_name, email, role,
                       account_status, created_at`,
            [
                normalizedName,
                normalizedEmail,
                passwordHash,
                normalizedRole
            ]
        );

        const user = userResult.rows[0];

        // Create donor or requester profile
        if (normalizedRole === "donor") {
            await client.query(
                `INSERT INTO donor_profiles
                    (user_id, blood_group, phone, province, district)
                 VALUES ($1, $2, $3, $4, $5)`,
                [
                    user.id,
                    normalizedBloodGroup,
                    normalizedPhone,
                    normalizedProvince,
                    normalizedDistrict
                ]
            );
        } else {
            await client.query(
                `INSERT INTO requester_profiles
                    (
                        user_id,
                        phone,
                        province,
                        district,
                        blood_group,
                        address,
                        date_of_birth,
                        gender,
                        commune,
                        location
                    )
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
                [
                    user.id,
                    normalizedPhone,
                    normalizedProvince,
                    normalizedDistrict,
                    normalizedBloodGroup,
                    normalizedAddress,
                    normalizedDateOfBirth,
                    normalizedGender,
                    normalizedCommune,
                    normalizedLocation
                ]
            );
        }

        // Commit transaction
        await client.query("COMMIT");
        transactionStarted = false;

        return res.status(201).json({
            message: "Registration successful",
            user
        });

    } catch (error) {
        if (client && transactionStarted) {
            await client.query("ROLLBACK");
            transactionStarted = false;
        }

        console.error("Registration error:", error);

        if (error.code === "23505") {
            return res.status(409).json({
                message: "Email is already registered"
            });
        }

        return res.status(500).json({
            message: "Internal server error"
        });

    } finally {
        if (client) {
            client.release();
        }
    }
};

// LOGIN FUNCTION
// requiredRole = null means normal login
// requiredRole = "admin" means admin login
const loginUser = async (req, res, requiredRole = null) => {
    try {
        const { email, password } = req.body || {};

        // Validate input
        if (
            typeof email !== "string" ||
            typeof password !== "string" ||
            !email.trim() ||
            !password
        ) {
            return res.status(400).json({
                message: "Email and password are required"
            });
        }

        // Normalize email
        const normalizedEmail = email.trim().toLowerCase();

        // Find user
        const result = await pool.query(
            `SELECT id, full_name, email, password_hash,
                    role, account_status
             FROM users
             WHERE LOWER(email) = $1`,
            [normalizedEmail]
        );

        if (result.rows.length === 0) {
            return res.status(401).json({
                message: "Invalid email or password"
            });
        }

        const user = result.rows[0];

        // Check whether the user has the correct role
        if (requiredRole && user.role !== requiredRole) {
            return res.status(403).json({
                message: "You are not authorized to access this login"
            });
        }

        // Normal login cannot be used by admins
        if (!requiredRole && user.role === "admin") {
            return res.status(403).json({
                message: "Please use the admin login"
            });
        }

        // Verify password
        const isPasswordValid = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!isPasswordValid) {
            return res.status(401).json({
                message: "Invalid email or password"
            });
        }

        // Check account status
        if (user.account_status !== "active") {
            return res.status(403).json({
                message: "Your account is deactivated"
            });
        }

        // Check JWT secret
        if (!process.env.JWT_SECRET) {
            console.error("JWT_SECRET is missing");

            return res.status(500).json({
                message: "Server configuration error"
            });
        }

        // Create JWT token
        const token = jwt.sign(
            {
                id: user.id,
                role: user.role
            },
            process.env.JWT_SECRET,
            {
                expiresIn: "1d"
            }
        );

        // Return successful login
        return res.status(200).json({
            message: "Login successful",
            token: token,
            user: {
                id: user.id,
                full_name: user.full_name,
                email: user.email,
                role: user.role
            }
        });

    } catch (error) {
        console.error("Login error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};

// NORMAL LOGIN
const login = (req, res) => {
    return loginUser(req, res);
};

// ADMIN LOGIN
const adminLogin = (req, res) => {
    return loginUser(req, res, "admin");
};

// EXPORT CONTROLLERS
module.exports = {
    register,
    login,
    adminLogin
};
