# System Health Monitor Dockerfile
FROM python:3.11-slim as production

# Set working directory
WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y \
    gcc \
    && rm -rf /var/lib/apt/lists/*

# Copy requirements first for better caching
COPY services/system-health-monitor/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt --trusted-host files.pythonhosted.org

# Copy shared modules
COPY shared/ /app/shared/

# Copy service code
COPY services/system-health-monitor/monitor.py .

# Run as non-root user
RUN useradd -m -u 1000 monitor && chown -R monitor:monitor /app
USER monitor

# Run the monitor
CMD ["python", "monitor.py"]
