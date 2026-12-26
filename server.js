
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const AdmZip = require("adm-zip");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;

const JOB_DIR = path.join("/tmp", "sk-build-apk-jobs");

fs.mkdirSync(JOB_DIR, { recursive: true });

// ======================================
// FRONTEND DIRECTORY
// ======================================

const possibleFrontendDirs = [
    __dirname,
    path.join(__dirname, "public"),
    path.join(__dirname, "www"),
    path.join(__dirname, "client")
];

const FRONTEND_DIR = possibleFrontendDirs.find(dir =>
    fs.existsSync(path.join(dir, "index.html"))
);

if (FRONTEND_DIR) {
    console.log("Website directory:", FRONTEND_DIR);
    app.use(express.static(FRONTEND_DIR));
} else {
    console.error("WARNING: index.html was not found.");
}

// ======================================
// MIDDLEWARE
// ======================================

app.use(cors({
    origin: "*",
    methods: ["GET", "POST", "OPTIONS"]
}));

app.use(express.json({ limit: "2mb" }));

// ======================================
// HOME
// ======================================

app.get("/", (req, res) => {
    if (!FRONTEND_DIR) {
        return res.status(404).send("Website index.html not found.");
    }

    res.sendFile(path.join(FRONTEND_DIR, "index.html"));
});

app.get("/index.html", (req, res) => {
    if (!FRONTEND_DIR) {
        return res.status(404).send("index.html not found.");
    }

    res.sendFile(path.join(FRONTEND_DIR, "index.html"));
});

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
            ".svg", ".webp", ".gif",
            ".ico", ".woff", ".woff2",
            ".ttf", ".otf", ".mp3",
            ".mp4"
        ];

        if (allowed.includes(ext)) {
            return callback(null, true);
        }

        callback(new Error("Unsupported file type: " + ext));
    }
});

// ======================================
// PROJECT PATH VALIDATION
// ======================================

function safeProjectPath(filePath) {
    const normalized = String(filePath)
        .replace(/\\/g, "/")
        .replace(/^\.\/+/, "");

    if (
        !normalized ||
        normalized.startsWith("/") ||
        normalized.includes("\0") ||
        normalized.split("/").some(part =>
            part === ".." || part === ""
        )
    ) {
        throw new Error("Unsafe project file path detected.");
    }

    return normalized;
}

// ======================================
// HEALTH CHECK
// ======================================

app.get("/api/health", (req, res) => {
    res.json({
        success: true,
        server: "SK BUILD APK",
        status: "healthy",
        websiteFound: Boolean(FRONTEND_DIR),
        buildEngine: "GitHub Actions",
        timestamp: new Date().toISOString()
    });
});

// ======================================
// BUILD CONFIGURATION
// ======================================

function getBuildConfiguration() {
    const required = [
        "GITHUB_OWNER",
        "GITHUB_REPO",
        "GITHUB_TOKEN",
        "BUILD_DOWNLOAD_SECRET",
        "RENDER_EXTERNAL_URL"
    ];

    const missing = required.filter(key =>
        !process.env[key] ||
        !process.env[key].trim()
    );

    if (missing.length > 0) {
        console.error("Missing environment variables:", missing);

        throw new Error(
            "Missing Render environment variables: " +
            missing.join(", ")
        );
    }

    return {
        owner: process.env.GITHUB_OWNER.trim(),
        repo: process.env.GITHUB_REPO.trim(),
        token: process.env.GITHUB_TOKEN.trim(),
        downloadSecret: process.env.BUILD_DOWNLOAD_SECRET.trim(),
        baseUrl: process.env.RENDER_EXTERNAL_URL.trim().replace(/\/+$/, "")
    };
}

// ======================================
// PREPARE PROJECT ZIP
// ======================================

function prepareProject(files) {
    const zip = new AdmZip();

    let hasHtml = false;
    let totalSize = 0;
    let totalFiles = 0;

    const projectFiles = [];

    for (const file of files) {
        const originalName = file.originalname;

        if (path.extname(originalName).toLowerCase() === ".zip") {
            let sourceZip;

            try {
                sourceZip = new AdmZip(file.buffer);
            } catch (error) {
                throw new Error("Invalid ZIP archive.");
            }

            const entries = sourceZip.getEntries();

            if (entries.length > 500) {
                throw new Error("Too many files in ZIP archive.");
            }

            for (const entry of entries) {
                if (entry.isDirectory) continue;

                const name = safeProjectPath(entry.entryName);
                const data = entry.getData();

                totalSize += data.length;
                totalFiles++;

                if (totalSize > 100 * 1024 * 1024) {
                    throw new Error("Project exceeds the 100MB limit.");
                }

                if (
                    /^index\.html$/i.test(name) ||
                    /\/index\.html$/i.test(name)
                ) {
                    hasHtml = true;
                }

                zip.addFile(name, data);
                projectFiles.push(name);
            }
        } else {
            const name = safeProjectPath(originalName);

            totalSize += file.size;
            totalFiles++;

            if (totalSize > 100 * 1024 * 1024) {
                throw new Error("Project exceeds the 100MB limit.");
            }

            if (/^index\.html$/i.test(name)) {
                hasHtml = true;
            }

            zip.addFile(name, file.buffer);
            projectFiles.push(name);
        }
    }

    if (!hasHtml) {
        throw new Error("Your project must contain index.html.");
    }

    if (totalFiles === 0) {
        throw new Error("No project files were found.");
    }

    return {
        buffer: zip.toBuffer(),
        files: projectFiles,
        totalFiles,
        totalSize
    };
}

// ======================================
// SEND BUILD TO GITHUB ACTIONS
// ======================================

async function dispatchBuild(buildId, config) {
    const url =
        `https://api.github.com/repos/${config.owner}/${config.repo}` +
        "/actions/workflows/build-apk.yml/dispatches";

    const response = await fetch(url, {
        method: "POST",
        headers: {
            "Accept": "application/vnd.github+json",
            "Authorization": `Bearer ${config.token}`,
            "X-GitHub-Api-Version": "2022-11-28",
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            ref: "main",
            inputs: {
                build_id: buildId
            }
        })
    });

    if (!response.ok) {
        const errorText = await response.text();

        console.error("GitHub dispatch error:", errorText);

        throw new Error(
            "GitHub could not start the APK build. Check token permissions and workflow configuration."
        );
    }
}

// ======================================
// PROJECT BUILD HANDLER
// ======================================

async function handleProjectBuild(req, res) {
    let jobFile = null;

    try {
        const appName = String(req.body.appName || "").trim();
        const packageName = String(req.body.packageName || "").trim();

        if (!appName || appName.length > 60) {
            return res.status(400).json({
                success: false,
                error: "Application name is required and must be under 60 characters."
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

        if (!files.length) {
            return res.status(400).json({
                success: false,
                error: "Please upload your project files."
            });
        }

        const config = getBuildConfiguration();
        const project = prepareProject(files);

        const buildId = crypto.randomUUID();

        const jobPath = path.join(
            JOB_DIR,
            `${buildId}.zip`
        );

        fs.writeFileSync(jobPath, project.buffer);
        jobFile = jobPath;

        await dispatchBuild(buildId, config);

        console.log("Build requested:", buildId);

        return res.json({
            success: true,
            status: "queued",
            buildId,
            appName,
            packageName,
            totalFiles: project.totalFiles,
            totalSize: project.totalSize,
            files: project.files,
            message: "Project uploaded successfully. APK build has been queued."
        });

    } catch (error) {
        console.error("Build request error:", error);

        if (jobFile && fs.existsSync(jobFile)) {
            fs.unlinkSync(jobFile);
        }

        return res.status(400).json({
            success: false,
            error: error.message || "Project build request failed."
        });
    }
}

// ======================================
// PROJECT ROUTES
// ======================================

app.post(
    "/api/project/inspect",
    upload.array("files", 30),
    handleProjectBuild
);

app.post(
    "/api/project/build",
    upload.array("files", 30),
    handleProjectBuild
);

// ======================================
// GITHUB PROJECT DOWNLOAD
// ======================================

app.get("/api/build/download/:buildId", (req, res) => {
    try {
        const secret = process.env.BUILD_DOWNLOAD_SECRET;
        const suppliedSecret = req.get("x-build-secret");

        if (
            !secret ||
            !suppliedSecret ||
            suppliedSecret !== secret
        ) {
            return res.status(401).json({
                success: false,
                error: "Unauthorized."
            });
        }

        const buildId = req.params.buildId;

        if (!/^[a-f0-9-]{36}$/i.test(buildId)) {
            return res.status(400).json({
                success: false,
                error: "Invalid build ID."
            });
        }

        const jobPath = path.join(
            JOB_DIR,
            `${buildId}.zip`
        );

        if (!fs.existsSync(jobPath)) {
            return res.status(404).json({
                success: false,
                error: "Project ZIP not found. The Render service may have restarted."
            });
        }

        res.setHeader("Content-Type", "application/zip");

        res.setHeader(
            "Content-Disposition",
            `attachment; filename="${buildId}.zip"`
        );

        const stream = fs.createReadStream(jobPath);

        stream.on("error", error => {
            console.error("Project download error:", error);

            if (!res.headersSent) {
                res.status(500).json({
                    success: false,
                    error: "Project download failed."
                });
            } else {
                res.destroy(error);
            }
        });

        stream.pipe(res);

    } catch (error) {
        console.error("Download route error:", error);

        res.status(500).json({
            success: false,
            error: "Project download failed."
        });
    }
});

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
