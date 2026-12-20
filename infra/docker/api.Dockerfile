# API + worker image (same image, different command).
# Build from the repo root:  docker build -f infra/docker/api.Dockerfile -t shop-api .

FROM node:22-alpine AS deps
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json ./apps/api/package.json
COPY packages ./packages
RUN pnpm install --frozen-lockfile --filter "@repo/api..." --filter "shri_vishwanath"

FROM deps AS build
COPY apps/api ./apps/api
RUN cd apps/api && pnpm exec tsup

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
RUN apk add --no-cache tini && corepack enable
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/packages ./packages
COPY --from=deps /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY apps/api/package.json ./apps/api/package.json
COPY package.json pnpm-workspace.yaml ./
# Run as the unprivileged "node" user.
RUN chown -R node:node /app
USER node
WORKDIR /app/apps/api
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4000/health/live >/dev/null || exit 1
# tini forwards SIGTERM so graceful shutdown works.
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/server.js"]
