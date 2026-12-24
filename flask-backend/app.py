import os
import sqlite3
from datetime import date, timedelta
from pathlib import Path

from flask import Flask, g, jsonify, request

app = Flask(__name__)
database = Path(os.environ.get("TASK_DB", Path(app.instance_path) / "tasks.sqlite3"))


def get_db():
    if "db" not in g:
        g.db = sqlite3.connect(database)
        g.db.row_factory = sqlite3.Row
    return g.db


@app.teardown_appcontext
def close_db(_error):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def init_db():
    database.parent.mkdir(parents=True, exist_ok=True)
    db = get_db()
    with db:
        db.execute("BEGIN IMMEDIATE")
        if db.execute("PRAGMA user_version").fetchone()[0]:
            return
        db.execute("""
            CREATE TABLE tasks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                category TEXT NOT NULL,
                due_date TEXT,
                completed INTEGER NOT NULL DEFAULT 0
            )
        """)
        today = date.today()
        db.executemany(
            "INSERT INTO tasks (title, category, due_date, completed) VALUES (?, ?, ?, ?)",
            [
                ("Review the project brief", "Work", today.isoformat(), 0),
                ("Pick up groceries", "Personal", today.isoformat(), 0),
                ("Read a chapter on Flask", "Learning", today.isoformat(), 1),
                ("Send the weekly update", "Work", (today + timedelta(days=1)).isoformat(), 0),
                ("Plan meals for the week", "Personal", (today + timedelta(days=3)).isoformat(), 0),
            ],
        )
        db.execute("PRAGMA user_version = 1")


def task_json(row):
    return dict(row, completed=bool(row["completed"]))


def task_fields(data):
    title = data.get("title")
    if not isinstance(title, str) or not 1 <= len(title.strip()) <= 120:
        raise ValueError("Enter a title between 1 and 120 characters.")
    category = data.get("category")
    if category not in ("Work", "Personal", "Learning"):
        raise ValueError("Choose a category.")
    due_date = data.get("due_date")
    if due_date is not None:
        try:
            if not isinstance(due_date, str) or date.fromisoformat(due_date).isoformat() != due_date:
                raise ValueError
        except ValueError:
            raise ValueError("Enter a due date in YYYY-MM-DD format.") from None
    return title.strip(), category, due_date


@app.get("/api/tasks")
def list_tasks():
    rows = get_db().execute("SELECT * FROM tasks ORDER BY id").fetchall()
    return jsonify([task_json(row) for row in rows])


@app.post("/api/tasks")
def create_task():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify(error="Send a JSON object."), 400
    try:
        fields = task_fields(data)
    except ValueError as error:
        return jsonify(error=str(error)), 400
    db = get_db()
    with db:
        cursor = db.execute("INSERT INTO tasks (title, category, due_date) VALUES (?, ?, ?)", fields)
        row = db.execute("SELECT * FROM tasks WHERE id = ?", (cursor.lastrowid,)).fetchone()
    return jsonify(task_json(row)), 201


@app.patch("/api/tasks/<int(max=9223372036854775807):task_id>")
def update_task(task_id):
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or not data or data.keys() - {"title", "category", "due_date", "completed"}:
        return jsonify(error="Send one or more task fields to update."), 400
    db = get_db()
    with db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute("SELECT * FROM tasks WHERE id = ?", (task_id,)).fetchone()
        if row is None:
            return jsonify(error="Task not found."), 404
        changes = dict(task_json(row), **data)
        try:
            fields = task_fields(changes)
        except ValueError as error:
            return jsonify(error=str(error)), 400
        if not isinstance(changes["completed"], bool):
            return jsonify(error="Completed must be true or false."), 400
        db.execute(
            "UPDATE tasks SET title = ?, category = ?, due_date = ?, completed = ? WHERE id = ?",
            (*fields, changes["completed"], task_id),
        )
        row = db.execute("SELECT * FROM tasks WHERE id = ?", (task_id,)).fetchone()
    return jsonify(task_json(row))


@app.delete("/api/tasks/<int(max=9223372036854775807):task_id>")
def delete_task(task_id):
    db = get_db()
    with db:
        cursor = db.execute("DELETE FROM tasks WHERE id = ?", (task_id,))
    if not cursor.rowcount:
        return jsonify(error="Task not found."), 404
    return "", 204


with app.app_context():
    init_db()
