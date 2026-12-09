#!/bin/sh
# Creates .secrets/ with random local-only values (git-ignored, mode 600). Run once before `docker compose up`.
# Re-running keeps existing files, so the database password never drifts from the initialised volume.
set -eu
cd "$(dirname "$0")/../.."
umask 077
mkdir -p .secrets
[ -s .secrets/db_password ] || head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n' > .secrets/db_password
[ -s .secrets/sync_jwt_secret ] || head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n' > .secrets/sync_jwt_secret
printf 'postgres://bello:%s@db:5432/bello' "$(cat .secrets/db_password)" > .secrets/database_url

# Containers run as non-root users; they read the secrets through group 10001 (compose: group_add).
chgrp -R 10001 .secrets 2>/dev/null || sudo chgrp -R 10001 .secrets
chmod 0750 .secrets && chmod 0440 .secrets/*
ls -ln .secrets
