chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "capturePage") {
    chrome.tabs.captureVisibleTab(null, { format: "png" }, (image) => {
      sendResponse({ image });
    });
    return true; // async response
  }
});
