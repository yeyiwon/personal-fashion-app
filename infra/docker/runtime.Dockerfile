# BELLO runtime image (API + worker) and the web bundle the proxy serves.
#   docker build -f infra/docker/runtime.Dockerfile --target runtime -t bello/runtime .
# BASE defaults to the official Ubuntu 24.04 image. Where Docker Hub is unreachable, build a local base with
# infra/docker/base/build-base.sh and pass --build-arg BASE=bello/base:noble (same distro, same packages).
ARG BASE=ubuntu:24.04
ARG NODE_VERSION=22.23.5

# ── node: the Node binary, fetched from the npm registry's per-platform package, checksum-verified by npm's integrity field
FROM ${BASE} AS node
ARG NODE_VERSION
ARG TARGETARCH
RUN --mount=type=cache,target=/var/cache/apt,sharing=locked --mount=type=cache,target=/var/lib/apt/lists,sharing=locked \
    apt-get update && apt-get install -y --no-install-recommends ca-certificates curl python3
# Optional corporate-proxy CA, mounted only for this step (never written into a layer).
RUN --mount=type=secret,id=ca,required=false set -eu; \
    [ -f /run/secrets/ca ] && export CURL_CA_BUNDLE=/run/secrets/ca; \
    arch=$([ "${TARGETARCH:-amd64}" = arm64 ] && echo arm64 || echo x64); \
    meta=$(curl -fsSL "https://registry.npmjs.org/node-linux-${arch}/${NODE_VERSION}"); \
    url=$(echo "$meta" | python3 -c 'import json,sys;print(json.load(sys.stdin)["dist"]["tarball"])'); \
    sri=$(echo "$meta" | python3 -c 'import json,sys;print(json.load(sys.stdin)["dist"]["integrity"])'); \
    curl -fsSL "$url" -o /tmp/node.tgz; \
    got="sha512-$(openssl dgst -sha512 -binary /tmp/node.tgz | openssl base64 -A)"; \
    [ "$got" = "$sri" ] || { echo "node tarball integrity mismatch"; exit 1; }; \
    mkdir -p /opt/node && tar -xzf /tmp/node.tgz -C /opt/node --strip-components=1 && rm /tmp/node.tgz; \
    /opt/node/bin/node --version

# ── build: full dependencies (dev included) only here
FROM node AS build
ENV PATH=/opt/node/bin:$PATH
# npm from the registry tarball's sibling package is not bundled in node-linux-*; install a pinned npm.
RUN --mount=type=secret,id=ca,required=false set -eu; \
    [ -f /run/secrets/ca ] && export CURL_CA_BUNDLE=/run/secrets/ca; \
    curl -fsSL https://registry.npmjs.org/npm/-/npm-10.9.4.tgz | tar -xz -C /opt && ln -s /opt/package/bin/npm-cli.js /usr/local/bin/npm && chmod +x /opt/package/bin/npm-cli.js
WORKDIR /src
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm --mount=type=secret,id=ca,required=false \
    if [ -f /run/secrets/ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca; fi; \
    npm ci --no-audit --no-fund --ignore-scripts
COPY . .
RUN node node_modules/vite/bin/vite.js build --logLevel warn && node scripts/build-server.mjs

# ── runtime: Node + one bundled file. No npm, no compiler, no source, no dev dependencies.
FROM ${BASE} AS runtime
RUN --mount=type=cache,target=/var/cache/apt,sharing=locked --mount=type=cache,target=/var/lib/apt/lists,sharing=locked \
    apt-get update && apt-get install -y --no-install-recommends ca-certificates tini \
 && groupadd --system --gid 10001 bello && useradd --system --uid 10001 --gid bello --no-create-home --shell /usr/sbin/nologin bello
COPY --from=node /opt/node/bin/node /usr/local/bin/node
# root-owned 0644: the app user can read the bundle but not modify it
COPY --from=build --chown=root:root /src/dist-server/server.mjs /app/server.mjs
WORKDIR /app
ENV NODE_ENV=production PORT=8080
USER 10001:10001
EXPOSE 8080
# tini is PID 1: forwards SIGTERM to node and reaps zombies, so `docker stop` triggers our graceful shutdown.
ENTRYPOINT ["/usr/bin/tini", "--", "node", "/app/server.mjs"]
CMD ["api"]
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]

# ── proxy: nginx serving the web bundle and routing /api, /sync, /jobs to the API
FROM ${BASE} AS proxy
RUN --mount=type=cache,target=/var/cache/apt,sharing=locked --mount=type=cache,target=/var/lib/apt/lists,sharing=locked \
    apt-get update && apt-get install -y --no-install-recommends nginx-light curl \
 && rm -f /etc/nginx/sites-enabled/default \
 && mkdir -p /var/cache/nginx /run/nginx && chown -R www-data:www-data /var/cache/nginx /run/nginx /var/lib/nginx /var/log/nginx
COPY infra/docker/proxy/nginx.conf /etc/nginx/nginx.conf
COPY --from=build --chown=root:root /src/dist /srv/web
USER www-data
EXPOSE 8080
ENTRYPOINT ["nginx", "-g", "daemon off;"]
HEALTHCHECK --interval=10s --timeout=3s --retries=3 CMD ["curl", "-fsS", "http://127.0.0.1:8080/nginx-health"]
