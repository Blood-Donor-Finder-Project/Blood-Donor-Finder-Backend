
const express = require("express");
const router = express.Router();

const {
    getAllUsers,
    getUserById,
    deactivateUser,
    activateUser
} = require("../controllers/adminUserController");

const {
    verifyToken,
    authorizeRole
} = require("../middleware/authMiddleware");

// GET ALL USERS + SEARCH + FILTER
router.get(
    "/",
    verifyToken,
    authorizeRole("admin"),
    getAllUsers
);

// GET USER BY ID
router.get(
    "/:id",
    verifyToken,
    authorizeRole("admin"),
    getUserById
);

// DEACTIVATE USER
router.patch(
    "/:id/deactivate",
    verifyToken,
    authorizeRole("admin"),
    deactivateUser
);

// REACTIVATE USER
router.patch(
    "/:id/activate",
    verifyToken,
    authorizeRole("admin"),
    activateUser
);

module.exports = router;
