FROM node:20-slim as frontend-builder

WORKDIR /app/frontend
COPY ["Design System Overview/package.json", "Design System Overview/package-lock.json", "./"]
RUN npm ci
COPY ["Design System Overview/", "./"]
RUN npm run build

FROM python:3.11-slim

WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1
ENV DB_DRIVER=sqlite
# Restore the bundled dbjson snapshot once, and only into an empty database.
# Safe on every boot because the startup gate skips any DB that has real data.
ENV LOADDATA_ON_START=1

# Install Python deps
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy only necessary files from backend
COPY main.py .
COPY auth.py .
COPY database.py .
COPY db.py .
COPY monitors.py .
COPY bot.py .
COPY backup.py .
COPY captcha.py .
COPY loaddata.py .
COPY dbjson ./dbjson
COPY static ./static

# Copy built frontend from builder stage
COPY --from=frontend-builder /app/frontend/dist /frontend-dist
RUN mkdir -p "Design System Overview" && cp -r /frontend-dist "Design System Overview/dist" && rm -rf /frontend-dist

# Set proper permissions
RUN mkdir -p static && chmod -R 755 static

EXPOSE 7860
CMD uvicorn main:app --host 0.0.0.0 --port ${PORT:-7860}
