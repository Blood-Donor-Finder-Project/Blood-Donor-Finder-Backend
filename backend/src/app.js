const express = require("express");
const path = require("path");
const cors = require("cors");
const pool = require("./config/database");
const authRoutes = require("./routes/authRoutes");
const donorRoutes = require("./routes/donorRoutes");
const bloodRequestRoutes = require("./routes/bloodRequestRoutes");
const contactRequestRoutes = require("./routes/contactRequestRoutes");
const messageRoutes = require("./routes/messageRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const hospitalRoutes = require("./routes/hospitalRoutes");
const adminDashboardRoutes = require("./routes/adminDashboardRoutes");
const adminActivityRoutes = require("./routes/adminActivityRoutes");
const adminUserRoutes = require("./routes/adminUserRoutes");
const donationRoutes = require("./routes/donationRoutes");
const app = express();
const allowedOrigins = (process.env.CORS_ORIGIN || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

app.use(cors({
    origin: allowedOrigins.length > 0 ? allowedOrigins : true
}));
app.use("/uploads", express.static(path.join(__dirname, "../uploads")));
app.use(express.json());
app.use("/api/auth", authRoutes);
app.use("/api/donors", donorRoutes);
app.use("/api/blood-requests", bloodRequestRoutes);
app.use("/api/contact-requests", contactRequestRoutes);
app.use("/api/contact-requests", messageRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/hospitals", hospitalRoutes);
app.use("/api/admin/dashboard", adminDashboardRoutes);
app.use("/api/admin/dashboard", adminActivityRoutes);
app.use("/api/admin/users", adminUserRoutes);
app.use("/api/donations", donationRoutes);


app.get("/", (req, res) => {
    res.json({ message: "Welcome to Blood Donor Finder API" });
});

app.get("/api/db-test", async (req, res) => {
    try {
        const result = await pool.query("SELECT NOW()");
        res.json({
            message: "PostgreSQL connected successfully!",
            time: result.rows[0].now,
        });
    } catch (error) {
        console.error("Database error:", error);
        res.status(500).json({
            message: "Database connection failed",
            error: error.message,
        });
    }
});

module.exports = app;