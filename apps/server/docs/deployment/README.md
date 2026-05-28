# Deployment Guide

This guide covers deploying the Odyssey Health Server in production environments.

## Quick Links

- [Environment Variables Reference](environment-variables.md)
- [Docker Compose Reference](../deployment-guide.md)

---

## Deployment with Docker Compose (Recommended)

```bash
# Clone repository
git clone git@ccoe-gitlab.hii-tsd.com:uxs-dev-group/odyssey/Health/odyssey-health.git
cd odyssey-health

# Start in production mode
./scripts/start-all-prod.sh
```

---

## Production Configuration

### Required Environment Variables

Set these in your environment or `.env` file:

```bash
# Security - CHANGE THESE!
ADMIN_BOOTSTRAP_TOKEN=<secure-random-token>

# InfluxDB
INFLUXDB_TOKEN=<secure-influxdb-token>
INFLUXDB_URL=http://influxdb:8087
INFLUXDB_ORG=odyssey
INFLUXDB_BUCKET=sensor_data

# Redis
REDIS_URL=redis://redis:6379

# Logging
LOG_LEVEL=INFO
```

### docker-compose.prod.yml

Production overrides include:

- Restart policies (`restart: always`)
- Resource limits
- Health check configurations
- Volume mounts for persistence

```bash
docker-compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

---

## Service Ports

| Service        | Internal Port | External Port | Notes         |
| -------------- | ------------- | ------------- | ------------- |
| Odyssey Server | 8000          | 8000          | Main API      |
| InfluxDB       | 8087          | 8087          | Database UI   |
| Redis          | 6379          | -             | Internal only |

---

## Data Persistence

### Volumes

```yaml
volumes:
  redis_data: # Redis persistence
  influxdb_data: # InfluxDB data
  archives_data: # Database archives
```

### Backup Recommendations

1. **InfluxDB**: Use built-in backup or Data Management API
2. **Redis**: Configure AOF persistence
3. **Archives**: Store on mounted volume with backup

---

## Security Considerations

### Network

- Use internal Docker network for inter-service communication
- Only expose necessary ports externally
- Consider reverse proxy (nginx/traefik) for HTTPS

### Authentication

- Use strong, unique JWT keys for each manager/publisher
- Rotate bootstrap token after initial setup
- Store keys securely (vault, k8s secrets)

### HTTPS

For production, place behind a reverse proxy with TLS:

```nginx
server {
    listen 443 ssl;
    server_name odyssey.example.com;

    ssl_certificate /path/to/cert.pem;
    ssl_certificate_key /path/to/key.pem;

    location / {
        proxy_pass http://localhost:8000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
```

---

## Monitoring

### Health Endpoints

- `GET /system/health` - Basic health check
- System Health Monitor service monitors all components

### Logs

```bash
# View all logs
docker-compose logs -f

# View specific service
docker-compose logs -f odyssey-server

# With timestamps
docker-compose logs -f -t odyssey-server
```

### Metrics

InfluxDB stores system metrics. Use Grafana for dashboards.

---

## Scaling

### Health Check Workers

Increase worker count in docker-compose:

```yaml
health-check-worker:
  deploy:
    replicas: 4 # Increase for higher load
```

### Odyssey Server

For multiple API instances, use a load balancer:

```yaml
odyssey-server:
  deploy:
    replicas: 2
```

---

## Troubleshooting

### Service Won't Start

```bash
# Check logs
docker-compose logs odyssey-server

# Check health
docker-compose ps
```

### Database Connection Issues

```bash
# Test InfluxDB
curl http://localhost:8087/ping

# Test Redis
docker-compose exec redis redis-cli ping
```

### Memory Issues

Set resource limits:

```yaml
services:
  odyssey-server:
    deploy:
      resources:
        limits:
          memory: 512M
```

---

## Maintenance

### Updating

```bash
# Pull latest changes
git pull

# Rebuild and restart
docker-compose build
docker-compose up -d
```

### Database Maintenance

Use the Data Management API for:

- Archiving old data
- Resetting database
- Downloading backups

See [Data Management API](../api/endpoints/data-management.md)
