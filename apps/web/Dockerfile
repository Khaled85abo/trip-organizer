# syntax=docker/dockerfile:1.7
# The Next.js app as a standalone server (docs/06-architecture.md#deployment).
# NEXT_PUBLIC_* values are inlined into the browser bundle at build time, so
# the image is built per environment (make web-image, or the CI workflow).
#   docker build -f apps/web/Dockerfile --build-arg NEXT_PUBLIC_PARSE_SERVER_URL=… .

# Pinned by digest (docs/plans/security-review-2.md, S55); Dependabot proposes updates.

FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN --mount=type=cache,target=/root/.npm \
    npm ci --workspace @trip-organizer/web --workspace @trip-organizer/shared --include-workspace-root --ignore-scripts \
 && npm rebuild sharp esbuild
COPY packages/shared packages/shared
COPY apps/web apps/web

ARG NEXT_PUBLIC_PARSE_SERVER_URL=http://localhost:1337/parse
ARG NEXT_PUBLIC_PARSE_LIVEQUERY_URL=ws://localhost:1337/parse
ARG NEXT_PUBLIC_PARSE_APP_ID=trip-organizer
ARG NEXT_PUBLIC_KEYCLOAK_ISSUER=
ARG NEXT_PUBLIC_FILES_ORIGIN=
ARG NEXT_PUBLIC_MAP_TILES_URL=
ARG NEXT_PUBLIC_MAP_GLYPHS_URL=
ARG NEXT_PUBLIC_PSEUDO_LOCALES=off
ENV NEXT_TELEMETRY_DISABLED=1 \
    NEXT_PUBLIC_PARSE_SERVER_URL=${NEXT_PUBLIC_PARSE_SERVER_URL} \
    NEXT_PUBLIC_PARSE_LIVEQUERY_URL=${NEXT_PUBLIC_PARSE_LIVEQUERY_URL} \
    NEXT_PUBLIC_PARSE_APP_ID=${NEXT_PUBLIC_PARSE_APP_ID} \
    NEXT_PUBLIC_PSEUDO_LOCALES=${NEXT_PUBLIC_PSEUDO_LOCALES}
# Optional settings stay unset when empty, so the app's defaults apply.
RUN for v in NEXT_PUBLIC_KEYCLOAK_ISSUER NEXT_PUBLIC_FILES_ORIGIN NEXT_PUBLIC_MAP_TILES_URL NEXT_PUBLIC_MAP_GLYPHS_URL; do \
      eval "[ -z \"\$$v\" ] && unset $v"; \
    done; \
    npm run themes:build \
 && npm run build -w @trip-organizer/web

FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f
# Alpine's fixes since the base image was built, and no npm or corepack: the
# image only runs node (docs/plans/security-review-2.md, S55).
RUN apk upgrade --no-cache \
 && apk add --no-cache tini \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
      /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
      /opt/yarn-* /usr/local/bin/yarn /usr/local/bin/yarnpkg
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    AUTH_TRUST_HOST=true
# The standalone output mirrors the workspace: the server lives in apps/web/.
COPY --from=build --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /app/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "apps/web/server.js"]
