FROM python:3.11-slim as production

# Set working directory
WORKDIR /app

# Install system dependencies (including git for version generation)
RUN apt-get update && apt-get install -y \
    gcc \
    curl \
    git \
    && rm -rf /var/lib/apt/lists/*

# Copy requirements first for better caching
COPY ./services/odyssey-server/requirements.txt .

# Install Python dependencies
RUN pip install --no-cache-dir -r requirements.txt --trusted-host files.pythonhosted.org

# Copy shared modules
COPY ./shared /app/shared

# Copy application code
COPY ./services/odyssey-server .

# Set ownership of config directory to match production container user (1000:1000)
# This is required because production runs with `user: "1000:1000"` and needs write access
# for bootstrap process to register manager configurations.
# Note: In development mode, this directory is bind-mounted from the host, so this chown
# has no effect there. It only matters for production where the image content is used.
RUN chown -R 1000:1000 /app/config

# Copy version generation script and generate VERSION file. The script falls
# back to 0.0.0-nogit when the build context has no Git metadata.
COPY scripts/generate_version.sh /tmp/generate_version.sh
RUN chmod +x /tmp/generate_version.sh && \
    /tmp/generate_version.sh > /app/VERSION && \
    echo "Generated version: $(cat /app/VERSION)"

# Clean up script to reduce image size
RUN rm -f /tmp/generate_version.sh

# Expose port
EXPOSE 8000

# Run the application
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
