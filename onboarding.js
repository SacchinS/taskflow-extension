// onboarding.js
const classListEl = document.getElementById("classList");
const addClassBtn = document.getElementById("addClass");
const saveClassesBtn = document.getElementById("saveClasses");

(async function init() {
  const res = await chrome.storage.local.get("classes");
  const classes = res.classes || [];
  classes.forEach(addClassItem);
  if (classes.length === 0) addClassItem();
})();

addClassBtn.addEventListener("click", ()=>addClassItem());

function addClassItem(data){
  const div = document.createElement("div");
  div.className = "class-item";
  div.innerHTML = `
    <input class="input class-name" placeholder="Class name, e.g. Physics 101" />
    <input class="input class-code" placeholder="Code" />
    <select class="select class-type">
      <option>Lecture</option>
      <option>Lab</option>
      <option>Seminar</option>
    </select>
    <button type="button" class="icon-btn danger remove" title="Remove" aria-label="Remove class">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
    </button>
  `;
  const name = typeof data === "string" ? data : (data && data.name) || "";
  div.querySelector(".class-name").value = name;
  div.querySelector(".class-code").value = (data && data.code) || "";
  if (data && data.type) div.querySelector(".class-type").value = data.type;
  classListEl.appendChild(div);
  div.querySelector(".remove").addEventListener("click", ()=>div.remove());
}

saveClassesBtn.addEventListener("click", async () => {
  const classes = Array.from(document.querySelectorAll(".class-item")).map(el=>{
    return {
      name: el.querySelector(".class-name").value.trim(),
      code: el.querySelector(".class-code").value.trim(),
      type: el.querySelector(".class-type").value
    };
  }).filter(c=>c.name);
  await chrome.storage.local.set({ classes });
  // notify popup to refresh
  chrome.storage.local.set({ classesSavedAt: Date.now() });
  alert("Saved " + classes.length + " class(es).");
  window.close();
});
