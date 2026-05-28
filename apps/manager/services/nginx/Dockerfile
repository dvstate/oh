# Nginx container for Odyssey Health Manager
# Serves static frontend files and proxies API requests to backend

FROM node:22-alpine AS frontend-builder

# Install git for build info generation
RUN apk add --no-cache git

# Set working directory
WORKDIR /app

# Copy root package files for workspace setup
COPY package*.json ./

# Copy shared package files
COPY shared/package*.json shared/tsconfig.json ./shared/
COPY shared/src/ ./shared/src/

# Copy frontend package files
COPY services/frontend/package*.json ./services/frontend/

# Install all dependencies first
RUN npm ci

# Build the shared package
RUN cd shared && npx tsc --build

# Copy frontend source code
COPY services/frontend/ ./services/frontend/

# Build frontend
RUN cd services/frontend && npm run build

# Production stage with Nginx
FROM nginx:alpine AS production

# Remove default nginx config
RUN rm /etc/nginx/conf.d/default.conf

# Copy custom nginx config
COPY services/nginx/nginx.conf /etc/nginx/nginx.conf

# Copy built frontend from builder stage
COPY --from=frontend-builder /app/services/frontend/dist /usr/share/nginx/html

# Expose port 6500
EXPOSE 6500

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:6500/ || exit 1

# Start nginx
CMD ["nginx", "-g", "daemon off;"]
