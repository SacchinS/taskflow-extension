chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "login") {
    const clientId = "<YOUR_CLIENT_ID>";
    const redirectUri = `https://${chrome.runtime.id}.chromiumapp.org/`;
    const authUrl = `https://auth.atlassian.com/authorize?audience=api.atlassian.com&client_id=${clientId}&scope=read:me&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=token&prompt=consent`;

    chrome.identity.launchWebAuthFlow(
      { url: authUrl, interactive: true },
      (redirectUrl) => {
        if (chrome.runtime.lastError || !redirectUrl) {
          sendResponse({ success: false });
          return;
        }

        // Extract access_token from URL
        const m = redirectUrl.match(/access_token=([^&]+)/);
        if (m && m[1]) {
          const token = m[1];
          chrome.storage.local.set({ signedIn: true, token }, () => {
            sendResponse({ success: true });
          });
        } else {
          sendResponse({ success: false });
        }
      }
    );

    return true; // Keep the message channel open for async response
  }
});
