FROM python:3.13-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1
ENV TASK_DB=/data/tasks.sqlite3

COPY requirements.txt .

RUN pip install --no-cache-dir -r requirements.txt gunicorn

COPY app.py .

RUN useradd --create-home appuser \
    && mkdir -p /data \
    && chown -R appuser:appuser /data

USER appuser

EXPOSE 5000

CMD ["gunicorn", "--bind", "0.0.0.0:5000", "--workers", "1", "app:app"]
