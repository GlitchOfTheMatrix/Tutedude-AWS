const express = require("express");
const path = require("node:path");

const app = express();
const backend = process.env.FLASK_URL || "http://127.0.0.1:5000";
const port = process.env.PORT || 3000;

app.disable("x-powered-by");
app.use("/api", express.json({ limit: "8kb" }));

async function forwardTasks(req, res) {
  try {
    const headers = { Accept: "application/json" };
    let body;
    if (req.body !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(req.body);
    }
    const route = req.params.id === undefined
      ? "/api/tasks"
      : `/api/tasks/${encodeURIComponent(req.params.id)}`;
    const response = await fetch(new URL(route, backend), {
      method: req.method,
      headers,
      body,
      signal: AbortSignal.timeout(5000),
    });
    if (response.status === 204) {
      return res.status(204).end();
    }
    return res.status(response.status).json(await response.json());
  } catch (error) {
    console.error("Task API request failed:", error.message);
    return res.status(502).json({ error: "The task server is unavailable. Try again shortly." });
  }
}

app.param("id", (req, res, next, id) => {
  if (!/^\d+$/.test(id) || !Number.isSafeInteger(Number(id))) {
    return res.status(404).json({ error: "Task not found." });
  }
  next();
});
app.route("/api/tasks").get(forwardTasks).post(forwardTasks);
app.route("/api/tasks/:id").patch(forwardTasks).delete(forwardTasks);
app.use("/api", (_req, res) => res.status(404).json({ error: "Unknown API route." }));
app.use(express.static(path.join(__dirname, "public")));
app.use((error, _req, res, next) => {
  if (error.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Send valid JSON." });
  }
  if (error.type === "entity.too.large") {
    return res.status(413).json({ error: "The request is too large." });
  }
  next(error);
});

app.listen(Number(port), "127.0.0.1", () => {
  console.log(`Dayboard is running at http://127.0.0.1:${port}`);
});
