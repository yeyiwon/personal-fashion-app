#!/bin/sh
# Builds bello/base:noble — an Ubuntu 24.04 minimal root filesystem imported as an image — for machines that can
# reach the Ubuntu apt mirror but not Docker Hub (this was the case in the cloud lab). A base image is nothing more
# than a root filesystem tarball plus metadata; `docker import` makes one. Needs root and debootstrap.
set -eu
ROOT=${ROOT:-/opt/rootfs/noble}
[ -x "$ROOT/bin/bash" ] || debootstrap --variant=minbase --components=main,universe --include=ca-certificates,tini noble "$ROOT" http://archive.ubuntu.com/ubuntu
printf 'deb http://archive.ubuntu.com/ubuntu noble main universe\ndeb http://archive.ubuntu.com/ubuntu noble-updates main universe\ndeb http://security.ubuntu.com/ubuntu noble-security main universe\n' > "$ROOT/etc/apt/sources.list"
find "$ROOT/var/cache/apt/archives" -name '*.deb' -delete
tar -C "$ROOT" --exclude='./var/lib/apt/lists/*' -c . | docker import -c 'CMD ["/bin/bash"]' -c 'ENV LANG=C.UTF-8' - bello/base:noble
