#!/bin/sh
# Builds the three images. On a Mac/PC with Docker Desktop: ./infra/docker/build.sh
# Behind a TLS-intercepting proxy: CA_FILE=/path/ca.crt BASE_IMAGE=bello/base:noble ./infra/docker/build.sh
set -eu
cd "$(dirname "$0")/../.."
BASE=${BASE_IMAGE:-ubuntu:24.04}
CA=${CA_FILE:+--secret id=ca,src=$CA_FILE}
for t in runtime proxy; do docker build -f infra/docker/runtime.Dockerfile --target $t --build-arg BASE="$BASE" $CA -t bello/$t:dev .; done
docker build -f infra/docker/db.Dockerfile --build-arg BASE="$BASE" -t bello/db:dev .
docker images 'bello/*'
