
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const AdmZip = require("adm-zip");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors({
    origin: "*",
    methods: ["GET", "POST", "OPTIONS"]
}));

app.use(express.json({ limit: "2mb" }));
app.use(express.static(__dirname));

// ======================================
// UPLOAD CONFIGURATION
// ======================================

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 50 * 1024 * 1024,
        files: 30,
        fieldSize: 1024 * 1024
    },
    fileFilter: (req, file, callback) => {
        const ext = path.extname(file.originalname).toLowerCase();

        const allowed = [
            ".zip", ".html", ".htm",
            ".css", ".js", ".json",
            ".png", ".jpg", ".jpeg",
            ".svg", ".webp", ".woff", ".woff2"
        ];

        if (allowed.includes(ext)) {
            return callback(null, true);
        }

        callback(new Error(
            "Unsupported file type: " + ext
        ));
    }
});

// ======================================
// HOME ROUTE
// ======================================

app.get("/", (req, res) => {
    res.json({
        name: "SK BUILD APK",
        status: "online",
        version: "1.0.0",
        message: "SK BUILD APK backend is running."
    });
});

// ======================================
// HEALTH CHECK
// ======================================

app.get("/api/health", (req, res) => {
    res.json({
        success: true,
        server: "SK BUILD APK",
        status: "healthy",
        timestamp: new Date().toISOString()
    });
});

// ======================================
// PROJECT INSPECTION
// ======================================

app.post(
    "/api/project/inspect",
    upload.array("files", 30),
    (req, res) => {

        try {
            const appName =
                (req.body.appName || "").trim();

            const packageName =
                (req.body.packageName || "").trim();

            if (!appName) {
                return res.status(400).json({
                    success: false,
                    error: "Application name is required."
                });
            }

            if (appName.length > 60) {
                return res.status(400).json({
                    success: false,
                    error: "Application name is too long."
                });
            }

            const packageRegex =
                /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/;

            if (!packageRegex.test(packageName)) {
                return res.status(400).json({
                    success: false,
                    error: "Invalid package name."
                });
            }

            const files = req.files || [];

            if (files.length === 0) {
                return res.status(400).json({
                    success: false,
                    error: "Please upload your project files."
                });
            }

            let hasHtml = false;
            let projectFiles = [];
            let totalSize = 0;

            const addFile = (filePath, size) => {
                const normalized = filePath.replace(/\\/g, "/");

                if (
                    normalized.startsWith("/") ||
                    normalized.split("/").includes("..") ||
                    normalized.includes("\0")
                ) {
                    throw new Error(
                        "Unsafe project file path detected."
                    );
                }

                totalSize += size || 0;

                if (totalSize > 100 * 1024 * 1024) {
                    throw new Error(
                        "Project is too large. Maximum size is 100MB."
                    );
                }

                if (
                    /^index\.html$/i.test(normalized) ||
                    /\/index\.html$/i.test(normalized)
                ) {
                    hasHtml = true;
                }

                projectFiles.push(normalized);
            };

            for (const file of files) {

                const filename =
                    file.originalname.toLowerCase();

                if (filename.endsWith(".zip")) {

                    let zip;

                    try {
                        zip = new AdmZip(file.buffer);
                    } catch (error) {
                        return res.status(400).json({
                            success: false,
                            error: "Invalid ZIP archive."
                        });
                    }

                    const entries = zip.getEntries();

                    if (entries.length > 500) {
                        return res.status(400).json({
                            success: false,
                            error: "Too many files in ZIP archive."
                        });
                    }

                    for (const entry of entries) {
                        if (entry.isDirectory) continue;

                        addFile(
                            entry.entryName,
                            entry.header.size
                        );
                    }

                } else {
                    addFile(
                        file.originalname,
                        file.size
                    );
                }
            }

            if (!hasHtml) {
                return res.status(400).json({
                    success: false,
                    error: "Your project must contain index.html."
                });
            }

            return res.json({
                success: true,
                status: "validated",
                appName,
                packageName,
                totalFiles: projectFiles.length,
                totalSize,
                files: projectFiles,
                message:
                    "Project validation completed successfully. Ready for APK build engine integration."
            });

        } catch (error) {
            console.error(
                "Project inspection error:",
                error
            );

            return res.status(400).json({
                success: false,
                error: error.message ||
                    "Project inspection failed."
            });
        }
    }
);

// ======================================
// UPLOAD ERROR HANDLER
// ======================================

app.use((error, req, res, next) => {
    console.error("Server error:", error);

    if (error instanceof multer.MulterError) {
        return res.status(400).json({
            success: false,
            error: error.code === "LIMIT_FILE_SIZE"
                ? "File is too large. Maximum size is 50MB."
                : error.code === "LIMIT_FILE_COUNT"
                ? "Too many files uploaded."
                : error.message
        });
    }

    return res.status(400).json({
        success: false,
        error: error.message || "Upload failed."
    });
});

// ======================================
// START SERVER
// ======================================

app.listen(PORT, "0.0.0.0", () => {
    console.log(
        "SK BUILD APK server running on port " + PORT
    );
});
