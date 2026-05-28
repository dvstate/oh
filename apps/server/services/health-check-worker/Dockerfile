FROM python:3.11-slim as production

# Set working directory
WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y \
    gcc \
    && rm -rf /var/lib/apt/lists/*

# Copy requirements first for better caching
COPY ./services/health-check-worker/requirements.txt .

# Install Python dependencies
RUN pip install --no-cache-dir -r requirements.txt --trusted-host files.pythonhosted.org

# Copy shared modules
COPY ./shared /app/shared

# Copy application code
COPY ./services/health-check-worker .

# Run the worker
CMD ["python", "worker.py"]
