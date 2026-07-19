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

# Set proper permissions
RUN mkdir -p static && chmod -R 755 static

EXPOSE 7860
CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port \${PORT:-7860}"]
