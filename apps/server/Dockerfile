# syntax=docker/dockerfile:1.7
# Parse Server, LiveQuery and the worker: one image, two commands
# (docs/06-architecture.md#deployment). Build from the repository root:
#   docker build -f apps/server/Dockerfile -t trip-organizer-server .

ARG NODE_VERSION=24

FROM node:${NODE_VERSION}-alpine AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN --mount=type=cache,target=/root/.npm \
    npm ci --workspace @trip-organizer/server --workspace @trip-organizer/shared --include-workspace-root --ignore-scripts \
 && npm rebuild sharp esbuild
COPY packages/shared packages/shared
COPY apps/server apps/server
# tsup bundles the server with the shared package into dist/.
RUN npm run build -w @trip-organizer/server

FROM node:${NODE_VERSION}-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev --workspace @trip-organizer/server --ignore-scripts \
 && npm rebuild sharp

FROM node:${NODE_VERSION}-alpine
# ffmpeg strips video metadata and converts clips for playback; tini forwards signals.
RUN apk add --no-cache ffmpeg tini
WORKDIR /app
ENV NODE_ENV=production \
    PORT=1337 \
    UPLOAD_TMP_DIR=/tmp
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/apps/server/dist ./dist
COPY --from=build /app/apps/server/package.json ./package.json
USER node
EXPOSE 1337
ENTRYPOINT ["/sbin/tini", "--"]
# The worker: node dist/worker.js
CMD ["node", "dist/index.js"]
