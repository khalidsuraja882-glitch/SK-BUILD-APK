
// ======================================
// SK BUILD APK - FRONTEND SCRIPT
// ======================================

const API_BASE_URL = "https://sk-build-apk.onrender.com";

const projectFile = document.getElementById("projectFile");
const appName = document.getElementById("appName");
const packageName = document.getElementById("packageName");
const message = document.getElementById("message");

let selectedFiles = [];
let isBuilding = false;

// ======================================
// SELECT PROJECT FILES
// ======================================

if (projectFile) {
    projectFile.addEventListener("change", function () {
        selectedFiles = Array.from(this.files || []);

        if (message) {
            message.textContent = selectedFiles.length
                ? selectedFiles.length + " file(s) selected."
                : "No project selected.";
        }
    });
}

// ======================================
// START APK BUILD
// ======================================

async function startBuild() {
    if (isBuilding) return;

    const name = appName?.value.trim() || "";
    const pkg = packageName?.value.trim() || "";

    if (!name || !pkg) {
        message.textContent =
            "Enter app name and package name.";
        return;
    }

    const packageRegex =
        /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/;

    if (!packageRegex.test(pkg)) {
        message.textContent =
            "Invalid package name. Example: com.sk.myapp";
        return;
    }

    if (!selectedFiles.length) {
        message.textContent =
            "Please select your HTML or ZIP project.";
        return;
    }

    const formData = new FormData();

    formData.append("appName", name);
    formData.append("packageName", pkg);

    selectedFiles.forEach(file => {
        formData.append("files", file, file.name);
    });

    isBuilding = true;

    const buildButton =
        document.getElementById("startBuildBtn") ||
        document.querySelector('[onclick="startBuild()"]');

    if (buildButton) {
        buildButton.disabled = true;
    }

    message.textContent =
        "Uploading project and starting APK build...";

    try {
        const response = await fetch(
            `${API_BASE_URL}/api/project/inspect`,
            {
                method: "POST",
                body: formData
            }
        );

        const responseText = await response.text();

        let result;

        try {
            result = JSON.parse(responseText);
        } catch {
            throw new Error(
                "Server returned an invalid response."
            );
        }

        if (!response.ok || result.success === false) {
            throw new Error(
                result.error ||
                result.message ||
                `Server error (${response.status})`
            );
        }

        saveProject(name, pkg);

        const buildId = result.buildId || "";

        message.textContent =
            "APK build successfully queued! " +
            "Files: " + (result.totalFiles || selectedFiles.length) +
            (buildId ? " | Build ID: " + buildId : "");

    } catch (error) {
        console.error("SK BUILD APK Error:", error);

        message.textContent =
            "Build failed: " + error.message;

    } finally {
        isBuilding = false;

        if (buildButton) {
            buildButton.disabled = false;
        }
    }
}

// ======================================
// SAVE PROJECT
// ======================================

function saveProject(name, pkg) {
    try {
        const projects = JSON.parse(
            localStorage.getItem("skProjects") || "[]"
        );

        projects.push({
            name: name,
            packageName: pkg,
            date: new Date().toLocaleString()
        });

        localStorage.setItem(
            "skProjects",
            JSON.stringify(projects)
        );

        updateDashboard();

    } catch (error) {
        console.error("Project saving error:", error);
    }
}

// ======================================
// UPDATE DASHBOARD
// ======================================

function updateDashboard() {
    try {
        const projects = JSON.parse(
            localStorage.getItem("skProjects") || "[]"
        );

        const projectCount =
            document.getElementById("projectCount");

        const buildCount =
            document.getElementById("buildCount");

        if (projectCount) {
            projectCount.textContent = projects.length;
        }

        if (buildCount) {
            buildCount.textContent =
                localStorage.getItem("skBuildCount") || "0";
        }

    } catch (error) {
        console.error("Dashboard update error:", error);
    }
}

// ======================================
// INITIALIZE
// ======================================

updateDashboard();

// ======================================
// SK BUILD APK SCRIPT READY
// ======================================
