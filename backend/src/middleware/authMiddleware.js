
const jwt = require("jsonwebtoken");
const pool = require("../config/database");

// VERIFY USER AUTHENTICATION
const verifyToken = async (req, res, next) => {
    try {
        // Get token from request headers
        const authHeader = req.headers.authorization;

        // Check whether token exists
        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return res.status(401).json({
                message: "Access denied. Please login first."
            });
        }

        // Extract token
        const token = authHeader.split(" ")[1];

        // Check JWT secret
        if (!process.env.JWT_SECRET) {
            console.error("JWT_SECRET is missing");

            return res.status(500).json({
                message: "Server configuration error"
            });
        }

        // Verify token
        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        // Find the latest user information in PostgreSQL
        const result = await pool.query(
            `SELECT id, full_name, email, role, account_status
             FROM users
             WHERE id = $1`,
            [decoded.id]
        );

        // Check whether user exists
        if (result.rows.length === 0) {
            return res.status(401).json({
                message: "User account not found. Please login again."
            });
        }

        const user = result.rows[0];

        // Check account status
        if (user.account_status !== "active") {
            return res.status(403).json({
                message: "Your account is deactivated."
            });
        }

        // Attach latest user information to request
        req.user = {
            id: user.id,
            full_name: user.full_name,
            email: user.email,
            role: user.role
        };

        // Continue to the next middleware or route
        next();

    } catch (error) {
        console.error("Authentication error:", error.message);

        if (error.name === "JsonWebTokenError" ||
            error.name === "TokenExpiredError") {
            return res.status(401).json({
                message: "Invalid or expired token. Please login again."
            });
        }

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};

// CHECK USER ROLE
const authorizeRole = (...allowedRoles) => {
    return (req, res, next) => {

        // Check whether user information exists
        if (!req.user) {
            return res.status(401).json({
                message: "Please login first"
            });
        }

        // Check whether user's current role is allowed
        if (!allowedRoles.includes(req.user.role)) {
            return res.status(403).json({
                message: "Access denied. You do not have permission."
            });
        }

        // Allow user to continue
        next();
    };
};

// EXPORT MIDDLEWARE
module.exports = {
    verifyToken,
    authorizeRole
};
