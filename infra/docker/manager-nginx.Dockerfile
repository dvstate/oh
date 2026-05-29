FROM node:22-alpine AS frontend-builder

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"

WORKDIR /workspace

RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY packages/contracts/package.json ./packages/contracts/package.json
COPY apps/manager/package.json ./apps/manager/package.json
COPY apps/manager/shared/package.json ./apps/manager/shared/package.json
COPY apps/manager/shared/tsconfig.json ./apps/manager/shared/tsconfig.json
COPY apps/manager/services/frontend/package.json ./apps/manager/services/frontend/package.json
COPY apps/manager/services/frontend/tsconfig.json ./apps/manager/services/frontend/tsconfig.json

RUN pnpm install --frozen-lockfile

COPY packages/contracts ./packages/contracts
COPY apps/manager/shared ./apps/manager/shared
COPY apps/manager/services/frontend ./apps/manager/services/frontend

RUN pnpm --dir apps/manager build:shared
RUN pnpm --dir apps/manager build:frontend

FROM nginx:alpine AS production

RUN rm /etc/nginx/conf.d/default.conf

COPY apps/manager/services/nginx/nginx.conf /etc/nginx/nginx.conf
COPY --from=frontend-builder /workspace/apps/manager/services/frontend/dist /usr/share/nginx/html

EXPOSE 6500

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:6500/ || exit 1

CMD ["nginx", "-g", "daemon off;"]
