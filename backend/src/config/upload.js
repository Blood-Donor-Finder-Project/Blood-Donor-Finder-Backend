
const multer = require("multer");
const path = require("path");
const fs = require("fs/promises");

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, path.join(__dirname, "../../uploads"));
    },

    filename: (req, file, cb) => {
        const extension = path.extname(file.originalname).toLowerCase();

        const fileName = `profile-${req.user.id}-${Date.now()}${extension}`;

        cb(null, fileName);
    }
});

// Check the reported MIME type
const fileFilter = (req, file, cb) => {
    const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/webp"
    ];

    if (allowedTypes.includes(file.mimetype)) {
        cb(null, true);
    } else {
        cb(new Error("Only JPG, PNG, and WEBP images are allowed"));
    }
};

const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: 2 * 1024 * 1024
    }
});

// Handle profile photo upload errors and inspect actual file contents
const uploadProfilePhoto = (req, res, next) => {
    upload.single("photo")(req, res, async (error) => {

        if (error instanceof multer.MulterError) {
            if (error.code === "LIMIT_FILE_SIZE") {
                return res.status(413).json({
                    message: "Image size must not exceed 2 MB"
                });
            }

            return res.status(400).json({
                message: "File upload error",
                error: error.message
            });
        }

        if (error) {
            return res.status(400).json({
                message: error.message
            });
        }

        if (!req.file) {
            return next();
        }

        try {
            // Dynamically import file-type (ES module)
            const { fileTypeFromFile } = await import("file-type");

            // Inspect the actual uploaded file
            const detectedType = await fileTypeFromFile(req.file.path);

            const allowedExtensions = {
                jpg: ["jpg", "jpeg"],
                png: ["png"],
                webp: ["webp"]
            };

            if (!detectedType || !allowedExtensions[detectedType.ext]) {
                await fs.unlink(req.file.path);

                return res.status(400).json({
                    message: "Invalid image file. Only JPG, PNG, and WEBP are allowed"
                });
            }

            // Compare actual file type with reported MIME type
            if (detectedType.mime !== req.file.mimetype) {
                await fs.unlink(req.file.path);

                return res.status(400).json({
                    message: "Image file type does not match its contents"
                });
            }

            // Compare actual file type with filename extension
            const originalExtension = path
                .extname(req.file.originalname)
                .toLowerCase()
                .replace(".", "");

            if (!allowedExtensions[detectedType.ext].includes(originalExtension)) {
                await fs.unlink(req.file.path);

                return res.status(400).json({
                    message: "Image extension does not match its contents"
                });
            }

            next();

        } catch (validationError) {
            // Remove uploaded file if validation fails
            try {
                await fs.unlink(req.file.path);
            } catch (cleanupError) {
                console.error("Upload cleanup error:", cleanupError);
            }

            console.error("Image validation error:", validationError);

            return res.status(500).json({
                message: "Failed to validate uploaded image"
            });
        }
    });
};

module.exports = uploadProfilePhoto;
