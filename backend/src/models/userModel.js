
const pool = require("../config/database");

// Find a user by email
const findUserByEmail = async (email) => {
    const result = await pool.query(
        "SELECT * FROM users WHERE LOWER(email) = LOWER($1)",
        [email]
    );

    return result.rows[0];
};

// Create a new user
const createUser = async (fullName, email, passwordHash, role) => {
    const result = await pool.query(
        `INSERT INTO users (full_name, email, password_hash, role)
         VALUES ($1, $2, $3, $4)
         RETURNING id, full_name, email, role, account_status, created_at`,
        [fullName, email, passwordHash, role]
    );

    return result.rows[0];
};

module.exports = {
    findUserByEmail,
    createUser,
};
