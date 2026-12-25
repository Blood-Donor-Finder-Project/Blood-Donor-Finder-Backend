
const express = require("express");
const router = express.Router();

// Import authentication controller
const authController = require("../controllers/authController");

// Import profile controller
const profileController = require("../controllers/profileController");

// Import upload configuration
const upload = require("../config/upload");

// Import authentication middleware
const {
    verifyToken,
    authorizeRole
} = require("../middleware/authMiddleware");

// Register a new donor or requester
router.post("/register", authController.register);

// Normal login for donor and requester
router.post("/login", authController.login);

// Admin login
router.post("/admin-login", authController.adminLogin);

// Test authenticated user
router.get(
    "/profile-test",
    verifyToken,
    (req, res) => {
        res.status(200).json({
            message: "Authentication successful",
            user: req.user
        });
    }
);

// Test admin-only access
router.get(
    "/admin-test",
    verifyToken,
    authorizeRole("admin"),
    (req, res) => {
        res.status(200).json({
            message: "Admin access successful"
        });
    }
);

// Get logged-in user's profile
router.get(
    "/profile",
    verifyToken,
    profileController.getMyProfile
);

// Update logged-in user's profile
router.put(
    "/profile",
    verifyToken,
    profileController.updateMyProfile
);

// Upload or change profile photo
router.post(
    "/profile/photo",
    verifyToken,
    authorizeRole("donor", "requester"),
    upload,
    profileController.uploadProfilePhoto
);

// Delete profile photo
router.delete(
    "/profile/photo",
    verifyToken,
    authorizeRole("donor", "requester"),
    profileController.deleteProfilePhoto
);



module.exports = router;
