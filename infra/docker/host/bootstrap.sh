#!/bin/bash
# Prepares a fresh Amazon Linux 2023 / Ubuntu host for the BELLO stack. Idempotent; run as root once.
#   - ops person: uses SSM Session Manager (no SSH keys, no port 22) and sudo
#   - service account `bello`: no login shell, no sudo, owns /srv/bello, member of docker
set -euo pipefail
if command -v dnf >/dev/null; then dnf install -y docker git; else apt-get update && apt-get install -y docker.io git; fi
systemctl enable --now docker

id bello >/dev/null 2>&1 || useradd --system --create-home --home-dir /srv/bello --shell /usr/sbin/nologin bello
usermod -aG docker bello
install -d -o bello -g bello -m 0750 /srv/bello /srv/bello/backups

# Compose plugin (AL2023's docker package ships without it). Pinned version + checksum.
COMPOSE_VERSION=${COMPOSE_VERSION:-v5.7.1}
arch=$(uname -m); [ "$arch" = aarch64 ] || [ "$arch" = x86_64 ] || { echo "unsupported arch $arch"; exit 1; }
if ! docker compose version >/dev/null 2>&1; then
  install -d /usr/local/lib/docker/cli-plugins
  url=https://github.com/docker/compose/releases/download/$COMPOSE_VERSION/docker-compose-linux-$arch
  curl -fsSL "$url" -o /tmp/compose && curl -fsSL "$url.sha256" | awk '{print $1"  /tmp/compose"}' | sha256sum -c -
  install -m 0755 /tmp/compose /usr/local/lib/docker/cli-plugins/docker-compose
fi

# Journald: bounded disk use for host logs; container logs are bounded by compose (json-file 10m × 3).
install -d /etc/systemd/journald.conf.d
printf '[Journal]\nSystemMaxUse=200M\n' > /etc/systemd/journald.conf.d/bello.conf
systemctl restart systemd-journald

install -m 0644 "$(dirname "$0")/bello-stack.service" /etc/systemd/system/bello-stack.service
systemctl daemon-reload
echo "next: clone the repo into /srv/bello/app as bello, run infra/docker/init-secrets.sh, build images, then: systemctl enable --now bello-stack"
