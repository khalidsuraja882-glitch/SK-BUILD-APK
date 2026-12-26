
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
        showMessage("Enter app name and package name.");
        return;
    }

    if (!selectedFiles.length) {
        showMessage("Please select your HTML or ZIP project.");
        return;
    }

    const packageRegex =
        /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/;

    if (!packageRegex.test(pkg)) {
        showMessage("Enter a valid package name.");
        return;
    }

    const formData = new FormData();

    formData.append("appName", name);
    formData.append("packageName", pkg);

    selectedFiles.forEach(file => {
        formData.append("files", file, file.name);
    });

    isBuilding = true;
    setBuildButton(true);
    showMessage("Uploading project to SK BUILD APK...");

    try {
        const response = await fetch(
            `${API_BASE_URL}/api/project/build`,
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
            throw new Error("Invalid response from server.");
        }

        if (!response.ok || !result.success) {
            throw new Error(
                result.error ||
                result.message ||
                `Server error (${response.status})`
            );
        }

        if (!result.buildId) {
            throw new Error(
                "Server did not return a build ID."
            );
        }

        saveProject({
            name,
            packageName: pkg,
            buildId: result.buildId,
            status: result.status || "queued",
            date: new Date().toISOString()
        });

        showMessage(
            "APK build queued successfully! Build ID: " +
            result.buildId
        );

        selectedFiles = [];

        if (projectFile) {
            projectFile.value = "";
        }

    } catch (error) {
        console.error("SK BUILD APK Error:", error);

        showMessage("Build failed: " + error.message);

    } finally {
        isBuilding = false;
        setBuildButton(false);
    }
}

// ======================================
// MESSAGE
// ======================================

function showMessage(text) {
    if (message) {
        message.textContent = text;
    }
}

// ======================================
// BUILD BUTTON
// ======================================

function setBuildButton(disabled) {
    const button = document.querySelector(
        "#startBuildButton, #buildButton, [onclick='startBuild()']"
    );

    if (button) {
        button.disabled = disabled;
        button.style.opacity = disabled ? "0.6" : "1";
    }
}

// ======================================
// SAVE PROJECT
// ======================================

function saveProject(project) {
    try {
        const projects = JSON.parse(
            localStorage.getItem("skProjects") || "[]"
        );

        projects.push(project);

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
            buildCount.textContent = projects.filter(
                project => project.buildId
            ).length;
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
// SK BUILD APK READY
// ======================================
