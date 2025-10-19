// ======== Popup.js: Taskflow AI with Atlassian Auth + Capture UI ========

document.addEventListener("DOMContentLoaded", () => {
  // ===== DOM Elements =====
  const signinScreen = document.getElementById("signinScreen");
  const signinBtn = document.getElementById("signinBtn");
  const captureBtn = document.getElementById("captureBtn");
  const screenshotPreviewContainer = document.getElementById("screenshotPreviewContainer");
  const screenshotPreview = document.getElementById("screenshotPreview");
  const assignmentFormContainer = document.getElementById("assignmentFormContainer");
  const assignmentForm = document.getElementById("assignmentForm");
  const subtitleText = document.getElementById("subtitleText");
  const signoutBtn = document.getElementById("signoutBtn");

  // ===== Class Setup Elements =====
  const classSetupScreen = document.getElementById("classSetupScreen");
  const classListEl = document.getElementById("classList");
  const addClassBtn = document.getElementById("addClassBtn");
  const saveClassesBtn = document.getElementById("saveClassesBtn");

  // ===== Helper functions =====
  function showSigninScreen() {
    signinScreen.style.display = "flex";
    captureBtn.style.display = "none";
    signoutBtn.style.display = "none";
    subtitleText.style.display = "none";
    classSetupScreen.style.display = "none";
    screenshotPreviewContainer.style.display = "none";
    assignmentFormContainer.style.display = "none";
  }

  function showCaptureScreen() {
    signinScreen.style.display = "none";
    captureBtn.style.display = "block";
    signoutBtn.style.display = "block";
    subtitleText.style.display = "block";
    classSetupScreen.style.display = "none";
    screenshotPreviewContainer.style.display = "none";
    assignmentFormContainer.style.display = "none";
  }

  function showClassSetupScreen() {
    signinScreen.style.display = "none";
    captureBtn.style.display = "none";
    signoutBtn.style.display = "block";
    subtitleText.style.display = "none";
    classSetupScreen.style.display = "flex";
  }

  // ===== Class Setup Logic =====
  function addClassItem(data = {}) {
    const div = document.createElement("div");
    div.className = "class-item";
    div.style.display = "flex";
    div.style.gap = "8px";
    div.style.alignItems = "center";
    div.style.marginTop = "8px";

    div.innerHTML = `
      <input class="class-name" placeholder="Class name (e.g. Math 101)" value="${data.name || ""}" />
      <button class="remove">X</button>
    `;

    div.querySelector(".remove").addEventListener("click", () => div.remove());
    classListEl.appendChild(div);
  }

  function initClassSetup() {
    classListEl.innerHTML = "";
    chrome.storage.local.get("classes", (res) => {
      const classes = res.classes || [];
      if (classes.length > 0) {
        classes.forEach(addClassItem);
      } else {
        addClassItem();
      }
    });
  }

  addClassBtn.addEventListener("click", () => addClassItem());

  saveClassesBtn.addEventListener("click", async () => {
    const classes = Array.from(classListEl.querySelectorAll(".class-item"))
      .map(el => el.querySelector(".class-name").value.trim())
      .filter(c => c);

    if (classes.length === 0) return alert("Please add at least one class.");

    await chrome.storage.local.set({ classes });

    classSetupScreen.style.display = "none";
    showCaptureScreen();
  });

  signoutBtn.addEventListener("click", () => {
    chrome.storage.local.remove(["signedIn", "token"], () => {
      showSigninScreen();
      screenshotPreviewContainer.style.display = "none";
      assignmentFormContainer.style.display = "none";
      assignmentForm.reset();
    });
  });

  // ===== Capture & Pre-fill Form =====
  captureBtn.addEventListener("click", async () => {
    screenshotPreviewContainer.style.display = "none";
    assignmentFormContainer.style.display = "none";

    chrome.runtime.sendMessage({ type: "capturePage" }, async (response) => {
      if (!response || !response.image) return alert("Failed to capture screenshot");

      screenshotPreview.src = response.image;

      const labels = ["Math 101", "Psych 210", "Chemistry 301"];
      const localJSON = { image: response.image, labels };

      try {
        const serverResp = await fetch("https://process-image-server.onrender.com/process-image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(localJSON)
        });

        if (!serverResp.ok) throw new Error(`Server returned ${serverResp.status}`);
        const json = await serverResp.json();

        console.log("Processed JSON:", json);

        const task = json.tasks && json.tasks[0] ? json.tasks[0] : null;
        if (task) {
          const mapping = {
            name: "name",
            dueDate: "due_date",
            description: "description",
            labels: "label",
            links: null
          };

          Object.entries(mapping).forEach(([fieldId, jsonKey]) => {
            const el = document.getElementById(fieldId);
            if (!el) return;
            if (jsonKey && task[jsonKey] !== undefined) el.value = task[jsonKey];
            else if (fieldId === "links") el.value = "";
          });

          assignmentFormContainer.style.display = "block";
          screenshotPreviewContainer.style.display = "block";
        }
      } catch (err) {
        console.error("❌ Failed to process screenshot:", err);
        alert(`❌ Failed to process screenshot: ${err.message}`);
      }
    });
  });

  // ===== Form Submission to Jira endpoint =====
  assignmentForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const assignmentData = [
      {
        assignmentName: document.getElementById("name").value,
        className: document.getElementById("labels").value,
        types: "Assignment",
        url: "",
        dueDate: document.getElementById("dueDate").value,
        description: document.getElementById("description").value
      }
    ];

    try {
      const response = await fetch("https://jira-task-adder-1.onrender.com/add-tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(assignmentData)
      });

      if (!response.ok) throw new Error(`Server returned ${response.status}`);
      const result = await response.json();
      console.log("Server response:", result);
      alert("✅ Assignment sent successfully!");

      screenshotPreviewContainer.style.display = "none";
      assignmentFormContainer.style.display = "none";
      assignmentForm.reset();
    } catch (err) {
      console.error("❌ Failed to send assignment:", err);
      alert(`❌ Failed to send assignment: ${err.message}`);
    }
  });

  // ===== Sign-in logic =====
  signinBtn.addEventListener("click", async () => {
    chrome.runtime.sendMessage({ type: "login" }, (resp) => {
      if (resp.success) {
        chrome.storage.local.get("classes", (res) => {
          if (res.classes && res.classes.length > 0) showCaptureScreen();
          else {
            showClassSetupScreen();
            initClassSetup();
          }
        });
      } else {
        console.error("Sign-in failed:", resp.error);
        alert("❌ Sign-in failed. Try again.");
      }
    });
  });

  // ===== On load, check signed-in state =====
  chrome.storage.local.get("signedIn", (res) => {
    if (res.signedIn) {
      chrome.storage.local.get("classes", (res2) => {
        if (res2.classes && res2.classes.length > 0) showCaptureScreen();
        else {
          showClassSetupScreen();
          initClassSetup();
        }
      });
    } else showSigninScreen();
  });
});
