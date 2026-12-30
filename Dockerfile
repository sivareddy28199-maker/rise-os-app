# Multi-stage production build: Vite frontend + FastAPI same-origin backend
FROM node:22-slim AS frontend-builder
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim AS runtime
WORKDIR /app/backend

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    RISE_DB_PATH=/app/backend/data/rise_os.db \
    FRONTEND_DIST_DIR=/app/frontend/dist

COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/ ./
COPY --from=frontend-builder /app/frontend/dist /app/frontend/dist

RUN addgroup --system --gid 1001 appgroup && adduser --system --uid 1001 --gid 1001 --no-create-home appuser \
    && mkdir -p /app/backend/data /app/backend/data/backups \
    && chown -R appuser:appgroup /app/backend/data \
    && chmod 700 /app/backend/data /app/backend/data/backups
VOLUME ["/app/backend/data"]

USER appuser
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
