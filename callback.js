// callback.js
const params = new URLSearchParams(window.location.search);
const code = params.get("code");

if (code) {
  // Store the code in chrome.storage to use in popup.js
  chrome.storage.local.set({ atlAuthCode: code }, () => {
    // Close the tab once stored
    window.close();
  });
} else {
  console.error("No code received in callback");
}
