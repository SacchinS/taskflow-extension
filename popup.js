document.addEventListener("DOMContentLoaded", () => {
  const statusEl = document.getElementById("status");
  const previewContainer = document.getElementById("previewContainer");
  let captures = [];

  // Load stored captures
  chrome.storage.local.get(["captures"], (result) => {
    if (result.captures) captures = result.captures;
    updateUI();
  });

  document.getElementById("fullPageBtn").addEventListener("click", captureScreenshot);
  document.getElementById("finishBtn").addEventListener("click", finishSession);

  async function captureScreenshot() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab) throw new Error("No active tab");

      const dataUrl = await new Promise((resolve, reject) => {
        chrome.tabs.captureVisibleTab(tab.windowId, { format: "png" }, (data) => {
          if (chrome.runtime.lastError) reject(chrome.runtime.lastError);
          else resolve(data);
        });
      });

      captures.push({ tabTitle: tab.title, timestamp: Date.now(), imageData: dataUrl });
      chrome.storage.local.set({ captures });
      updateUI();
    } catch (err) {
      console.error(err);
      statusEl.innerText = "Error capturing screenshot.";
    }
  }

  function updateUI() {
    previewContainer.innerHTML = "";
    captures.forEach((cap, i) => {
      const img = document.createElement("img");
      img.src = cap.imageData;
      img.className = "thumbnail";
      img.title = `#${i + 1} - ${cap.tabTitle}`;
      previewContainer.appendChild(img);
    });
    statusEl.innerText =
      captures.length === 0 ? "Ready to capture." : `Captures taken: ${captures.length}`;
  }

  function finishSession() {
    if (captures.length === 0) {
      statusEl.innerText = "No screenshots to send.";
      return;
    }

    console.log("Sending captures to API (mock):", captures);
    statusEl.innerText = `Sent ${captures.length} screenshots (mock).`;

    captures = [];
    chrome.storage.local.set({ captures });
    setTimeout(updateUI, 1000);
  }
});
