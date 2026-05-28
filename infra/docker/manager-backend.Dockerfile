FROM node:22-alpine AS builder

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"

WORKDIR /workspace

RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/manager/package.json ./apps/manager/package.json
COPY apps/manager/shared/package.json ./apps/manager/shared/package.json
COPY apps/manager/shared/tsconfig.json ./apps/manager/shared/tsconfig.json
COPY apps/manager/services/backend/package.json ./apps/manager/services/backend/package.json
COPY apps/manager/services/backend/tsconfig.json ./apps/manager/services/backend/tsconfig.json

RUN pnpm install --frozen-lockfile

COPY apps/manager/shared ./apps/manager/shared
COPY apps/manager/services/backend ./apps/manager/services/backend

RUN pnpm --dir apps/manager build:shared
RUN rm -rf apps/manager/services/backend/dist apps/manager/services/backend/tsconfig.tsbuildinfo
RUN pnpm --dir apps/manager build:backend

FROM node:22-alpine AS production

ENV NODE_ENV=production
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"

WORKDIR /workspace

RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/manager/package.json ./apps/manager/package.json
COPY apps/manager/shared/package.json ./apps/manager/shared/package.json
COPY apps/manager/services/backend/package.json ./apps/manager/services/backend/package.json

RUN pnpm install --prod --frozen-lockfile --filter @odyssey/manager-backend...

COPY --from=builder /workspace/apps/manager/shared/dist ./apps/manager/shared/dist
COPY --from=builder /workspace/apps/manager/services/backend/dist ./apps/manager/services/backend/dist

RUN addgroup -g 1001 -S nodejs && \
    adduser -S backend -u 1001 && \
    mkdir -p /workspace/apps/manager/services/backend/keys && \
    chown -R backend:nodejs /workspace

USER backend

EXPOSE 6501

WORKDIR /workspace/apps/manager/services/backend
CMD ["pnpm", "start"]
