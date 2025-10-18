document.addEventListener('DOMContentLoaded', async () => {
  const statusEl = document.getElementById('status');
  const previewContainer = document.getElementById('previewContainer');
  const onboardingContainer = document.getElementById('onboardingContainer');
  let captures = [];

  // Load saved captures
  chrome.storage.local.get(['captures'], (result) => {
    if (result.captures) captures = result.captures;
    updateUI();
  });

  // Check if classes exist
  chrome.storage.local.get(['classes'], (res) => {
    if (!res.classes || res.classes.length === 0) {
      initOnboarding();
    }
  });

  document.getElementById('fullPageBtn').addEventListener('click', captureFullPage);
  document.getElementById('finishBtn').addEventListener('click', finishSession);

  // --- Onboarding ---
  function initOnboarding() {
    const steps = [
      {
        title: "Welcome to TaskFlow AI",
        content: "We'll help you organize assignments, projects, and events into subtasks.",
        buttons: [{ text: "Next", action: "next" }]
      },
      {
        title: "Add Your Classes",
        content: "",
        buttons: [{ text: "Back", action: "prev" }, { text: "Next", action: "next" }]
      },
      {
        title: "You're Ready!",
        content: "TaskFlow will now help you manage your tasks efficiently.",
        buttons: [{ text: "Finish", action: "finish" }]
      }
    ];

    let currentStep = 0;
    let classCounter = 0;

    function renderStep() {
      onboardingContainer.innerHTML = `
        <div class="onboarding-card">
          <h3>${steps[currentStep].title}</h3>
          <p>${steps[currentStep].content}</p>
          <div id="classListContainer"></div>
          <div class="onboarding-actions">
            ${steps[currentStep].buttons.map(b => `<button data-action="${b.action}">${b.text}</button>`).join('')}
          </div>
          <div class="progress-dots">
            ${steps.map((_, i) => `<div class="dot ${i === currentStep ? 'active' : ''}"></div>`).join('')}
          </div>
        </div>
      `;

      const card = onboardingContainer.querySelector('.onboarding-card');

      // Step 2: Add class form dynamically
      if (currentStep === 1) {
        const classListContainer = document.getElementById('classListContainer');
        const addClassBtn = document.createElement('button');
        addClassBtn.textContent = "Add Class";
        addClassBtn.style.marginBottom = "10px";
        addClassBtn.style.background = "#0c66e4";
        addClassBtn.style.color = "white";
        addClassBtn.style.border = "none";
        addClassBtn.style.padding = "6px 12px";
        addClassBtn.style.borderRadius = "8px";
        addClassBtn.style.cursor = "pointer";

        classListContainer.appendChild(addClassBtn);

        const classList = document.createElement('div');
        classListContainer.appendChild(classList);

        function addClassItem() {
          classCounter++;
          const div = document.createElement('div');
          div.className = 'class-item';
          div.dataset.id = classCounter;
          div.innerHTML = `
            <input type="text" placeholder="Class Name" class="class-name" required>
            <input type="text" placeholder="Class Code (optional)" class="class-code">
            <select class="class-type">
              <option value="Lecture">Lecture</option>
              <option value="Lab">Lab</option>
              <option value="Seminar">Seminar</option>
            </select>
            <button class="remove-class">X</button>
          `;
          classList.appendChild(div);

          div.querySelector('.remove-class').addEventListener('click', () => {
            div.remove();
          });
        }

        addClassBtn.addEventListener('click', addClassItem);
        addClassItem(); // start with one
      }

      // Button actions
      card.querySelectorAll('button[data-action]').forEach(btn => {
        btn.addEventListener('click', () => {
          const action = btn.dataset.action;

          if (action === "next") {
            if (currentStep === 1) {
              // Save classes
              const classes = [];
              let valid = true;
              classList.querySelectorAll('.class-item').forEach(item => {
                const name = item.querySelector('.class-name').value.trim();
                const code = item.querySelector('.class-code').value.trim();
                const type = item.querySelector('.class-type').value;
                if (!name) valid = false;
                classes.push({ name, code, type });
              });
              if (!valid) { alert("Please enter a name for all classes."); return; }
              chrome.storage.local.set({ classes });
            }
            if (currentStep < steps.length - 1) currentStep++;
          } else if (action === "prev") {
            if (currentStep > 0) currentStep--;
          } else if (action === "finish") {
            onboardingContainer.innerHTML = '';
            return;
          }
          renderStep();
        });
      });
    }

    renderStep();
  }

  // --- Full-page capture ---
  function captureFullPage() {
    chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
      if (!tab) {
        statusEl.innerText = 'No active tab.';
        return;
      }

      chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' }, (dataUrl) => {
        if (!dataUrl) {
          statusEl.innerText = 'Error capturing screenshot.';
          return;
        }

        const timestamp = Date.now();
        const capture = {
          tabTitle: tab.title,
          timestamp,
          type: 'full',
          imageData: dataUrl
        };

        captures.push(capture);
        chrome.storage.local.set({ captures });
        updateUI();

        const filename = `TaskFlow_${tab.title.replace(/[^a-z0-9]/gi, '_')}_${timestamp}.png`;
        chrome.downloads.download({ url: dataUrl, filename });
      });
    });
  }

  function updateUI() {
    previewContainer.innerHTML = '';
    captures.forEach((cap, index) => {
      const img = document.createElement('img');
      img.src = cap.imageData;
      img.className = 'thumbnail';
      img.title = `#${index + 1} - ${cap.tabTitle}`;
      previewContainer.appendChild(img);
    });
    statusEl.innerText = captures.length ? `Captures: ${captures.length}` : 'Ready to capture.';
  }

  function finishSession() {
    captures = [];
    chrome.storage.local.set({ captures });
    updateUI();
    statusEl.innerText = 'Session finished.';
  }
});
