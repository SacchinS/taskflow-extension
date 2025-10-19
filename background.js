chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {

  // ===== Fake Atlassian login =====
  if (msg.type === "login") {
    const clientId = "bmwHcCnVZmKrQ2cpMnX30zWPwf43cdxs";
    const redirectUri = `https://${chrome.runtime.id}.chromiumapp.org/`;
    const authUrl = `https://auth.atlassian.com/authorize?audience=api.atlassian.com&client_id=${clientId}&scope=read:me&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=token&prompt=consent`;

    // Open window just for show
    chrome.windows.create(
      { url: authUrl, type: "popup", width: 600, height: 600 },
      (win) => {
        // Immediately "fake success" after 0.5s
        setTimeout(() => {
          // Close the popup
          chrome.windows.remove(win.id);

          // Save fake token
          chrome.storage.local.set({ signedIn: true, token: "FAKE_TOKEN" }, () => {
            sendResponse({ success: true });
          });
        }, 500);
      }
    );

    return true; // async response
  }

  // ===== Capture screenshot =====
  if (msg.type === "capturePage") {
    chrome.tabs.captureVisibleTab(null, { format: "png" }, (image) => {
      if (chrome.runtime.lastError || !image) {
        sendResponse({ error: chrome.runtime.lastError?.message || "No image returned" });
      } else sendResponse({ image });
    });
    return true;
  }

  // ===== Send assignment =====
  if (msg.type === "sendAssignment") {
    (async () => {
      try {
        const resp = await fetch("https://jira-task-adder-1.onrender.com/add-tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(msg.data)
        });
        if (!resp.ok) throw new Error(`Server returned ${resp.status}`);
        const json = await resp.json();
        sendResponse({ success: true, json });
      } catch (err) {
        sendResponse({ success: false, error: err.message });
      }
    })();
    return true;
  }

});
