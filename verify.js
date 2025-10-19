document.getElementById("verifyForm").addEventListener("submit", (e) => {
  e.preventDefault();

  const assignment = {
    title: document.getElementById("title").value,
    dueDate: document.getElementById("dueDate").value,
    description: document.getElementById("description").value,
    labels: document.getElementById("labels").value
  };

  console.log("Assignment confirmed:", assignment);
  alert("✅ Assignment saved locally (mocked Jira sync).");
  window.close();
});
