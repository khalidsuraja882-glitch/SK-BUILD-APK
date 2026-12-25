
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const AdmZip = require("adm-zip");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 50 * 1024 * 1024,
        files: 30
    }
});

app.get("/", (req, res) => {
    res.json({
        name: "SK BUILD APK",
        status: "online",
        version: "1.0.0",
        message: "SK BUILD APK backend is running."
    });
});

app.get("/api/health", (req, res) => {
    res.json({
        success: true,
        server: "SK BUILD APK",
        status: "healthy"
    });
});

app.post("/api/project/inspect",
    upload.array("files", 30),
    (req, res) => {
        try {
            const appName = req.body.appName || "";
            const packageName = req.body.packageName || "";

            if (!appName.trim()) {
                return res.status(400).json({
                    success: false,
                    error: "Application name is required."
                });
            }

            if (!/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/.test(packageName)) {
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

            for (const file of files) {
                const filename = file.originalname.toLowerCase();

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

                    let totalSize = 0;

                    for (const entry of entries) {
                        if (entry.isDirectory) continue;

                        const path = entry.entryName;

                        if (
                            path.startsWith("/") ||
                            path.split("/").includes("..")
                        ) {
                            return res.status(400).json({
                                success: false,
                                error: "Unsafe ZIP file path detected."
                            });
                        }

                        totalSize += entry.header.size || 0;

                        if (totalSize > 100 * 1024 * 1024) {
                            return res.status(400).json({
                                success: false,
                                error: "ZIP project is too large."
                            });
                        }

                        if (/^index\.html$/i.test(path) ||
                            /\/index\.html$/i.test(path)) {
                            hasHtml = true;
                        }

                        projectFiles.push(path);
                    }

                } else if (
                    filename.endsWith(".html") ||
                    filename.endsWith(".htm")
                ) {
                    hasHtml = true;
                    projectFiles.push(file.originalname);

                } else if (
                    /\.(css|js|json|png|jpg|jpeg|svg|webp|woff2?)$/i.test(filename)
                ) {
                    projectFiles.push(file.originalname);

                } else {
                    return res.status(400).json({
                        success: false,
                        error: "Unsupported file: " + file.originalname
                    });
                }
            }

            if (!hasHtml) {
                return res.status(400).json({
                    success: false,
                    error: "Your project must contain index.html."
                });
            }

            res.json({
                success: true,
                status: "validated",
                appName,
                packageName,
                totalFiles: projectFiles.length,
                files: projectFiles,
                message: "Project validation completed. Ready for APK build engine integration."
            });

        } catch (error) {
            console.error(error);

            res.status(500).json({
                success: false,
                error: "Project inspection failed."
            });
        }
    }
);

app.listen(PORT, "0.0.0.0", () => {
    console.log("SK BUILD APK server running on port " + PORT);
});
