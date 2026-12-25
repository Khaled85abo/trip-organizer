# syntax=docker/dockerfile:1.7
# Parse Server, LiveQuery and the worker: one image, two commands
# (docs/06-architecture.md#deployment). Build from the repository root:
#   docker build -f apps/server/Dockerfile -t trip-organizer-server .

# Pinned by digest (docs/plans/security-review-2.md, S55); Dependabot proposes updates.

FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS build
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

FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev --workspace @trip-organizer/server --ignore-scripts \
 && npm rebuild sharp

FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f
# ffmpeg strips video metadata and converts clips for playback; tini forwards signals.
# Alpine's fixes since the base image was built, and no npm or corepack: the
# image only runs node, and npm's bundled packages (tar) carried advisories
# Trivy fails the build on (docs/plans/security-review-2.md, S55).
RUN apk upgrade --no-cache \
 && apk add --no-cache ffmpeg tini \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
      /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
      /opt/yarn-* /usr/local/bin/yarn /usr/local/bin/yarnpkg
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
