const byId = (id) => document.getElementById(id);
const taskList = byId("task-list");
const taskTemplate = byId("task-template");
const dialog = byId("task-dialog");
const form = byId("task-form");
const saveButton = byId("save-task");
const deleteButton = byId("delete-task");
const shortDate = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
const longDate = new Intl.DateTimeFormat(undefined, {
  weekday: "long", month: "long", day: "numeric",
});
const views = { all: "All tasks", today: "Today", upcoming: "Upcoming", completed: "Completed" };
const pendingTasks = new Set();
let tasks = [];
let view = "all";
let editingId = null;
let loaded = false;

function localDate(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

async function request(path = "", options = {}) {
  const response = await fetch(`/api/tasks${path}`, {
    ...options,
    headers: options.body ? { "Content-Type": "application/json" } : {},
  });
  if (response.status === 204) return;
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "The request failed.");
  return data;
}

function showNotice(error, canRetry = false) {
  byId("notice-text").textContent = error.message;
  byId("notice").hidden = false;
  byId("retry").hidden = !canRetry;
}

async function loadTasks() {
  byId("notice").hidden = true;
  taskList.setAttribute("aria-busy", "true");
  try {
    tasks = await request();
    loaded = true;
    byId("add-task").disabled = false;
    render();
  } catch (error) {
    showNotice(error, true);
    taskList.replaceChildren();
  } finally {
    taskList.setAttribute("aria-busy", "false");
  }
}

function render() {
  const now = new Date();
  const today = localDate(now);
  const completed = tasks.filter((task) => task.completed).length;
  const percent = tasks.length ? Math.round(completed / tasks.length * 100) : 0;
  byId("current-date").textContent = longDate.format(now);
  byId("all-count").textContent = tasks.length;
  byId("progress").max = tasks.length || 1;
  byId("progress").value = completed;
  byId("progress-label").textContent = `${percent}%`;
  byId("progress-count").textContent = `${completed} of ${tasks.length} tasks complete`;

  const groups = [
    { title: "Overdue", tasks: [] },
    { title: "Today", tasks: [] },
    { title: "Upcoming", tasks: [] },
    { title: "No due date", tasks: [] },
    { title: "Completed", tasks: [] },
  ];
  for (const task of [...tasks].sort((a, b) => (a.due_date || "").localeCompare(b.due_date || ""))) {
    if (view === "today" && task.due_date !== today) continue;
    if (view === "upcoming" && (task.completed || !task.due_date || task.due_date <= today)) continue;
    if (view === "completed" && !task.completed) continue;
    let group = 3;
    if (task.completed && view !== "today") group = 4;
    else if (task.due_date === today) group = 1;
    else if (task.due_date) group = task.due_date < today ? 0 : 2;
    groups[group].tasks.push(task);
  }

  taskList.replaceChildren();
  for (const group of groups) {
    if (!group.tasks.length) continue;
    const section = document.createElement("section");
    section.className = "task-section";
    const heading = document.createElement("h2");
    heading.textContent = group.title;
    const count = document.createElement("span");
    count.className = "group-count";
    count.textContent = group.tasks.length;
    heading.append(count);
    const list = document.createElement("ul");
    for (const task of group.tasks) list.append(taskRow(task, today));
    section.append(heading, list);
    taskList.append(section);
  }
  if (!taskList.firstChild) {
    const messages = {
      all: "Your board is empty. Add a task to get started.",
      today: "Nothing is due today.",
      upcoming: "No upcoming tasks.",
      completed: "Completed tasks will appear here.",
    };
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = messages[view];
    taskList.append(empty);
  }
}

function taskRow(task, today) {
  const row = taskTemplate.content.firstElementChild.cloneNode(true);
  const checkbox = row.querySelector(".task-check");
  const title = row.querySelector(".task-title");
  const category = row.querySelector(".category");
  const due = row.querySelector(".due-date");
  row.dataset.id = task.id;
  row.classList.toggle("is-complete", task.completed);
  checkbox.checked = task.completed;
  checkbox.disabled = pendingTasks.has(task.id);
  checkbox.setAttribute("aria-label", `Mark ${task.title} as ${task.completed ? "incomplete" : "complete"}`);
  title.textContent = task.title;
  title.disabled = pendingTasks.has(task.id);
  title.addEventListener("click", () => openDialog(task));
  category.textContent = task.category;
  category.dataset.category = task.category;
  if (task.due_date) {
    due.textContent = task.due_date === today ? "Today" : shortDate.format(new Date(`${task.due_date}T00:00:00`));
    due.classList.toggle("overdue", !task.completed && task.due_date < today);
  }
  checkbox.addEventListener("change", async () => {
    pendingTasks.add(task.id);
    checkbox.disabled = true;
    title.disabled = true;
    byId("notice").hidden = true;
    try {
      const updated = await request(`/${task.id}`, {
        method: "PATCH",
        body: JSON.stringify({ completed: checkbox.checked }),
      });
      rememberTask(updated);
      byId("announcement").textContent = updated.completed ? "Task completed." : "Task reopened.";
    } catch (error) {
      showNotice(error);
    } finally {
      pendingTasks.delete(task.id);
      const active = document.activeElement;
      const activeTask = active.closest(".task");
      render();
      if (active === document.body || activeTask) {
        const id = activeTask?.dataset.id || task.id;
        const control = active.matches(".task-title") ? ".task-title" : ".task-check";
        (taskList.querySelector(`[data-id="${id}"] ${control}:not(:disabled)`)
          || document.querySelector('.nav-button[aria-current="page"]')).focus();
      }
    }
  });
  return row;
}

function rememberTask(updated) {
  const index = tasks.findIndex((task) => task.id === updated.id);
  if (index === -1) tasks.push(updated);
  else tasks[index] = updated;
}

function openDialog(task) {
  editingId = task?.id ?? null;
  form.reset();
  byId("form-error").hidden = true;
  byId("dialog-title").textContent = task ? "Edit task" : "New task";
  saveButton.textContent = task ? "Save task" : "Add task";
  deleteButton.hidden = !task;
  deleteButton.textContent = "Delete task";
  if (task) {
    form.elements.title.value = task.title;
    form.elements.category.value = task.category;
    form.elements.due_date.value = task.due_date || "";
  }
  dialog.showModal();
}

async function saveChange(method, body) {
  const target = editingId === null ? "" : `/${editingId}`;
  byId("form-error").hidden = true;
  saveButton.disabled = true;
  deleteButton.disabled = true;
  try {
    const updated = await request(target, { method, body });
    if (updated) rememberTask(updated);
    else tasks = tasks.filter((task) => task.id !== editingId);
    dialog.close();
    render();
    const editedTitle = method === "PATCH" && taskList.querySelector(`[data-id="${editingId}"] .task-title`);
    if (editedTitle) editedTitle.focus();
    else byId("add-task").focus();
    const messages = { POST: "Task added.", PATCH: "Task updated.", DELETE: "Task deleted." };
    byId("announcement").textContent = messages[method];
  } catch (error) {
    byId("form-error").textContent = error.message;
    byId("form-error").hidden = false;
  } finally {
    saveButton.disabled = false;
    deleteButton.disabled = false;
  }
}

for (const button of document.querySelectorAll(".nav-button")) {
  button.addEventListener("click", () => {
    document.querySelector('.nav-button[aria-current="page"]').removeAttribute("aria-current");
    button.setAttribute("aria-current", "page");
    view = button.dataset.view;
    byId("view-title").textContent = views[view];
    if (loaded) render();
  });
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (saveButton.disabled) return;
  const fields = Object.fromEntries(new FormData(form));
  fields.due_date ||= null;
  saveChange(editingId === null ? "POST" : "PATCH", JSON.stringify(fields));
});
deleteButton.addEventListener("click", () => {
  if (deleteButton.textContent === "Delete task") deleteButton.textContent = "Confirm delete";
  else saveChange("DELETE");
});
dialog.addEventListener("cancel", (event) => {
  if (saveButton.disabled) event.preventDefault();
});
for (const id of ["close-dialog", "cancel-dialog"]) {
  byId(id).addEventListener("click", () => {
    if (!saveButton.disabled) dialog.close();
  });
}
byId("add-task").addEventListener("click", () => openDialog());
byId("retry").addEventListener("click", loadTasks);
byId("current-date").textContent = longDate.format(new Date());
loadTasks();
