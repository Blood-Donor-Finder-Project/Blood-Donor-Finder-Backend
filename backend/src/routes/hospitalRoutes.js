
const express = require("express");
const router = express.Router();

const {
    getAllHospitals,
    getHospitalProvinces,
    getHospitalById,
    createHospital,
    updateHospital,
    deactivateHospital,
    reactivateHospital,
    deleteHospital
} = require("../controllers/hospitalController");
const {
    verifyToken,
    authorizeRole
} = require("../middleware/authMiddleware");

// GET ALL ACTIVE HOSPITALS
router.get(
    "/",
    verifyToken,
    getAllHospitals
);
// GET ALL PROVINCES WITH ACTIVE HOSPITALS
router.get(
    "/provinces",
    verifyToken,
    getHospitalProvinces
);

// GET HOSPITAL BY ID
router.get(
    "/:id",
    verifyToken,
    getHospitalById
);

// CREATE HOSPITAL (ADMIN ONLY)
router.post(
    "/",
    verifyToken,
    authorizeRole("admin"),
    createHospital
);
// UPDATE HOSPITAL (ADMIN ONLY)
router.put(
    "/:id",
    verifyToken,
    authorizeRole("admin"),
    updateHospital
);
// DEACTIVATE HOSPITAL (ADMIN ONLY)
router.patch(
    "/:id/status",
    verifyToken,
    authorizeRole("admin"),
    deactivateHospital
);
// REACTIVATE HOSPITAL (ADMIN ONLY)
router.patch(
    "/:id/activate",
    verifyToken,
    authorizeRole("admin"),
    reactivateHospital
);

// PERMANENTLY DELETE HOSPITAL (ADMIN ONLY)
router.delete(
    "/:id",
    verifyToken,
    authorizeRole("admin"),
    deleteHospital
);


module.exports = router;

