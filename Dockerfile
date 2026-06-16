FROM python:3.11-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

# Install Node.js 20 + pnpm
RUN apt-get update && apt-get install -y curl ca-certificates && \
    curl -fsSL https://deb.nodesource.com/setup_20.x | bash - && \
    apt-get install -y nodejs && \
    npm install -g pnpm && \
    apt-get clean && rm -rf /var/lib/apt/lists/*

# Install Python deps
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy everything
COPY . .

# Build the React/Vite frontend (conditional: skip gracefully if source is not in the repo)
RUN if [ -d "Design System Overview" ] && [ -f "Design System Overview/package.json" ]; then \
      echo "==> Building frontend from source..." && \
      cd "Design System Overview" && \
      pnpm install --no-frozen-lockfile && \
      pnpm build && \
      echo "==> Frontend build complete."; \
    else \
      echo "==> WARNING: 'Design System Overview/' not found — skipping frontend build."; \
      echo "    Push the source or the pre-built dist/ to git to enable the React app."; \
    fi

RUN mkdir -p static
EXPOSE 7860
CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-7860}"]
