
const projectFile = document.getElementById("projectFile");
const appName = document.getElementById("appName");
const packageName = document.getElementById("packageName");
const message = document.getElementById("message");

let selectedFiles = [];

projectFile.addEventListener("change", function () {
    selectedFiles = Array.from(this.files);

    message.textContent = selectedFiles.length
        ? selectedFiles.length + " file(s) selected."
        : "No project selected.";
});

async function startBuild() {
    const name = appName.value.trim();
    const pkg = packageName.value.trim();

    if (!name || !pkg) {
        message.textContent = "Enter app name and package name.";
        return;
    }

    if (!selectedFiles.length) {
        message.textContent = "Please select your HTML or ZIP project.";
        return;
    }

    const formData = new FormData();

    formData.append("appName", name);
    formData.append("packageName", pkg);

    selectedFiles.forEach(file => {
        formData.append("files", file);
    });

    message.textContent = "Connecting to SK BUILD APK server...";

    try {
        const response = await fetch("/api/project/inspect", {
            method: "POST",
            body: formData
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Server error.");
        }

        message.textContent =
            "Project verified successfully! Files: " +
            result.totalFiles +
            ". APK engine integration is the next step.";

        saveProject(name, pkg);

    } catch (error) {
        message.textContent =
            "Connection failed: " + error.message;
    }
}

function saveProject(name, pkg) {
    const projects = JSON.parse(
        localStorage.getItem("skProjects") || "[]"
    );

    projects.push({
        name,
        packageName: pkg,
        date: new Date().toLocaleString()
    });

    localStorage.setItem("skProjects", JSON.stringify(projects));
    updateDashboard();
}

function updateDashboard() {
    const projects = JSON.parse(
        localStorage.getItem("skProjects") || "[]"
    );

    document.getElementById("projectCount").textContent =
        projects.length;

    document.getElementById("buildCount").textContent = "0";
}

updateDashboard();
