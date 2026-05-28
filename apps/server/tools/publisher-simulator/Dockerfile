# Publisher Simulator - Development testing tool
# Provides a web UI for simulating sensor data publishers

FROM python:3.11-slim

WORKDIR /app

# Install dependencies
COPY tools/publisher-simulator/requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

# Copy shared modules first (needed for imports)
COPY shared/ /app/shared/

# Copy simulator code
COPY tools/publisher-simulator/simulator.py /app/
COPY tools/publisher-simulator/static/ /app/static/

# Create directories
RUN mkdir -p /app/configs /app/keys

# Environment variables
ENV PYTHONPATH=/app
ENV ODYSSEY_SERVER_URL=http://odyssey-server:8000
ENV SIMULATOR_HOST=0.0.0.0
ENV SIMULATOR_PORT=8080

# Expose port
EXPOSE 8080

# Run simulator
CMD ["python", "simulator.py", "--host", "0.0.0.0", "--port", "8080", "--no-browser"]
