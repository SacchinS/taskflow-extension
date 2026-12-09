// Local Taskflow companion (companion/server.mjs), which reads screenshots with
// Claude using this machine's Claude Code login.
const OCR_URL = "http://127.0.0.1:47821/process-image";

document.addEventListener("DOMContentLoaded", () => {
  // ===== DOM Elements =====
  const $ = (id) => document.getElementById(id);

  const appHeader = $("appHeader");
  const signoutBtn = $("signoutBtn");

  const signinBtn = $("signinBtn");
  const captureBtn = $("captureBtn");
  const screenshotPreview = $("screenshotPreview");
  const openScreenshotBtn = $("openScreenshotBtn");
  const assignmentForm = $("assignmentForm");
  const submitBtn = $("submitBtn");
  const cancelReviewBtn = $("cancelReviewBtn");
  const classOptions = $("classOptions");

  const classListEl = $("classList");
  const addClassBtn = $("addClassBtn");
  const saveClassesBtn = $("saveClassesBtn");

  const views = {
    signin: $("signinScreen"),
    setup: $("classSetupScreen"),
    capture: $("captureScreen"),
    loading: $("loadingScreen"),
    review: $("reviewScreen"),
  };

  // ===== Icons =====
  const ICONS = {
    success: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
    error: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M12 7v6M12 17h.01"/></svg>',
    info: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M12 11v6M12 7h.01"/></svg>',
    remove: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  };

  // ===== Helper Functions =====
  function showView(name) {
    Object.entries(views).forEach(([key, el]) => { el.hidden = key !== name; });
    const signedIn = name !== "signin";
    appHeader.hidden = !signedIn;
    signoutBtn.hidden = !signedIn || name === "loading";
    window.scrollTo(0, 0);
  }

  const showSigninScreen = () => showView("signin");
  const showCaptureScreen = () => showView("capture");
  const showClassSetupScreen = () => showView("setup");

  let toastTimer;
  function toast(message, type = "info") {
    const el = $("toast");
    $("toastText").textContent = message;
    $("toastIcon").innerHTML = ICONS[type] || ICONS.info;
    el.className = `toast ${type} show`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), type === "error" ? 5000 : 3000);
  }

  function setBusy(btn, busy, label) {
    if (busy) {
      btn.dataset.label = btn.innerHTML;
      btn.innerHTML = `<span class="spinner"></span>${label}`;
      btn.disabled = true;
    } else {
      if (btn.dataset.label) btn.innerHTML = btn.dataset.label;
      btn.disabled = false;
    }
  }

  function addClassItem(data = {}) {
    const name = typeof data === "string" ? data : (data.name || "");
    const div = document.createElement("div");
    div.className = "class-item";
    div.innerHTML = `
      <input class="input class-name" placeholder="Class name, e.g. Math 101" />
      <button type="button" class="icon-btn danger remove" title="Remove" aria-label="Remove class">${ICONS.remove}</button>
    `;
    const input = div.querySelector(".class-name");
    input.value = name;
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); addClassItem().focus(); }
    });
    div.querySelector(".remove").addEventListener("click", () => {
      div.remove();
      if (!classListEl.children.length) addClassItem();
    });
    classListEl.appendChild(div);
    return input;
  }

  function initClassSetup() {
    classListEl.innerHTML = "";
    chrome.storage.local.get("classes", (res) => {
      const classes = res.classes || [];
      if (classes.length > 0) classes.forEach(addClassItem);
      else addClassItem();
    });
  }

  function loadClassOptions() {
    chrome.storage.local.get("classes", (res) => {
      classOptions.innerHTML = "";
      (res.classes || []).forEach((c) => {
        const opt = document.createElement("option");
        opt.value = typeof c === "string" ? c : c.name;
        classOptions.appendChild(opt);
      });
    });
  }

  addClassBtn.addEventListener("click", () => addClassItem().focus());
  saveClassesBtn.addEventListener("click", async () => {
    const classes = Array.from(classListEl.querySelectorAll(".class-item"))
      .map(el => el.querySelector(".class-name").value.trim())
      .filter(Boolean);
    if (!classes.length) return toast("Add at least one class to continue.", "error");
    await chrome.storage.local.set({ classes });
    showCaptureScreen();
    toast(`Saved ${classes.length} ${classes.length === 1 ? "class" : "classes"}.`, "success");
  });

  signoutBtn.addEventListener("click", () => {
    chrome.storage.local.remove(["signedIn", "token"], () => {
      assignmentForm.reset();
      showSigninScreen();
    });
  });

  // ===== Capture & Pre-fill Form =====
  captureBtn.addEventListener("click", () => {
    showView("loading");

    chrome.runtime.sendMessage({ type: "capturePage" }, async (response) => {
      if (!response?.image) {
        showCaptureScreen();
        return toast("Couldn't capture this page. Try again.", "error");
      }
      screenshotPreview.src = response.image;

      const { classes = [] } = await chrome.storage.local.get("classes");
      const labels = classes.map((c) => (typeof c === "string" ? c : c.name)).filter(Boolean);

      try {
        let serverResp;
        try {
          serverResp = await fetch(OCR_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ image: response.image, labels })
          });
        } catch {
          throw new Error("the Taskflow companion isn't running. Start it with `npm start` in the companion folder.");
        }
        const json = await serverResp.json().catch(() => ({}));
        if (!serverResp.ok) throw new Error(json.error || `Server returned ${serverResp.status}`);
        console.log("Processed JSON:", json);

        assignmentForm.reset();
        const task = json.tasks?.[0];
        if (task) {
          const mapping = { name:"name", dueDate:"due_date", description:"description", labels:"label", links:null };
          Object.entries(mapping).forEach(([fieldId,jsonKey])=>{
            const el = $(fieldId);
            if (!el) return;
            el.value = jsonKey ? (task[jsonKey] ?? "") : "";
          });
        }

        loadClassOptions();
        showView("review");
        if (!task) toast("No details found. Fill them in below.", "info");
      } catch(err) {
        console.error("Failed to process screenshot:", err);
        showCaptureScreen();
        toast(`Couldn't read the assignment: ${err.message}`, "error");
      }
    });
  });

  // Data URLs can't be opened from a link, but the tabs API can open them.
  openScreenshotBtn.addEventListener("click", () => {
    if (screenshotPreview.src) chrome.tabs.create({ url: screenshotPreview.src });
  });

  cancelReviewBtn.addEventListener("click", () => {
    assignmentForm.reset();
    showCaptureScreen();
  });

  // ===== Submit assignment =====
  assignmentForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const assignmentData = [{
      assignmentName: $("name").value,
      className: $("labels").value,
      types: ["Assignment"],
      url: "",
      dueDate: $("dueDate").value,
      description: $("description").value
    }];
    setBusy(submitBtn, true, "Adding…");
    chrome.runtime.sendMessage({ type: "sendAssignment", data: assignmentData }, (resp) => {
      setBusy(submitBtn, false);
      if (resp?.success) {
        assignmentForm.reset();
        showCaptureScreen();
        toast("Assignment added to Jira.", "success");
      } else {
        console.error("Failed to send assignment:", resp?.error);
        toast(`Couldn't add to Jira: ${resp?.error || "Unknown error"}`, "error");
      }
    });
  });

  // ===== Sign-in =====
  signinBtn.addEventListener("click", () => {
    setBusy(signinBtn, true, "Signing in…");
    chrome.runtime.sendMessage({ type: "login" }, (resp) => {
      setBusy(signinBtn, false);
      if (resp?.success) {
        chrome.storage.local.get("classes", (res) => {
          if (res.classes?.length) showCaptureScreen();
          else { showClassSetupScreen(); initClassSetup(); }
        });
      } else {
        console.error("Sign-in failed:", resp?.error);
        toast("Sign-in failed. Please try again.", "error");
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
