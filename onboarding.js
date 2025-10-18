document.addEventListener('DOMContentLoaded', () => {
  const step1 = document.getElementById('step-1');
  const step2 = document.getElementById('step-2');
  const step3 = document.getElementById('step-3');
  const startBtn = document.getElementById('startBtn');
  const addClassBtn = document.getElementById('addClassBtn');
  const nextStepBtn = document.getElementById('nextStepBtn');
  const prevStepBtn = document.getElementById('prevStepBtn');
  const finishBtn = document.getElementById('finishBtn');
  const classList = document.getElementById('classList');

  let classCounter = 0;

  function createClassItem() {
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

  // Step navigation
  startBtn.addEventListener('click', () => {
    step1.style.display = 'none';
    step2.style.display = 'block';
    if (classList.children.length === 0) createClassItem();
  });

  addClassBtn.addEventListener('click', () => {
    createClassItem();
  });

  nextStepBtn.addEventListener('click', () => {
    const classes = [];
    let valid = true;
    document.querySelectorAll('.class-item').forEach(item => {
      const name = item.querySelector('.class-name').value.trim();
      const code = item.querySelector('.class-code').value.trim();
      const type = item.querySelector('.class-type').value;
      if (!name) valid = false;
      classes.push({ name, code, type });
    });

    if (!valid) {
      alert('Please enter a name for all classes.');
      return;
    }

    // Save classes
    chrome.storage.local.set({ classes }, () => {
      console.log('Classes saved:', classes);
    });

    step2.style.display = 'none';
    step3.style.display = 'block';
  });

  prevStepBtn.addEventListener('click', () => {
    step2.style.display = 'none';
    step1.style.display = 'block';
  });

  finishBtn.addEventListener('click', () => {
    window.close(); // Close onboarding
  });
});
