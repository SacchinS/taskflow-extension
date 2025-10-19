// ======== Popup.js: Taskflow AI with Atlassian Auth + Capture UI ========

document.addEventListener("DOMContentLoaded", () => {
  const signinScreen = document.getElementById("signinScreen");
  const signinBtn = document.getElementById("signinBtn");

  const captureBtn = document.getElementById("captureBtn");
  const previewHeader = document.getElementById("previewHeader");
  const screenshotPreviewContainer = document.getElementById("screenshotPreviewContainer");
  const screenshotPreview = document.getElementById("screenshotPreview");
  const assignmentFormContainer = document.getElementById("assignmentFormContainer");
  const assignmentForm = document.getElementById("assignmentForm");
  const subtitleText = document.getElementById("subtitleText");

  // ===== Helper functions =====
  function showCaptureScreen() {
    signinScreen.style.display = "none";
    captureBtn.style.display = "block";
    signoutBtn.style.display = "block"; // show sign-out
    subtitleText.style.display = "block";
    screenshotPreviewContainer.style.display = "none";
    assignmentFormContainer.style.display = "none";
  }

  function showSigninScreen() {
    signinScreen.style.display = "flex";
    captureBtn.style.display = "none";
    signoutBtn.style.display = "none"; // hide sign-out
    subtitleText.style.display = "none";
    screenshotPreviewContainer.style.display = "none";
    assignmentFormContainer.style.display = "none";
  }

  // ===== Check signed-in state on load =====
  chrome.storage.local.get("signedIn", (res) => {
    if (res.signedIn) {
      showCaptureScreen();
    } else {
      showSigninScreen();
    }
  });

  // ===== Real Atlassian Sign-in button =====
  signinBtn.addEventListener("click", async () => {
    try {
      const clientId = "bmwHcCnVZmKrQ2cpMnX30zWPwf43cdxs"; // replace with your Atlassian app client ID
      const redirectUri = chrome.identity.getRedirectURL("atlassian_cb");
      const stateValue = Math.random().toString(36).substring(2, 15); // random state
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

      // If we got here, sign-in succeeded
      chrome.storage.local.set({ signedIn: true }, () => {
        showCaptureScreen();
      });
    } catch (err) {
      console.error("Sign-in failed:", err);
      alert("❌ Sign-in failed. Try again.");
    }
  });

  const signoutBtn = document.getElementById("signoutBtn");

  signoutBtn.addEventListener("click", () => {
    // Clear token & signed-in state
    chrome.storage.local.remove(["signedIn", "token"], () => {
      // Update UI
      showSigninScreen(); // make sure you have a function that toggles UI back to sign-in
      // Reset any capture screen elements if needed
      screenshotPreviewContainer.style.display = "none";
      assignmentFormContainer.style.display = "none";
      assignmentForm.reset();
    });
  });


  // ===== Capture Assignment button =====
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

  // ===== Assignment Form Submission =====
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
  });
});
