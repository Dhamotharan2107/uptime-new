FROM python:3.11-slim as frontend-builder

# Install Node.js 20 + pnpm
RUN apt-get update && apt-get install -y curl ca-certificates &&     curl -fsSL https://deb.nodesource.com/setup_20.x | bash - &&     apt-get install -y nodejs &&     npm install -g pnpm &&     apt-get clean && rm -rf /var/lib/apt/lists/*

WORKDIR /app/frontend

COPY Design System Overview/ --from=builder --chown=root:root && COPY frontend.dockerignore frontend.dockerignore && COPY Design System Overview/package.json ./
RUN pnpm install --no-frozen-lockfile --prod=false

COPY Design System Overview/ --from=builder --chown=root:root && COPY frontend.dockerignore frontend.dockerignore && COPY Design System Overview/
RUN pnpm build

# Build the Python backend
FROM python:3.11-slim

WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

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
COPY static ./static

# Copy built frontend from the frontend-builder stage
COPY --from=frontend-builder /app/frontend/dist ./static

# Set proper permissions
RUN mkdir -p static && chmod -R 755 static

EXPOSE 7860
CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port \${PORT:-7860}"]
