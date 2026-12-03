# HyDroMA / Eco Nojin unified platform image (ADR-0016).
#
# One container, one origin: the real API listens on 127.0.0.1:8000 and the
# unified host (scripts/unified-serve.mjs) serves the built SPA and proxies
# /api/* and /hydroma-api/* to it — exactly the verified local production run
# (ADR-0002). Persistent state is the SQLite file on a volume mounted at
# /data. The scientific engine is NOT embedded: the API executes models
# through the engine gateway (NOJIN_HYDROMA_URL) or a later engine image.
#
# Build from the repository root:
#   docker build -f infrastructure/deployment/Dockerfile -t hydroma .
# syntax=docker/dockerfile:1

FROM node:24-bookworm-slim AS build

WORKDIR /app
RUN corepack enable

COPY package.json pnpm-lock.yaml ./
COPY apps ./apps
COPY packages ./packages
COPY scripts ./scripts
COPY services ./services
COPY tsconfig.json ./

RUN pnpm install --frozen-lockfile \
  && pnpm run build:all

FROM node:24-bookworm-slim

WORKDIR /app
ENV NODE_ENV=production \
    PORT=5180 \
    NOJIN_DB=/data/nojin.db

COPY --from=build /app/scripts ./scripts
COPY --from=build /app/services ./services
COPY --from=build /app/packages/configuration ./packages/configuration
COPY --from=build /app/apps/platform/dist ./apps/platform/dist
COPY --from=build /app/apps/brand/dist ./apps/brand/dist
COPY infrastructure/deployment/entrypoint.mjs ./infrastructure/deployment/entrypoint.mjs

VOLUME /data
EXPOSE 5180

# No USER directive on purpose: Fly.io volumes mount root-owned and the API
# must create /data/nojin.db. The container is single-purpose on an isolated VM.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:5180/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "infrastructure/deployment/entrypoint.mjs"]
