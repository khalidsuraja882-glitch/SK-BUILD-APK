const projectFile = document.getElementById("projectFile");
const appName = document.getElementById("appName");
const packageName = document.getElementById("packageName");
const message = document.getElementById("message");

let selectedFiles = [];

projectFile.addEventListener("change", function () {
    selectedFiles = Array.from(this.files);

    if (selectedFiles.length === 0) {
        message.textContent = "No project selected.";
        return;
    }

    const hasZip = selectedFiles.some(file =>
        file.name.toLowerCase().endsWith(".zip")
    );

    const hasHtml = selectedFiles.some(file =>
        /\.(html|htm)$/i.test(file.name)
    );

    if (!hasZip && !hasHtml) {
        message.textContent =
            "Please select an HTML file or ZIP project.";
        selectedFiles = [];
        this.value = "";
        return;
    }

    message.textContent =
        selectedFiles.length + " file(s) selected successfully.";
});

function startBuild() {
    const name = appName.value.trim();
    const pkg = packageName.value.trim();

    if (!name) {
        message.textContent = "Please enter your app name.";
        appName.focus();
        return;
    }

    if (!/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/.test(pkg)) {
        message.textContent =
            "Please enter a valid package name, e.g. com.sk.myapp";
        packageName.focus();
        return;
    }

    if (selectedFiles.length === 0) {
        message.textContent =
            "Please upload your HTML or ZIP project first.";
        projectFile.click();
        return;
    }

    const hasZip = selectedFiles.some(file =>
        file.name.toLowerCase().endsWith(".zip")
    );

    const hasHtml = selectedFiles.some(file =>
        /\.(html|htm)$/i.test(file.name)
    );

    if (!hasZip && !hasHtml) {
        message.textContent =
            "Your project must contain an HTML file or ZIP.";
        return;
    }

    message.textContent =
        "Project information validated successfully! APK build engine is not connected yet.";

    saveProject(name, pkg);
}

function saveProject(name, pkg) {
    let projects = JSON.parse(
        localStorage.getItem("skProjects") || "[]"
    );

    projects.push({
        name: name,
        packageName: pkg,
        date: new Date().toLocaleString()
    });

    localStorage.setItem("skProjects", JSON.stringify(projects));

    updateDashboard();

    message.textContent =
        "Project details saved successfully. Ready for backend integration.";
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
