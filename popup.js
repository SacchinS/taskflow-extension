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
    // Clear existing items to avoid duplicates
    classListEl.innerHTML = "";

    // Populate saved classes
    chrome.storage.local.get("classes", (res) => {
      const classes = res.classes || [];
      if (classes.length > 0) {
        classes.forEach(addClassItem);
      } else {
        addClassItem(); // at least one blank input
      }
    });
  }

  // ===== Event Listeners =====
  addClassBtn.addEventListener("click", () => addClassItem());

  // Save classes
  saveClassesBtn.addEventListener("click", async () => {
    const classes = Array.from(classListEl.querySelectorAll(".class-item"))
      .map(el => el.querySelector(".class-name").value.trim())
      .filter(c => c);

    if (classes.length === 0) {
      return alert("Please add at least one class.");
    }

    // Save to Chrome storage
    await chrome.storage.local.set({ classes });

    // ===== Download classes as a JS file =====
    const arrayContent = `const classes = [\n  ${classes.map(c => `"${c}"`).join(",\n  ")}\n];\n`;
    const blob = new Blob([arrayContent], { type: "text/javascript" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = "classes.js";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    // Show capture screen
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

  captureBtn.addEventListener("click", () => {
  chrome.runtime.sendMessage({ type: "capturePage" }, (response) => {
    if (!response || !response.image) return alert("Failed to capture screenshot");

    screenshotPreview.src = response.image;
    screenshotPreviewContainer.style.display = "block";
    assignmentFormContainer.style.display = "block";

    // Pre-fill fields (mocked OCR)
    document.getElementById("name").value = "Read Chapter 5";
    document.getElementById("dueDate").value = "2025-10-24";
    document.getElementById("description").value = "Read chapter 5 and answer questions 1-6.";
    document.getElementById("links").value = "https://example.com/chapter5";
    document.getElementById("labels").value = "reading";

    // --- AUTOMATIC JSON EXPORT ---
    const data = {
      image: response.image, // base64 PNG
      labels: [
        "Math 101",
        "Physics 202",
        "History 110",
        "Computer Science 301"
      ]
    };

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = "assignment_export.json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    console.log("Screenshot + classes JSON exported automatically");
  });
});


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

    screenshotPreviewContainer.style.display = "none";
    assignmentFormContainer.style.display = "none";
    assignmentForm.reset();
  });

  // ===== Sign-in logic =====
  signinBtn.addEventListener("click", async () => {
    try {
      const clientId = "bmwHcCnVZmKrQ2cpMnX30zWPwf43cdxs"; 
      const redirectUri = chrome.identity.getRedirectURL("atlassian_cb");
      const stateValue = Math.random().toString(36).substring(2, 15);
      const authUrl = `https://auth.atlassian.com/authorize?audience=api.atlassian.com&client_id=${clientId}&scope=read:me&redirect_uri=${encodeURIComponent(redirectUri)}&state=${stateValue}&response_type=code&prompt=consent`;

      const redirectResponse = await new Promise((resolve, reject) => {
        chrome.identity.launchWebAuthFlow(
          { url: authUrl, interactive: true },
          (responseUrl) => {
            if (chrome.runtime.lastError || !responseUrl) reject(chrome.runtime.lastError);
            else resolve(responseUrl);
          }
        );
      });

      // Sign-in succeeded
      chrome.storage.local.set({ signedIn: true }, () => {
        // Check if classes exist
        chrome.storage.local.get("classes", (res) => {
          if (res.classes && res.classes.length > 0) {
            showCaptureScreen();
          } else {
            showClassSetupScreen();
            initClassSetup();
          }
        });
      });
    } catch (err) {
      console.error("Sign-in failed:", err);
      alert("❌ Sign-in failed. Try again.");
    }
  });

  // ===== On load, check signed-in state =====
  chrome.storage.local.get("signedIn", (res) => {
    if (res.signedIn) {
      chrome.storage.local.get("classes", (res2) => {
        if (res2.classes && res2.classes.length > 0) {
          showCaptureScreen();
        } else {
          showClassSetupScreen();
          initClassSetup();
        }
      });
    } else {
      showSigninScreen();
    }
  });
});
