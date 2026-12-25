
// ======================================
// SK BUILD APK - FRONTEND SCRIPT
// ======================================

const API_BASE_URL = "https://sk-build-apk.onrender.com";

const projectFile = document.getElementById("projectFile");
const appName = document.getElementById("appName");
const packageName = document.getElementById("packageName");
const message = document.getElementById("message");

let selectedFiles = [];

// ======================================
// SELECT PROJECT FILES
// ======================================

if (projectFile) {
    projectFile.addEventListener("change", function () {
        selectedFiles = Array.from(this.files || []);

        message.textContent = selectedFiles.length
            ? selectedFiles.length + " file(s) selected."
            : "No project selected.";
    });
}

// ======================================
// START PROJECT INSPECTION
// ======================================

async function startBuild() {
    const name = appName?.value.trim() || "";
    const pkg = packageName?.value.trim() || "";

    if (!name || !pkg) {
        message.textContent =
            "Enter app name and package name.";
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

    message.textContent =
        "Connecting to SK BUILD APK server...";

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

        if (!response.ok) {
            throw new Error(
                result.error ||
                result.message ||
                `Server error (${response.status})`
            );
        }

        const totalFiles =
            result.totalFiles ??
            result.files?.length ??
            selectedFiles.length;

        message.textContent =
            "Project verified successfully! Files: " +
            totalFiles +
            ". APK engine integration is the next step.";

        saveProject(name, pkg);

    } catch (error) {
        console.error("SK BUILD APK Error:", error);

        message.textContent =
            "Connection failed: " + error.message;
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
            buildCount.textContent = "0";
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
