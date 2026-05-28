FROM node:22-alpine AS builder

# Set working directory
WORKDIR /app

# Copy root package files for workspace setup
COPY package*.json ./

# Copy shared package
COPY shared/ ./shared/

# Copy backend package files
COPY services/backend/package*.json ./services/backend/

# Install all dependencies (including dev dependencies for building)
RUN npm ci

# Build shared package first
RUN rm -rf shared/dist shared/*.tsbuildinfo && cd shared && npx tsc --build

# Copy backend source code
COPY services/backend/ ./services/backend/

# Build backend
RUN cd services/backend && npm run build

# Production stage
FROM node:22-alpine AS production

# Set working directory
WORKDIR /app

# Copy root package files
COPY package*.json ./

# Copy shared package (built)
COPY --from=builder /app/shared/ ./shared/

# Copy backend package files
COPY services/backend/package*.json ./services/backend/

# Install only production dependencies
RUN npm ci --only=production && npm cache clean --force

# Copy built backend application
COPY --from=builder /app/services/backend/dist/ ./services/backend/dist/
COPY --from=builder /app/services/backend/src/ ./services/backend/src/

# Create non-root user
RUN addgroup -g 1001 -S nodejs
RUN adduser -S backend -u 1001

# Create keys directory and set ownership before switching to non-root user
RUN mkdir -p /app/keys && chown -R backend:nodejs /app/keys

# Change ownership of the app directory
RUN chown -R backend:nodejs /app
USER backend

# Expose port (actual port is configured via PORT env var in docker-compose)
EXPOSE 6501

# Health check is handled by docker-compose.yml

# Start the application
WORKDIR /app/services/backend
CMD ["npm", "start"]
