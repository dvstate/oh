FROM node:22-alpine AS builder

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

# Install all dependencies first (this installs everything including shared package in node_modules)
RUN npm ci

# NOW build the shared package (dependencies are already installed)
RUN cd shared && npx tsc --build

# Copy frontend source code
COPY services/frontend/ ./services/frontend/

# Build frontend
RUN cd services/frontend && npm run build

# Production stage
FROM node:22-alpine AS production

# Set working directory
WORKDIR /app

# Copy root package files
COPY package*.json ./

# Copy shared package (built)
COPY --from=builder /app/shared/ ./shared/

# Copy frontend package files
COPY services/frontend/package*.json ./services/frontend/

# Install only production dependencies
RUN npm ci --only=production && npm cache clean --force

# Copy built frontend application
COPY --from=builder /app/services/frontend/dist/ ./services/frontend/dist/

# Create non-root user
RUN addgroup -g 1001 -S nodejs
RUN adduser -S astro -u 1001

# Change ownership of the app directory
RUN chown -R astro:nodejs /app
USER astro

# Expose port
EXPOSE 6500

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node --version || exit 1

# Start the application
WORKDIR /app/services/frontend
CMD ["npm", "run", "preview", "--", "--host", "0.0.0.0", "--port", "6500"]
