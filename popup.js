document.addEventListener("DOMContentLoaded", () => {
  const signinScreen = document.getElementById("signinScreen");
  const signinBtn = document.getElementById("signinBtn");

  const captureScreen = document.getElementById("captureScreen");
  const captureBtn = document.getElementById("captureBtn");
  const previewHeader = document.getElementById("previewHeader");
  const screenshotPreviewContainer = document.getElementById("screenshotPreviewContainer");
  const screenshotPreview = document.getElementById("screenshotPreview");
  const assignmentFormContainer = document.getElementById("assignmentFormContainer");
  const subtitleText = document.getElementById("subtitleText");
  const signoutBtn = document.getElementById("signoutBtn");

  const CLIENT_ID = "bmwHcCnVZmKrQ2cpMnX30zWPwf43cdxs"; // replace with your Atlassian app client ID
  const REDIRECT_URI = chrome.identity.getRedirectURL("atlassian_cb");
  const SCOPES = "read:me";

  // ===== Helper functions =====
  function showCaptureScreen() {
    signinScreen.style.display = "none";
    captureScreen.style.display = "flex";
  }

  function showSigninScreen() {
    signinScreen.style.display = "flex";
    captureScreen.style.display = "none";
  }

  // ===== Check signed-in state =====
  chrome.storage.local.get("signedIn", (res) => {
    if (res.signedIn) {
      showCaptureScreen();
    } else {
      showSigninScreen();
    }
  });

  // ===== Atlassian OAuth Sign-in =====
  signinBtn.addEventListener("click", () => {
    const authUrl = `https://auth.atlassian.com/authorize?audience=api.atlassian.com&client_id=${CLIENT_ID}&scope=${encodeURIComponent(SCOPES)}&redirect_uri=${encodeURIComponent(REDIRECT_URI)}&response_type=code&prompt=consent`;

    chrome.identity.launchWebAuthFlow(
      { url: authUrl, interactive: true },
      (redirectUrl) => {
        if (chrome.runtime.lastError || !redirectUrl) {
          alert("❌ Sign-in failed. Try again.");
          return;
        }

        // Extract the authorization code from redirect URL
        const urlParams = new URL(redirectUrl).searchParams;
        const code = urlParams.get("code");

        if (!code) {
          alert("❌ Sign-in failed. No code returned.");
          return;
        }

        // Store signed-in state (for now we just store it; real token exchange requires server or backend)
        chrome.storage.local.set({ signedIn: true }, () => {
          showCaptureScreen();
        });
      }
    );
  });

  // ===== Capture Assignment button =====
  captureBtn.addEventListener("click", () => {
    chrome.runtime.sendMessage({ type: "capturePage" }, (response) => {
      const imageData = response.image;

      // Show preview header, screenshot, and form
      previewHeader.style.display = "flex";
      screenshotPreviewContainer.style.display = "block";
      assignmentFormContainer.style.display = "block";
      screenshotPreview.src = imageData;

      // Hide subtitle & capture button
      subtitleText.style.display = "none";
      captureBtn.style.display = "none";

      // Prefill fields (mock OCR)
      document.getElementById("name").value = "Read Chapter 5";
      document.getElementById("dueDate").value = "2025-10-24";
      document.getElementById("description").value = "Read chapter 5 and answer questions 1-6.";
      document.getElementById("links").value = "https://example.com/chapter5";
      document.getElementById("labels").value = "reading";
    });
  });

  // ===== Sign-out button =====
  signoutBtn.addEventListener("click", () => {
    chrome.storage.local.set({ signedIn: false }, () => {
      showSigninScreen();

      // Reset capture screen UI
      subtitleText.style.display = "block";
      captureBtn.style.display = "block";
      previewHeader.style.display = "none";
      screenshotPreviewContainer.style.display = "none";
      assignmentFormContainer.style.display = "none";
    });
  });

  // ===== Assignment Form Submission =====
  document.getElementById("assignmentForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const assignment = {
      name: document.getElementById("name").value,
      dueDate: document.getElementById("dueDate").value,
      description: document.getElementById("description").value,
      links: document.getElementById("links").value,
      labels: document.getElementById("labels").value
    };
    console.log("Assignment confirmed:", assignment);
    alert("✅ Assignment saved locally (mocked Jira sync).");
    window.close();
  });
});
