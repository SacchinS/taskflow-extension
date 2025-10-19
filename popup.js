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

  // ===== Class Setup =====
  const classSetupScreen = document.getElementById("classSetupScreen");
  const classListEl = document.getElementById("classList");
  const addClassBtn = document.getElementById("addClassBtn");
  const saveClassesBtn = document.getElementById("saveClassesBtn");

  // ===== Helper Functions =====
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
      if (classes.length > 0) classes.forEach(addClassItem);
      else addClassItem();
    });
  }

  addClassBtn.addEventListener("click", () => addClassItem());
  saveClassesBtn.addEventListener("click", async () => {
    const classes = Array.from(classListEl.querySelectorAll(".class-item"))
      .map(el => el.querySelector(".class-name").value.trim())
      .filter(Boolean);
    if (!classes.length) return alert("Please add at least one class.");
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
  // Hide the main capture UI elements
  subtitleText.style.display = "none";    // hides "Organize class assignments"
  captureBtn.style.display = "none";      // hides "Capture Assignment" button
  signoutBtn.style.display = "none";      // hides "Sign Out" button

  // Hide the preview/form initially
  screenshotPreviewContainer.style.display = "none";
  assignmentFormContainer.style.display = "none";

  chrome.runtime.sendMessage({ type: "capturePage" }, async (response) => {
    if (!response?.image) return alert("Failed to capture screenshot");
    screenshotPreview.src = response.image;

    const localJSON = { image: response.image, labels: ["Math 101","Psych 210","Chemistry 301"] };

    try {
      const serverResp = await fetch("https://process-image-server.onrender.com/process-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(localJSON)
      });
      if (!serverResp.ok) throw new Error(`Server returned ${serverResp.status}`);
      const json = await serverResp.json();
      console.log("Processed JSON:", json);

      const task = json.tasks?.[0];
      if (task) {
        const mapping = { name:"name", dueDate:"due_date", description:"description", labels:"label", links:null };
        Object.entries(mapping).forEach(([fieldId,jsonKey])=>{
          const el=document.getElementById(fieldId);
          if(!el) return;
          el.value = jsonKey ? task[jsonKey] : "";
        });

        // Show the screenshot & assignment form after processing
        assignmentFormContainer.style.display = "block";
        screenshotPreviewContainer.style.display = "block";
      }
    } catch(err) {
      console.error("❌ Failed to process screenshot:", err);
      alert(`❌ Failed to process screenshot: ${err.message}`);
    }
  });
});


  // ===== Submit assignment =====
  assignmentForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const assignmentData = [{
      assignmentName: document.getElementById("name").value,
      className: document.getElementById("labels").value,
      types: ["Assignment"],
      url: "",
      dueDate: document.getElementById("dueDate").value,
      description: document.getElementById("description").value
    }];
    chrome.runtime.sendMessage({ type: "sendAssignment", data: assignmentData }, (resp) => {
      if (resp.success) {
        alert("✅ Assignment sent successfully!");
        screenshotPreviewContainer.style.display = "none";
        assignmentFormContainer.style.display = "none";
        assignmentForm.reset();
      } else {
        console.error("❌ Failed to send assignment:", resp.error);
        alert(`❌ Failed to send assignment: ${resp.error}`);
      }
    });
  });

  // ===== Sign-in =====
  signinBtn.addEventListener("click", () => {
    chrome.runtime.sendMessage({ type: "login" }, (resp) => {
      if (resp.success) {
        chrome.storage.local.get("classes", (res) => {
          if (res.classes?.length) showCaptureScreen();
          else { showClassSetupScreen(); initClassSetup(); }
        });
      } else {
        console.error("Sign-in failed:", resp.error);
        alert("❌ Sign-in failed. Try again.");
      }
    });
  });

  // ===== On load =====
  chrome.storage.local.get("signedIn", (res) => {
    if (res.signedIn) {
      chrome.storage.local.get("classes", (res2) => {
        if (res2.classes?.length) showCaptureScreen();
        else { showClassSetupScreen(); initClassSetup(); }
      });
    } else showSigninScreen();
  });
});
