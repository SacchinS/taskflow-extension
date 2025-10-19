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
    <input class="class-name" placeholder="Class name (e.g. Physics 101)" value="${(data && data.name) || ""}" />
    <input class="class-code" placeholder="Code (optional)" value="${(data && data.code) || ""}" />
    <select class="class-type">
      <option ${data && data.type==="Lecture"?"selected":""}>Lecture</option>
      <option ${data && data.type==="Lab"?"selected":""}>Lab</option>
      <option ${data && data.type==="Seminar"?"selected":""}>Seminar</option>
    </select>
    <button class="remove">X</button>
  `;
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
