# Dayboard

Dayboard is a local task board. Create, edit, complete, and delete tasks, or filter the board by what’s due today, what’s coming up, and what you’ve finished. Flask stores your tasks in SQLite, and Express serves the interface and forwards its API requests to Flask.

## Run locally

You’ll need Python 3.10+ and Node.js 22+. From the repository’s `AWS` directory, open two PowerShell terminals.

**Terminal 1 · Flask**

```powershell
cd flask-backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m flask --app app run
```

**Terminal 2 · Express**

```powershell
cd express-frontend
npm.cmd ci
npm.cmd start
```

Open [Dayboard](http://127.0.0.1:3000). The first run creates `flask-backend/instance/tasks.sqlite3` with five sample tasks. Changes persist between runs.

| Setting | Default |
| --- | --- |
| Express `PORT` | `3000` |
| Express `FLASK_URL` | `http://127.0.0.1:5000` |
| Flask `TASK_DB` | `flask-backend/instance/tasks.sqlite3` |
