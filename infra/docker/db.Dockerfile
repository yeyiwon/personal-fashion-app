# Postgres 16 from Ubuntu 24.04 packages. On a machine with Docker Hub, `postgres:16` works the same way
# (compose: DB_IMAGE=postgres:16); this file exists so the stack also builds where only apt is reachable.
ARG BASE=ubuntu:24.04
FROM ${BASE}
RUN --mount=type=cache,target=/var/cache/apt,sharing=locked --mount=type=cache,target=/var/lib/apt/lists,sharing=locked \
    apt-get update && apt-get install -y --no-install-recommends postgresql-16 tini \
 && mkdir -p /var/lib/postgresql/data /run/postgresql && chown -R postgres:postgres /var/lib/postgresql /run/postgresql
COPY --chmod=0755 infra/docker/db/entrypoint.sh /usr/local/bin/db-entrypoint
ENV PGDATA=/var/lib/postgresql/data PATH=/usr/lib/postgresql/16/bin:$PATH
USER postgres
EXPOSE 5432
ENTRYPOINT ["/usr/bin/tini", "--", "/usr/local/bin/db-entrypoint"]
HEALTHCHECK --interval=5s --timeout=3s --retries=10 CMD ["pg_isready", "-h", "127.0.0.1", "-U", "bello", "-d", "bello"]
