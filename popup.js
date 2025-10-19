const captureBtn = document.getElementById("captureBtn");
const screenshotPreviewContainer = document.getElementById("screenshotPreviewContainer");
const screenshotPreview = document.getElementById("screenshotPreview");
const assignmentFormContainer = document.getElementById("assignmentFormContainer");
const assignmentForm = document.getElementById("assignmentForm");
const fileInput = document.getElementById("fileInput");
const fileList = document.getElementById("fileList");

// Capture screenshot
captureBtn.addEventListener("click", () => {
  chrome.runtime.sendMessage({ type: "capturePage" }, (response) => {
    if (!response || !response.image) return alert("Failed to capture screenshot");

    const imageData = response.image;
    screenshotPreview.src = imageData;
    screenshotPreviewContainer.style.display = "block";

    assignmentFormContainer.style.display = "block";

    // Pre-fill fields (mocked OCR)
    document.getElementById("name").value = "Read Chapter 5";
    document.getElementById("dueDate").value = "2025-10-24";
    document.getElementById("description").value = "Read chapter 5 and answer questions 1-6.";
    document.getElementById("links").value = "https://example.com/chapter5";
    document.getElementById("labels").value = "reading";
  });
});


// Convert file to base64
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// Handle form submission
assignmentForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const assignment = {
    name: document.getElementById("name").value,
    dueDate: document.getElementById("dueDate").value,
    description: document.getElementById("description").value,
    links: document.getElementById("links").value.split("\n").map(l => l.trim()).filter(Boolean),
    labels: document.getElementById("labels").value,
    screenshot: screenshotPreview.src
  };

  console.log("Assignment confirmed:", assignment);
  alert("✅ Assignment saved locally (mocked Jira sync).");

  // Reset form and preview
  screenshotPreviewContainer.style.display = "none";
  assignmentFormContainer.style.display = "none";
  assignmentForm.reset();
  fileList.innerHTML = "";
});
