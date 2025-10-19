// ======== background.js ========

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  // ===== Atlassian login (implicit flow) =====
  if (msg.type === "login") {
    const clientId = "bmwHcCnVZmKrQ2cpMnX30zWPwf43cds";
    const redirectUri = `https://${chrome.runtime.id}.chromiumapp.org/_cb`;

    const authUrl = `https://auth.atlassian.com/authorize?audience=api.atlassian.com&client_id=${clientId}&scope=read:me&redirect_uri=${encodeURIComponent(
      redirectUri
    )}&response_type=token&prompt=consent`;

    chrome.identity.launchWebAuthFlow({ url: authUrl, interactive: true }, (redirectUrl) => {
      if (chrome.runtime.lastError) {
        console.error("Auth failed:", chrome.runtime.lastError);
        sendResponse({ success: false });
        return;
      }

      if (!redirectUrl) {
        console.error("Auth failed: redirectUrl is undefined");
        sendResponse({ success: false });
        return;
      }

      console.log("Redirect URL:", redirectUrl);

      // Extract access_token from fragment (#) or query (?)
      const tokenMatch = redirectUrl.match(/[#&]access_token=([^&]+)/);
      if (tokenMatch && tokenMatch[1]) {
        const token = tokenMatch[1];
        chrome.storage.local.set({ signedIn: true, token }, () => {
          console.log("✅ Atlassian sign-in success!");
          sendResponse({ success: true });
        });
        return;
      }

      // Fallback: check if code returned instead (authorization code flow)
      const codeMatch = redirectUrl.match(/[?&]code=([^&]+)/);
      if (codeMatch && codeMatch[1]) {
        console.warn("Received code instead of token:", codeMatch[1]);
        sendResponse({ success: false, error: "Received code, not token" });
        return;
      }

      console.error("No access_token found in redirect URL");
      sendResponse({ success: false });
    });

    return true; // keep async response open
  }

  // ===== Capture screenshot =====
  if (msg.type === "capturePage") {
    chrome.tabs.captureVisibleTab(null, { format: "png" }, (image) => {
      if (chrome.runtime.lastError || !image) {
        sendResponse({ error: chrome.runtime.lastError?.message || "No image returned" });
      } else {
        sendResponse({ image });
      }
    });
    return true;
  }

  // ===== Send assignment to Jira endpoint =====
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
        console.log("✅ Assignment successfully sent:", json);
        sendResponse({ success: true, json });
      } catch (err) {
        console.error("❌ Failed to send assignment:", err);
        sendResponse({ success: false, error: err.message });
      }
    })();

    return true; // keep async response open
  }
});
